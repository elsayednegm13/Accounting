<?php

use App\Core\Tenancy\Exceptions\MissingTenantContextException;
use App\Core\Tenancy\Exceptions\TenantMismatchException;
use App\Core\Tenancy\Middleware\TenantJobMiddleware;
use App\Core\Tenancy\TenantContext;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Support\Facades\DB;

it('connects to postgresql as restricted accounting_app role with bypassrls disabled', function (): void {
    $role = DB::connection('pgsql')->selectOne(
        'SELECT current_user AS db_user, r.rolsuper, r.rolbypassrls FROM pg_roles r WHERE r.rolname = current_user'
    );

    expect($role)->not->toBeNull()
        ->and($role->db_user)->toBe('accounting_app')
        ->and((bool) $role->rolsuper)->toBeFalse()
        ->and((bool) $role->rolbypassrls)->toBeFalse();
});

it('enforces tenant isolation directly at the postgresql rls layer even for raw sql and withoutGlobalScopes', function (): void {
    $context = app(TenantContext::class);

    $tenantA = Tenant::query()->create([
        'name' => 'Alpha Co',
        'slug' => 'alpha-co',
        'status' => Tenant::STATUS_ACTIVE,
    ]);

    $tenantB = Tenant::query()->create([
        'name' => 'Beta Co',
        'slug' => 'beta-co',
        'status' => Tenant::STATUS_ACTIVE,
    ]);

    $userA = $context->runForTenant($tenantA, static fn (): User => User::query()->create([
        'name' => 'Alice Alpha',
        'email' => 'alice@alpha.test',
        'password' => 'Secret123!',
    ]));

    $userB = $context->runForTenant($tenantB, static fn (): User => User::query()->create([
        'name' => 'Bob Beta',
        'email' => 'bob@beta.test',
        'password' => 'Secret123!',
    ]));

    // Context set to Tenant A: raw SQL & withoutGlobalScopes must return ONLY Tenant A's user.
    $context->setTenant($tenantA);

    $rawUsersA = DB::connection('pgsql')->select('SELECT id, tenant_id, email FROM users');
    $eloquentUsersA = User::withoutGlobalScopes()->get();

    expect($rawUsersA)->toHaveCount(1)
        ->and($rawUsersA[0]->id)->toBe($userA->id)
        ->and($rawUsersA[0]->tenant_id)->toBe($tenantA->id)
        ->and($eloquentUsersA)->toHaveCount(1)
        ->and($eloquentUsersA->first()->id)->toBe($userA->id);

    // Context set to Tenant B: raw SQL & withoutGlobalScopes must return ONLY Tenant B's user.
    $context->setTenant($tenantB);

    $rawUsersB = DB::connection('pgsql')->select('SELECT id, tenant_id, email FROM users');
    $eloquentUsersB = User::withoutGlobalScopes()->get();

    expect($rawUsersB)->toHaveCount(1)
        ->and($rawUsersB[0]->id)->toBe($userB->id)
        ->and($rawUsersB[0]->tenant_id)->toBe($tenantB->id)
        ->and($eloquentUsersB)->toHaveCount(1)
        ->and($eloquentUsersB->first()->id)->toBe($userB->id);
});

it('fails closed and returns zero rows when app.current_tenant_id is empty', function (): void {
    $context = app(TenantContext::class);

    $tenant = Tenant::query()->create([
        'name' => 'Closed Co',
        'slug' => 'closed-co',
        'status' => Tenant::STATUS_ACTIVE,
    ]);

    $context->runForTenant($tenant, static function (): void {
        User::query()->create([
            'name' => 'Hidden User',
            'email' => 'hidden@closed.test',
            'password' => 'Secret123!',
        ]);
    });

    $context->clear();

    $rawRows = DB::connection('pgsql')->select('SELECT * FROM users');
    $unscopedRows = User::withoutGlobalScopes()->get();

    expect($rawRows)->toHaveCount(0)
        ->and($unscopedRows)->toHaveCount(0);

    expect(static fn () => User::query()->create([
        'name' => 'Orphan User',
        'email' => 'orphan@closed.test',
        'password' => 'Secret123!',
    ]))->toThrow(MissingTenantContextException::class);
});

it('prevents cross-tenant writes via BelongsToTenant trait', function (): void {
    $context = app(TenantContext::class);

    $tenantA = Tenant::query()->create([
        'name' => 'Tenant One',
        'slug' => 'tenant-one',
        'status' => Tenant::STATUS_ACTIVE,
    ]);

    $tenantB = Tenant::query()->create([
        'name' => 'Tenant Two',
        'slug' => 'tenant-two',
        'status' => Tenant::STATUS_ACTIVE,
    ]);

    $context->setTenant($tenantA);

    expect(static function () use ($tenantB): void {
        $user = new User([
            'name' => 'Spoofed User',
            'email' => 'spoof@two.test',
            'password' => 'Secret123!',
        ]);
        $user->tenant_id = $tenantB->id;
        $user->save();
    })->toThrow(TenantMismatchException::class);
});

