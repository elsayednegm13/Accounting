<?php

use App\Core\Tenancy\TenantCacheService;
use App\Core\Tenancy\TenantContext;
use App\Jobs\CampaignDispatchJob;
use App\Jobs\SendCampaignEmailJob;
use App\Mail\PlatformCampaignMail;
use App\Mail\TenantWelcomeMail;
use App\Models\AuditLog;
use App\Models\EmailCampaign;
use App\Models\SuperAdmin;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Platform\PlatformCacheService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Queue;

function createSuperAdminAndToken(): array
{
    $admin = SuperAdmin::query()->create([
        'name' => 'Root Super Admin',
        'email' => 'sa@platform.test',
        'password' => 'SuperPass123!',
        'is_active' => true,
    ]);

    $token = $admin->createToken('sa-test', ['guard:super_admin'])->plainTextToken;

    return [$admin, $token];
}

it('performs plans CRUD with exact NUMERIC(18,4) pricing and invalidates public site Redis cache', function (): void {
    [, $saToken] = createSuperAdminAndToken();
    $headers = ['Authorization' => 'Bearer '.$saToken];

    // Prime public site cache
    $this->getJson('/api/v1/public/site')->assertOk();
    expect(Cache::has(PlatformCacheService::PUBLIC_SITE_CACHE_KEY))->toBeTrue();

    // Create plan with 4-decimal precision
    $createRes = $this->postJson('/api/v1/super-admin/plans', [
        'code' => 'pro-retail',
        'name_ar' => 'باقة التجزئة الاحترافية',
        'name_en' => 'Pro Retail Plan',
        'price_monthly' => '449.5575',
        'price_yearly' => '4495.5750',
        'currency' => 'SAR',
        'trial_days' => 14,
        'is_public' => true,
        'is_active' => true,
        'quotas' => ['max_users' => 12, 'max_branches' => 3, 'max_registers' => 5, 'max_storage_mb' => 5120],
        'features' => ['accounting_core' => true, 'pos_retail' => true, 'inventory' => true],
    ], $headers);

    $createRes->assertCreated()
        ->assertJsonPath('success', true)
        ->assertJsonPath('data.plan.price_monthly', '449.5575')
        ->assertJsonPath('data.plan.price_yearly', '4495.5750');

    $planId = $createRes->json('data.plan.id');

    // PlanObserver must have invalidated Redis public cache immediately
    expect(Cache::has(PlatformCacheService::PUBLIC_SITE_CACHE_KEY))->toBeFalse();

    // Public site now exposes the new plan and re-caches it
    $this->getJson('/api/v1/public/site')
        ->assertOk()
        ->assertJsonPath('data.plans.0.code', 'pro-retail')
        ->assertJsonPath('data.plans.0.price_monthly', '449.5575');
    expect(Cache::has(PlatformCacheService::PUBLIC_SITE_CACHE_KEY))->toBeTrue();

    // Update plan price & deactivate
    $this->putJson("/api/v1/super-admin/plans/{$planId}", [
        'price_monthly' => '499.1234',
        'is_active' => false,
    ], $headers)
        ->assertOk()
        ->assertJsonPath('data.plan.price_monthly', '499.1234')
        ->assertJsonPath('data.plan.is_active', false);

    expect(Cache::has(PlatformCacheService::PUBLIC_SITE_CACHE_KEY))->toBeFalse();

    // Delete unassigned plan
    $this->deleteJson("/api/v1/super-admin/plans/{$planId}", [], $headers)
        ->assertOk()
        ->assertJsonPath('success', true);
});

