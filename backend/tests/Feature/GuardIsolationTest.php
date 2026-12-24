<?php

use App\Core\Tenancy\TenantContext;
use App\Models\SuperAdmin;
use App\Models\Tenant;
use App\Models\User;

it('rejects super admin tokens on tenant endpoints and rejects tenant tokens on super admin endpoints', function (): void {
    $context = app(TenantContext::class);

    $superAdmin = SuperAdmin::query()->create([
        'name' => 'Root Admin',
        'email' => 'root@platform.test',
        'password' => 'AdminPass123!',
        'is_active' => true,
    ]);

    $tenant = Tenant::query()->create([
        'name' => 'Guard Corp',
        'slug' => 'guard-corp',
        'status' => Tenant::STATUS_ACTIVE,
    ]);

    $context->runForTenant($tenant, static function (): void {
        User::query()->create([
            'name' => 'Tenant Staff',
            'email' => 'staff@guard.test',
            'password' => 'TenantPass123!',
            'is_active' => true,
        ]);
    });

    // Obtain Super Admin token
    $superAdminLogin = $this->postJson('/api/v1/super-admin/auth/login', [
        'email' => $superAdmin->email,
        'password' => 'AdminPass123!',
    ]);
    $superAdminLogin->assertOk();
    $superAdminToken = $superAdminLogin->json('data.token');

    // Obtain Tenant User token
    $tenantLogin = $this->withHeaders(['X-Tenant-Slug' => 'guard-corp'])
        ->postJson('/api/v1/tenant/auth/login', [
            'email' => 'staff@guard.test',
            'password' => 'TenantPass123!',
        ]);
    $tenantLogin->assertOk();
    $tenantToken = $tenantLogin->json('data.token');

    // Super Admin token MUST be rejected on Tenant endpoints
    $this->getJson('/api/v1/tenant/auth/me', [
        'X-Tenant-Slug' => 'guard-corp',
        'Authorization' => 'Bearer '.$superAdminToken,
    ])->assertForbidden()
        ->assertJsonPath('success', false);

    $this->postJson('/api/v1/tenant/auth/logout', [], [
        'X-Tenant-Slug' => 'guard-corp',
        'Authorization' => 'Bearer '.$superAdminToken,
    ])->assertForbidden()
        ->assertJsonPath('success', false);

    // Tenant User token MUST be rejected on Super Admin endpoints
    $this->getJson('/api/v1/super-admin/auth/me', [
        'Authorization' => 'Bearer '.$tenantToken,
    ])->assertForbidden()
        ->assertJsonPath('success', false);

    $this->postJson('/api/v1/super-admin/auth/logout', [], [
        'Authorization' => 'Bearer '.$tenantToken,
    ])->assertForbidden()
        ->assertJsonPath('success', false);

    // Unauthenticated access returns 401 on both portals
    $this->flushHeaders();
    $this->app['auth']->forgetGuards();

    $this->getJson('/api/v1/super-admin/auth/me')
        ->assertUnauthorized()
        ->assertJsonPath('success', false);

    $this->getJson('/api/v1/tenant/auth/me', [
        'X-Tenant-Slug' => 'guard-corp',
    ])->assertUnauthorized()
        ->assertJsonPath('success', false);
});
