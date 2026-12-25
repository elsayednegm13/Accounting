<?php

use App\Core\Tenancy\TenantCacheService;
use App\Core\Tenancy\TenantContext;
use App\Mail\TenantUserInvitedMail;
use App\Models\AuditLog;
use App\Models\Branch;
use App\Models\Plan;
use App\Models\Tenant;
use App\Models\TenantRole;
use App\Models\User;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;

it('enforces PostgreSQL RLS isolation on branches and tenant_roles (including Fail-Closed)', function (): void {
    $context = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);

    $tenantA = Tenant::query()->create(['name' => 'Riyadh Alpha', 'slug' => 'hub-alpha', 'status' => Tenant::STATUS_ACTIVE]);
    $tenantB = Tenant::query()->create(['name' => 'Jeddah Beta', 'slug' => 'hub-beta', 'status' => Tenant::STATUS_ACTIVE]);

    $context->runForTenant($tenantA, static function () use ($rbac, $tenantA): void {
        $ownerA = User::query()->create(['name' => 'Owner A', 'email' => 'owner@alpha.test', 'password' => 'Password123!']);
        $rbac->provisionDefaultsForCurrentTenant($tenantA, $ownerA);
        Branch::query()->create(['code' => 'RYD-2', 'name_ar' => 'فرع العليا', 'name_en' => 'Olaya Branch']);
    });

    $context->runForTenant($tenantB, static function () use ($rbac, $tenantB): void {
        $ownerB = User::query()->create(['name' => 'Owner B', 'email' => 'owner@beta.test', 'password' => 'Password123!']);
        $rbac->provisionDefaultsForCurrentTenant($tenantB, $ownerB);
        Branch::query()->create(['code' => 'JED-2', 'name_ar' => 'فرع التحلية', 'name_en' => 'Tahlia Branch']);
    });

    // Under Tenant A context, raw SQL MUST return ONLY Tenant A's rows
    $context->setTenant($tenantA);
    $rawBranchesA = DB::connection('pgsql')->select('SELECT tenant_id, code FROM branches');
    $rawRolesA = DB::connection('pgsql')->select('SELECT tenant_id, code FROM tenant_roles');

    expect($rawBranchesA)->toHaveCount(2)
        ->and(collect($rawBranchesA)->every(static fn (object $b): bool => $b->tenant_id === $tenantA->id))->toBeTrue()
        ->and($rawRolesA)->toHaveCount(4)
        ->and(collect($rawRolesA)->every(static fn (object $r): bool => $r->tenant_id === $tenantA->id))->toBeTrue();

    // Fail-Closed: cleared context MUST return 0 rows on both tables
    $context->clear();
    expect(DB::connection('pgsql')->select('SELECT id FROM branches'))->toHaveCount(0)
        ->and(DB::connection('pgsql')->select('SELECT id FROM tenant_roles'))->toHaveCount(0);
});