it('provisions a tenant with first admin user under RLS, queues welcome mail, logs audit, rejects reserved slugs, and invalidates tenant cache on update', function (): void {
    Mail::fake();
    [$admin, $saToken] = createSuperAdminAndToken();
    $headers = ['Authorization' => 'Bearer '.$saToken];

    $planRes = $this->postJson('/api/v1/super-admin/plans', [
        'code' => 'starter-ksa',
        'name_ar' => 'الباقة الأساسية',
        'name_en' => 'Starter KSA',
        'price_monthly' => '199.0000',
        'price_yearly' => '1990.0000',
        'features' => ['accounting_core' => true, 'pos_retail' => false, 'inventory' => false],
    ], $headers)->assertCreated();
    $planId = $planRes->json('data.plan.id');

    // Reject reserved subdomain
    $this->postJson('/api/v1/super-admin/tenants', [
        'name' => 'Blocked Corp',
        'slug' => 'superadmin',
        'plan_id' => $planId,
        'admin_name' => 'Hacker',
        'admin_email' => 'h@blocked.test',
        'admin_password' => 'Password123!',
    ], $headers)->assertStatus(422);

    // Provision valid tenant
    $provisionRes = $this->postJson('/api/v1/super-admin/tenants', [
        'name' => 'Al-Noor Services',
        'slug' => 'al-noor',
        'status' => Tenant::STATUS_ACTIVE,
        'plan_id' => $planId,
        'features' => ['pos_retail' => true],
        'admin_name' => 'Noor Admin',
        'admin_email' => 'owner@alnoor.test',
        'admin_password' => 'SecurePass123!',
    ], $headers);

    $provisionRes->assertCreated()
        ->assertJsonPath('success', true)
        ->assertJsonPath('data.tenant.slug', 'al-noor')
        ->assertJsonPath('data.tenant.features.accounting_core', true)
        ->assertJsonPath('data.tenant.features.pos_retail', true)
        ->assertJsonPath('data.admin_user.email', 'owner@alnoor.test');

    $tenantId = $provisionRes->json('data.tenant.id');

    // Verify welcome email queued
    Mail::assertQueued(TenantWelcomeMail::class, static fn (TenantWelcomeMail $mail): bool => $mail->hasTo('owner@alnoor.test')
        && $mail->tenantSlug === 'al-noor'
    );

    // Verify first admin user can immediately authenticate against Tenant portal (proving RLS write succeeded cleanly)
    $this->postJson('/api/v1/tenant/auth/login', [
        'email' => 'owner@alnoor.test',
        'password' => 'SecurePass123!',
    ], ['X-Tenant-Slug' => 'al-noor'])
        ->assertOk()
        ->assertJsonPath('data.user.email', 'owner@alnoor.test');

    // Verify provisioning audit log recorded under super_admin scope
    $auditExists = app(TenantContext::class)->runAsSuperAdmin(
        static fn (): bool => AuditLog::query()
            ->where('event', 'platform.tenant.provisioned')
            ->where('auditable_id', $tenantId)
            ->exists()
    );
    expect($auditExists)->toBeTrue();

    // Populate tenant Redis cache, then update tenant via Super Admin API and verify cache invalidation
    $tenantCache = app(TenantCacheService::class);
    $tenantCache->findBySlug('al-noor');
    expect(Cache::has($tenantCache->slugCacheKey('al-noor')))->toBeTrue();

    $this->patchJson("/api/v1/super-admin/tenants/{$tenantId}", [
        'status' => Tenant::STATUS_SUSPENDED,
        'features' => ['pos_fnb' => true],
    ], $headers)
        ->assertOk()
        ->assertJsonPath('data.tenant.status', Tenant::STATUS_SUSPENDED)
        ->assertJsonPath('data.tenant.features.pos_fnb', true);

    expect(Cache::has($tenantCache->slugCacheKey('al-noor')))->toBeFalse();

    // Dashboard metrics reflect the tenant and plans
    $this->getJson('/api/v1/super-admin/dashboard', $headers)
        ->assertOk()
        ->assertJsonPath('data.metrics.total_tenants', 1)
        ->assertJsonPath('data.metrics.suspended_tenants', 1);
});

it('updates CMS and branding settings and invalidates /api/v1/public/site Redis cache immediately', function (): void {
    [, $saToken] = createSuperAdminAndToken();
    $headers = ['Authorization' => 'Bearer '.$saToken];

    // Prime cache (Accura Store defaults)
    $this->getJson('/api/v1/public/site')
        ->assertOk()
        ->assertJsonPath('data.branding.ar.platform_name', PlatformCacheService::DEFAULT_BRAND_NAME_AR)
        ->assertJsonPath('data.branding.en.platform_name', PlatformCacheService::DEFAULT_BRAND_NAME_EN);
    expect(Cache::has(PlatformCacheService::PUBLIC_SITE_CACHE_KEY))->toBeTrue();

    // Update branding + hero CMS via Super Admin
    $this->putJson('/api/v1/super-admin/cms', [
        'settings' => [
            [
                'key' => 'branding',
                'group' => 'branding',
                'value_ar' => ['platform_name' => 'دفتر سحابي', 'tagline' => 'محاسبة ونقاط بيع'],
                'value_en' => ['platform_name' => 'Daftar Cloud', 'tagline' => 'Cloud Accounting & POS'],
                'meta' => ['primary_color' => '#1D4ED8', 'accent_color' => '#0EA5E9', 'radius' => '0.75rem'],
            ],
            [
                'key' => 'cms_hero',
                'group' => 'cms_hero',
                'value_ar' => ['title' => 'عنوان رئيسي محدث'],
                'value_en' => ['title' => 'Updated Hero Headline'],
                'meta' => [],
            ],
        ],
    ], $headers)->assertOk();

    // Cache must be invalidated immediately
    expect(Cache::has(PlatformCacheService::PUBLIC_SITE_CACHE_KEY))->toBeFalse();

    // Public endpoint returns updated live content and re-populates cache
    $this->getJson('/api/v1/public/site')
        ->assertOk()
        ->assertJsonPath('data.branding.ar.platform_name', 'دفتر سحابي')
        ->assertJsonPath('data.branding.meta.primary_color', '#1D4ED8')
        ->assertJsonPath('data.cms.hero.en.title', 'Updated Hero Headline');

    expect(Cache::has(PlatformCacheService::PUBLIC_SITE_CACHE_KEY))->toBeTrue();
});

