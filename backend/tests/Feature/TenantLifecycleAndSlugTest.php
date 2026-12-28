<?php

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\Exceptions\InvalidTenantSlugException;
use App\Core\Tenancy\Rules\ValidTenantSlug;
use App\Core\Tenancy\TenantCacheService;
use App\Core\Tenancy\TenantContext;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Validator;

it('rejects all 13 reserved subdomains via validation rule, model creation, and middleware', function (): void {
    $reserved = [
        'www',
        'api',
        'superadmin',
        'admin',
        'pos',
        'app',
        'mail',
        'support',
        'billing',
        'cdn',
        'ws',
        'status',
        'static',
    ];

    expect(config('tenancy.reserved_subdomains'))->toEqualCanonicalizing($reserved);

    foreach ($reserved as $slug) {
        // 1. Validation rule rejects lowercase and uppercase
        $validatorLower = Validator::make(['slug' => $slug], ['slug' => [new ValidTenantSlug]]);
        $validatorUpper = Validator::make(['slug' => strtoupper($slug)], ['slug' => [new ValidTenantSlug]]);

        expect($validatorLower->fails())->toBeTrue("Expected reserved slug '{$slug}' to fail validation.")
            ->and($validatorUpper->fails())->toBeTrue("Expected reserved slug '{$slug}' (uppercase) to fail validation.");

        // 2. Model creation rejects reserved slug
        expect(static fn () => Tenant::query()->create([
            'name' => 'Blocked '.$slug,
            'slug' => $slug,
            'status' => Tenant::STATUS_ACTIVE,
        ]))->toThrow(InvalidTenantSlugException::class);

        // 3. Middleware rejects reserved slug in X-Tenant-Slug header
        $this->withHeaders(['X-Tenant-Slug' => $slug])
            ->getJson('/api/v1/tenant/auth/me')
            ->assertForbidden()
            ->assertJsonPath('success', false);
    }

    // Invalid format checks
    foreach (['ab', '-bad', 'bad-', 'BadSlug', 'under_score', 'has space'] as $badSlug) {
        $validator = Validator::make(['slug' => $badSlug], ['slug' => [new ValidTenantSlug]]);
        expect($validator->fails())->toBeTrue("Expected malformed slug '{$badSlug}' to fail validation.");
    }

    // Valid slug passes
    expect(Validator::make(['slug' => 'riyadh-coffee-01'], ['slug' => [new ValidTenantSlug]])->passes())->toBeTrue();
});

it('blocks suspended tenants with 403 and restricts readonly tenants to GET/HEAD/OPTIONS only', function (): void {
    $context = app(TenantContext::class);

    $tenant = Tenant::query()->create([
        'name' => 'Lifecycle Co',
        'slug' => 'lifecycle-co',
        'status' => Tenant::STATUS_ACTIVE,
    ]);

    $context->runForTenant($tenant, static function (): void {
        User::query()->create([
            'name' => 'Lifecycle User',
            'email' => 'owner@lifecycle.test',
            'password' => 'Password123!',
        ]);
    });

    // Login while active to obtain valid token
    $login = $this->withHeaders(['X-Tenant-Slug' => 'lifecycle-co'])
        ->postJson('/api/v1/tenant/auth/login', [
            'email' => 'owner@lifecycle.test',
            'password' => 'Password123!',
        ]);
    $login->assertOk();
    $token = $login->json('data.token');

    // Register a test probe supporting GET/POST/PUT/DELETE behind tenant.resolve + tenant.guard
    Route::middleware(['api', 'tenant.resolve', 'tenant.guard'])
        ->match(['get', 'post', 'put', 'delete'], '/api/v1/tenant/_readonly-probe', static fn () => ApiResponse::success(['ok' => true]));

    // Switch to readonly -> GET + auth/billing recovery allowed (200), operational POST/PUT/DELETE rejected (403)
    $tenant->update(['status' => Tenant::STATUS_READONLY]);

    $authHeaders = [
        'X-Tenant-Slug' => 'lifecycle-co',
        'Authorization' => 'Bearer '.$token,
    ];

    $this->getJson('/api/v1/tenant/auth/me', $authHeaders)
        ->assertOk()
        ->assertJsonPath('data.tenant.status', Tenant::STATUS_READONLY);

    $this->getJson('/api/v1/tenant/_readonly-probe', $authHeaders)
        ->assertOk();

    $this->postJson('/api/v1/tenant/_readonly-probe', [], $authHeaders)
        ->assertForbidden()
        ->assertJsonPath('success', false);

    $this->putJson('/api/v1/tenant/_readonly-probe', [], $authHeaders)
        ->assertForbidden()
        ->assertJsonPath('success', false);

    $this->deleteJson('/api/v1/tenant/_readonly-probe', [], $authHeaders)
        ->assertForbidden()
        ->assertJsonPath('success', false);

    // Switch to suspended -> operational routes blocked with 403 TENANT_SUSPENDED_BILLING_ONLY,
    // while billing-recovery login/me remain accessible so owners can settle overdue invoices.
    $tenant->update(['status' => Tenant::STATUS_SUSPENDED]);

    $this->getJson('/api/v1/tenant/_readonly-probe', $authHeaders)
        ->assertForbidden()
        ->assertJsonPath('success', false)
        ->assertJsonPath('data.error_code', 'TENANT_SUSPENDED_BILLING_ONLY');

    $this->postJson('/api/v1/tenant/_readonly-probe', [], $authHeaders)
        ->assertForbidden()
        ->assertJsonPath('success', false)
        ->assertJsonPath('data.error_code', 'TENANT_SUSPENDED_BILLING_ONLY');

    $this->postJson('/api/v1/tenant/auth/login', [
        'email' => 'owner@lifecycle.test',
        'password' => 'Password123!',
    ], ['X-Tenant-Slug' => 'lifecycle-co'])
        ->assertOk()
        ->assertJsonPath('data.billing_only', true);
});

it('caches tenant metadata in redis and invalidates cache immediately on tenant update', function (): void {
    $cacheService = app(TenantCacheService::class);

    $tenant = Tenant::query()->create([
        'name' => 'Cached Co',
        'slug' => 'cached-co',
        'status' => Tenant::STATUS_ACTIVE,
    ]);

    $cacheKey = $cacheService->slugCacheKey('cached-co');
    expect($cacheKey)->toBe('tenant:slug:cached-co')
        ->and(Cache::has($cacheKey))->toBeFalse();

    // First lookup populates Redis cache
    $resolved = $cacheService->findBySlug('cached-co');
    expect($resolved)->not->toBeNull()
        ->and($resolved->name)->toBe('Cached Co')
        ->and(Cache::has($cacheKey))->toBeTrue();

    // Updating tenant triggers TenantObserver and invalidates Redis cache immediately
    $tenant->update(['name' => 'Cached Co Updated', 'status' => Tenant::STATUS_SUSPENDED]);

    expect(Cache::has($cacheKey))->toBeFalse();

    // Subsequent lookup fetches fresh data from PostgreSQL and re-caches it
    $refreshed = $cacheService->findBySlug('cached-co');
    expect($refreshed)->not->toBeNull()
        ->and($refreshed->name)->toBe('Cached Co Updated')
        ->and($refreshed->status)->toBe(Tenant::STATUS_SUSPENDED)
        ->and(Cache::has($cacheKey))->toBeTrue();
});