it('enforces RBAC permissions with instant Redis cache invalidation, plan quotas, and settings audit logging', function (): void {
    Mail::fake();

    $context = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);
    $tenantCache = app(TenantCacheService::class);

    $plan = Plan::query()->create([
        'code' => 'quota-strict-plan',
        'name_ar' => 'باقة محدودة',
        'name_en' => 'Strict Quota Plan',
        'price_monthly' => '199.0000',
        'price_yearly' => '1990.0000',
        'quotas' => [
            'max_users' => 2,
            'max_branches' => 2,
            'max_registers' => 1,
            'max_storage_mb' => 50,
        ],
        'features' => Plan::DEFAULT_FEATURES,
    ]);

    $tenant = Tenant::query()->create([
        'name' => 'Quota Corp',
        'slug' => 'quota-corp',
        'status' => Tenant::STATUS_ACTIVE,
        'plan_id' => $plan->id,
        'features' => Plan::DEFAULT_FEATURES,
    ]);

    $setup = $context->runForTenant($tenant, static function () use ($rbac, $tenant): array {
        $owner = User::query()->create([
            'name' => 'Owner User',
            'email' => 'owner@quota.test',
            'password' => 'Password123!',
        ]);
        $provisioned = $rbac->provisionDefaultsForCurrentTenant($tenant, $owner);

        $cashierRole = TenantRole::query()->where('code', 'cashier')->firstOrFail();

        return [
            'owner' => $owner,
            'main_branch' => $provisioned['main_branch'],
            'cashier_role' => $cashierRole,
        ];
    });

    /** @var User $owner */
    $owner = $setup['owner'];
    /** @var Branch $mainBranch */
    $mainBranch = $setup['main_branch'];
    /** @var TenantRole $cashierRole */
    $cashierRole = $setup['cashier_role'];

    $ownerToken = $owner->createToken('owner', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken;
    $ownerHeaders = ['X-Tenant-Slug' => 'quota-corp', 'Authorization' => 'Bearer '.$ownerToken];

    // 1. Bootstrap endpoint returns branding, quotas, permissions, and unread count
    $this->getJson('/api/v1/tenant/bootstrap', $ownerHeaders)
        ->assertOk()
        ->assertJsonPath('data.tenant.slug', 'quota-corp')
        ->assertJsonPath('data.quotas.limits.max_users', 2)
        ->assertJsonPath('data.quotas.usage.users', 1)
        ->assertJsonPath('data.quotas.usage.branches', 1);

    // 2. Owner invites 2nd user (cashier) -> 201 + queues invitation mail
    $createUserRes = $this->postJson('/api/v1/tenant/users', [
        'name' => 'Cashier One',
        'email' => 'cashier@quota.test',
        'password' => 'Password123!',
        'job_title' => 'Cashier',
        'default_branch_id' => $mainBranch->id,
        'role_ids' => [$cashierRole->id],
    ], $ownerHeaders)->assertCreated();

    Mail::assertQueued(TenantUserInvitedMail::class, static fn (TenantUserInvitedMail $mail): bool => $mail->hasTo('cashier@quota.test'));

    // 3rd user exceeds max_users=2 -> 422
    $this->postJson('/api/v1/tenant/users', [
        'name' => 'Overflow User',
        'email' => 'overflow@quota.test',
        'password' => 'Password123!',
        'role_ids' => [$cashierRole->id],
    ], $ownerHeaders)->assertStatus(422);

    // 3. Branch quota: 2nd branch succeeds, 3rd returns 422; main branch cannot be deleted
    $this->postJson('/api/v1/tenant/branches', [
        'code' => 'BR-02',
        'name_ar' => 'الفرع الثاني',
        'name_en' => 'Second Branch',
        'city' => 'الدمام',
    ], $ownerHeaders)->assertCreated();

    $this->postJson('/api/v1/tenant/branches', [
        'code' => 'BR-03',
        'name_ar' => 'فرع ثالث',
        'name_en' => 'Third Branch',
    ], $ownerHeaders)->assertStatus(422);

    $this->deleteJson("/api/v1/tenant/branches/{$mainBranch->id}", [], $ownerHeaders)->assertStatus(422);

    // 4. Cashier RBAC enforcement + Redis permission cache invalidation
    $cashierId = $createUserRes->json('data.user.id');
    /** @var User $cashier */
    $cashier = $context->runForTenant($tenant, static fn (): User => User::query()->findOrFail($cashierId));
    $cashierToken = $cashier->createToken('cashier', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken;
    $cashierHeaders = ['X-Tenant-Slug' => 'quota-corp', 'Authorization' => 'Bearer '.$cashierToken];

    // Cashier is denied settings update, user creation, and roles view initially
    $this->putJson('/api/v1/tenant/settings', ['name' => 'Hacked'], $cashierHeaders)->assertForbidden();
    $this->postJson('/api/v1/tenant/users', ['name' => 'Nope', 'email' => 'nope@quota.test', 'password' => 'Password123!', 'role_ids' => [$cashierRole->id]], $cashierHeaders)->assertForbidden();
    $this->getJson('/api/v1/tenant/roles', $cashierHeaders)->assertForbidden();

    // Confirm Redis cache was populated for cashier
    expect(Cache::has($rbac->cacheKey($tenant->id, $cashier->id)))->toBeTrue();

    // Owner updates cashier role to include `roles.view` -> immediately invalidates Redis cache
    $this->putJson("/api/v1/tenant/roles/{$cashierRole->id}", [
        'permissions' => ['branches.view', 'roles.view', 'chat.access', 'files.upload', 'pos.sell'],
    ], $ownerHeaders)->assertOk();

    expect(Cache::has($rbac->cacheKey($tenant->id, $cashier->id)))->toBeFalse();

    // Cashier can now immediately read roles
    $this->getJson('/api/v1/tenant/roles', $cashierHeaders)
        ->assertOk()
        ->assertJsonCount(4, 'data.roles');

    // System role `owner` cannot be deleted
    $ownerRoleId = $context->runForTenant($tenant, static fn (): string => TenantRole::query()->where('code', 'owner')->value('id'));
    $this->deleteJson("/api/v1/tenant/roles/{$ownerRoleId}", [], $ownerHeaders)->assertStatus(422);

    // 5. Owner updates company settings & branding -> invalidates tenant Redis cache & writes audit_logs
    $tenantCache->findBySlug('quota-corp');
    expect(Cache::has($tenantCache->slugCacheKey('quota-corp')))->toBeTrue();

    $this->putJson('/api/v1/tenant/settings', [
        'name' => 'شركة كوتا المحدثة',
        'currency' => 'SAR',
        'settings' => [
            'name_ar' => 'شركة كوتا المحدثة',
            'name_en' => 'Quota Corp Updated',
            'vat_number' => '310987654300003',
            'cr_number' => '1010998877',
            'hijri_enabled' => true,
        ],
        'branding' => [
            'primary_color' => '#1D4ED8',
            'accent_color' => '#0F766E',
        ],
    ], $ownerHeaders)
        ->assertOk()
        ->assertJsonPath('data.tenant.settings.vat_number', '310987654300003')
        ->assertJsonPath('data.tenant.branding.primary_color', '#1D4ED8');

    expect(Cache::has($tenantCache->slugCacheKey('quota-corp')))->toBeFalse();

    $hasSettingsAudit = $context->runForTenant($tenant, static fn (): bool => AuditLog::query()
        ->where('event', 'tenant.settings.updated')
        ->exists());
    expect($hasSettingsAudit)->toBeTrue();
});