it('creates and dispatches email campaigns via queues and updates counters when processed', function (): void {
    Mail::fake();
    Queue::fake();

    [, $saToken] = createSuperAdminAndToken();
    $headers = ['Authorization' => 'Bearer '.$saToken];

    // Create two tenants with active users
    $context = app(TenantContext::class);
    $activeTenant = Tenant::query()->create([
        'name' => 'Active Store',
        'slug' => 'active-store',
        'status' => Tenant::STATUS_ACTIVE,
    ]);
    $trialTenant = Tenant::query()->create([
        'name' => 'Trial Cafe',
        'slug' => 'trial-cafe',
        'status' => Tenant::STATUS_TRIAL,
    ]);

    $context->runForTenant($activeTenant, static fn () => User::query()->create([
        'name' => 'Active Owner',
        'email' => 'active@store.test',
        'password' => 'Password123!',
    ]));
    $context->runForTenant($trialTenant, static fn () => User::query()->create([
        'name' => 'Trial Owner',
        'email' => 'trial@cafe.test',
        'password' => 'Password123!',
    ]));

    // Create campaign targeting active_tenants only
    $createRes = $this->postJson('/api/v1/super-admin/campaigns', [
        'title' => 'Q4 ZATCA Update',
        'subject_ar' => 'تحديثات الفوترة الإلكترونية',
        'subject_en' => 'ZATCA E-Invoicing Updates',
        'body_ar' => 'تم إطلاق تحديثات جديدة للنظام المحاسبي.',
        'body_en' => 'New accounting compliance features are live.',
        'audience' => 'active_tenants',
    ], $headers)->assertCreated();

    $campaignId = $createRes->json('data.campaign.id');

    // Trigger dispatch -> pushes CampaignDispatchJob onto queue
    $this->postJson("/api/v1/super-admin/campaigns/{$campaignId}/send", [], $headers)
        ->assertStatus(202)
        ->assertJsonPath('data.campaign.status', EmailCampaign::STATUS_QUEUED);

    Queue::assertPushed(CampaignDispatchJob::class, static fn (CampaignDispatchJob $job): bool => $job->campaignId === $campaignId);

    // Execute CampaignDispatchJob directly to verify RLS-safe recipient resolution & SendCampaignEmailJob fan-out
    (new CampaignDispatchJob($campaignId))->handle($context);

    Queue::assertPushed(SendCampaignEmailJob::class, 1);
    Queue::assertPushed(SendCampaignEmailJob::class, static fn (SendCampaignEmailJob $job): bool => $job->recipientEmail === 'active@store.test');

    // Execute SendCampaignEmailJob to verify mail delivery & counter/status completion
    (new SendCampaignEmailJob($campaignId, 'active@store.test', 'Active Owner', 'Active Store'))->handle();

    Mail::assertSent(PlatformCampaignMail::class, static fn (PlatformCampaignMail $mail): bool => $mail->hasTo('active@store.test'));

    $campaign = EmailCampaign::query()->findOrFail($campaignId);
    expect($campaign->recipients_count)->toBe(1)
        ->and($campaign->sent_count)->toBe(1)
        ->and($campaign->failed_count)->toBe(0)
        ->and($campaign->status)->toBe(EmailCampaign::STATUS_SENT)
        ->and($campaign->sent_at)->not->toBeNull();
});

it('forbids tenant tokens from accessing all super admin platform endpoints', function (): void {
    $context = app(TenantContext::class);

    $tenant = Tenant::query()->create([
        'name' => 'Isolated Tenant',
        'slug' => 'isolated-co',
        'status' => Tenant::STATUS_ACTIVE,
    ]);

    $user = $context->runForTenant($tenant, static fn (): User => User::query()->create([
        'name' => 'Tenant User',
        'email' => 'user@isolated.test',
        'password' => 'Password123!',
    ]));

    $tenantToken = $user->createToken('tenant-api', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken;
    $headers = ['Authorization' => 'Bearer '.$tenantToken];

    $this->getJson('/api/v1/super-admin/dashboard', $headers)->assertForbidden();
    $this->getJson('/api/v1/super-admin/plans', $headers)->assertForbidden();
    $this->getJson('/api/v1/super-admin/tenants', $headers)->assertForbidden();
    $this->getJson('/api/v1/super-admin/cms', $headers)->assertForbidden();
    $this->getJson('/api/v1/super-admin/tickets', $headers)->assertForbidden();
    $this->getJson('/api/v1/super-admin/campaigns', $headers)->assertForbidden();
});