it('forbids cross-tenant api access with 403 when tenant A token targets tenant B', function (): void {
    $context = app(TenantContext::class);

    $tenantA = Tenant::query()->create([
        'name' => 'Company A',
        'slug' => 'company-a',
        'status' => Tenant::STATUS_ACTIVE,
    ]);

    $tenantB = Tenant::query()->create([
        'name' => 'Company B',
        'slug' => 'company-b',
        'status' => Tenant::STATUS_ACTIVE,
    ]);

    $context->runForTenant($tenantA, static function (): void {
        User::query()->create([
            'name' => 'User A',
            'email' => 'user@a.test',
            'password' => 'Password123!',
        ]);
    });

    $context->runForTenant($tenantB, static function (): void {
        User::query()->create([
            'name' => 'User B',
            'email' => 'user@b.test',
            'password' => 'Password123!',
        ]);
    });

    // Authenticate into Tenant A
    $loginResponse = $this->postJson('/api/v1/tenant/auth/login', [
        'email' => 'user@a.test',
        'password' => 'Password123!',
    ], ['X-Tenant-Slug' => 'company-a']);

    $loginResponse->assertOk()->assertJsonPath('success', true);
    $tokenA = $loginResponse->json('data.token');

    // Valid access on Tenant A via header
    $this->getJson('/api/v1/tenant/auth/me', [
        'X-Tenant-Slug' => 'company-a',
        'Authorization' => 'Bearer '.$tokenA,
    ])->assertOk()
        ->assertJsonPath('data.tenant.slug', 'company-a')
        ->assertJsonPath('data.user.email', 'user@a.test');

    // Valid access on Tenant A via subdomain
    $this->getJson('http://company-a.localhost/api/v1/tenant/auth/me', [
        'Authorization' => 'Bearer '.$tokenA,
    ])->assertOk()
        ->assertJsonPath('data.tenant.slug', 'company-a');

    // Cross-tenant access via header targeting Tenant B -> 403 Forbidden
    $this->getJson('/api/v1/tenant/auth/me', [
        'X-Tenant-Slug' => 'company-b',
        'Authorization' => 'Bearer '.$tokenA,
    ])->assertForbidden()
        ->assertJsonPath('success', false);

    // Cross-tenant access via subdomain targeting Tenant B -> 403 Forbidden
    $this->getJson('http://company-b.localhost/api/v1/tenant/auth/me', [
        'Authorization' => 'Bearer '.$tokenA,
    ])->assertForbidden()
        ->assertJsonPath('success', false);

    // Request termination must leave PostgreSQL RLS fail-closed (0 rows visible)
    expect(DB::connection('pgsql')->select('SELECT * FROM users'))->toHaveCount(0);
});

it('restores tenant rls context inside TenantJobMiddleware and clears it afterwards', function (): void {
    $context = app(TenantContext::class);

    $tenantA = Tenant::query()->create([
        'name' => 'Job Tenant A',
        'slug' => 'job-tenant-a',
        'status' => Tenant::STATUS_ACTIVE,
    ]);

    $tenantB = Tenant::query()->create([
        'name' => 'Job Tenant B',
        'slug' => 'job-tenant-b',
        'status' => Tenant::STATUS_ACTIVE,
    ]);

    $context->runForTenant($tenantA, static fn () => User::query()->create([
        'name' => 'Worker A',
        'email' => 'worker@a.test',
        'password' => 'Password123!',
    ]));

    $context->runForTenant($tenantB, static fn () => User::query()->create([
        'name' => 'Worker B',
        'email' => 'worker@b.test',
        'password' => 'Password123!',
    ]));

    $context->clear();

    $job = new class($tenantA->id)
    {
        public function __construct(public readonly string $tenantId) {}
    };

    $observedEmails = [];

    (new TenantJobMiddleware)->handle($job, static function () use (&$observedEmails): void {
        $rows = DB::connection('pgsql')->select('SELECT email FROM users');
        $observedEmails = array_map(static fn (object $row): string => $row->email, $rows);
    });

    expect($observedEmails)->toBe(['worker@a.test'])
        ->and($context->hasTenant())->toBeFalse()
        ->and(DB::connection('pgsql')->select('SELECT * FROM users'))->toHaveCount(0);
});
