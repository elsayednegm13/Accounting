<?php

use App\Core\Tenancy\TenantContext;
use App\Models\Plan;
use App\Models\PlatformInvoice;
use App\Models\SuperAdmin;
use App\Models\Tenant;
use App\Models\TenantFile;
use App\Models\User;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

function tinyValidPngBytes(): string
{
    // Valid 1x1 transparent PNG binary (zero GD dependency)
    return base64_decode(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
        true
    );
}

it('manages Super Admin profile, signed avatar upload/download, password change with other-session revocation, and active sessions', function (): void {
    $admin = SuperAdmin::query()->create([
        'name' => 'المشرف العام',
        'email' => 'sa-profile@accounting.test',
        'password' => 'InitialPass123!',
        'is_active' => true,
    ]);

    // Login from Device 1 (Current) and Device 2 (Other)
    $login1 = $this->withServerVariables(['HTTP_USER_AGENT' => 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0.0.0'])
        ->postJson('/api/v1/super-admin/auth/login', [
            'email' => 'sa-profile@accounting.test',
            'password' => 'InitialPass123!',
            'device_name' => 'desktop-chrome',
        ])->assertOk();
    $token1 = $login1->json('data.token');

    $login2 = $this->withServerVariables(['HTTP_USER_AGENT' => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari/604.1'])
        ->postJson('/api/v1/super-admin/auth/login', [
            'email' => 'sa-profile@accounting.test',
            'password' => 'InitialPass123!',
            'device_name' => 'iphone-safari',
        ])->assertOk();
    $token2 = $login2->json('data.token');

    $headers1 = ['Authorization' => "Bearer {$token1}"];
    $headers2 = ['Authorization' => "Bearer {$token2}"];

    // 1. Fetch & Update Profile
    $this->getJson('/api/v1/super-admin/profile', $headers1)
        ->assertOk()
        ->assertJsonPath('data.profile.active_sessions_count', 2);

    $this->putJson('/api/v1/super-admin/profile', [
        'name' => 'خالد المشرف التنفيذي',
        'phone' => '+966500112233',
        'job_title' => 'مدير المنصة والعمليات',
        'locale' => 'ar',
        'theme_preference' => 'dark',
    ], $headers1)
        ->assertOk()
        ->assertJsonPath('data.profile.name', 'خالد المشرف التنفيذي')
        ->assertJsonPath('data.profile.theme_preference', 'dark');

    // 2. Reject spoofed .php avatar file (422)
    $evilFile = UploadedFile::fake()->createWithContent('shell.php', '<?php echo "hacked"; ?>');
    $this->withHeaders($headers1)
        ->post('/api/v1/super-admin/profile/avatar', ['avatar' => $evilFile], ['Accept' => 'application/json'])
        ->assertStatus(422);

    // 3. Upload valid PNG avatar -> stored on local_private/platform/avatars/{id}/... + signed download works!
    $pngFile = UploadedFile::fake()->createWithContent('me.png', tinyValidPngBytes());
    $avatarRes = $this->withHeaders($headers1)
        ->post('/api/v1/super-admin/profile/avatar', ['avatar' => $pngFile], ['Accept' => 'application/json'])
        ->assertCreated();

    $avatarUrl = (string) $avatarRes->json('data.avatar_url');
    expect($avatarUrl)->toContain('/api/v1/super-admin/profile/avatar/'.$admin->id);

    $admin->refresh();
    expect($admin->avatar_path)->toStartWith("platform/avatars/{$admin->id}/")
        ->and(Storage::disk('local_private')->exists($admin->avatar_path))->toBeTrue();

    // Signed download returns 200 with image/png + nosniff
    $dl = $this->get($avatarUrl);
    $dl->assertOk();
    expect($dl->headers->get('Content-Type'))->toContain('image/png')
        ->and($dl->headers->get('X-Content-Type-Options'))->toBe('nosniff');

    // Tampered / unsigned avatar download is rejected (403)
    $this->get("/api/v1/super-admin/profile/avatar/{$admin->id}")->assertForbidden();

    // /me also reflects updated avatar_url, job_title, theme_preference
    $this->getJson('/api/v1/super-admin/auth/me', $headers1)
        ->assertOk()
        ->assertJsonPath('data.super_admin.job_title', 'مدير المنصة والعمليات')
        ->assertJsonPath('data.super_admin.theme_preference', 'dark')
        ->assertJsonPath('data.super_admin.avatar_url', fn ($v) => is_string($v) && str_contains($v, 'signature='));

    // 4. List Active Sessions & Prevent revoking current session (422)
    $sessionsRes = $this->getJson('/api/v1/super-admin/profile/sessions', $headers1)->assertOk();
    $sessions = collect($sessionsRes->json('data.sessions'));
    expect($sessions)->toHaveCount(2);

    $currentSession = $sessions->firstWhere('is_current', true);
    $otherSession = $sessions->firstWhere('is_current', false);
    expect($currentSession)->not->toBeNull()
        ->and($otherSession)->not->toBeNull()
        ->and($currentSession['device_label'])->toContain('Google Chrome');

    $this->deleteJson("/api/v1/super-admin/profile/sessions/{$currentSession['id']}", [], $headers1)
        ->assertStatus(422);

    // Revoking Device 2 succeeds and invalidates Token 2 immediately
    $this->deleteJson("/api/v1/super-admin/profile/sessions/{$otherSession['id']}", [], $headers1)
        ->assertOk();
    $this->getJson('/api/v1/super-admin/profile', $headers2)->assertUnauthorized();

    // 5. Login from Device 3, then change password with revoke_other_sessions=true
    $token3 = $this->postJson('/api/v1/super-admin/auth/login', [
        'email' => 'sa-profile@accounting.test',
        'password' => 'InitialPass123!',
    ])->assertOk()->json('data.token');

    // Wrong current password -> 422
    $this->putJson('/api/v1/super-admin/profile/password', [
        'current_password' => 'WrongPass999!',
        'password' => 'NewStrongPass99!',
        'password_confirmation' => 'NewStrongPass99!',
    ], $headers1)->assertStatus(422);

    // Correct current password -> succeeds and revokes Device 3 while keeping Device 1 alive!
    $this->putJson('/api/v1/super-admin/profile/password', [
        'current_password' => 'InitialPass123!',
        'password' => 'NewStrongPass99!',
        'password_confirmation' => 'NewStrongPass99!',
        'revoke_other_sessions' => true,
    ], $headers1)
        ->assertOk()
        ->assertJsonPath('data.revoked_sessions_count', 1);

    $this->getJson('/api/v1/super-admin/profile', $headers1)->assertOk();
    $this->getJson('/api/v1/super-admin/profile', ['Authorization' => "Bearer {$token3}"])->assertUnauthorized();
});

it('manages Tenant user profile, private RLS avatar via TenantFileService, bootstrap avatar_url, password change, and strict cross-user & cross-guard session isolation', function (): void {
    $context = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);

    $superAdmin = SuperAdmin::query()->create([
        'name' => 'Platform Guard Admin',
        'email' => 'guard-sa@accounting.test',
        'password' => 'Password123!',
        'is_active' => true,
    ]);
    $saToken = $superAdmin->createToken('sa-tok', ['guard:super_admin'])->plainTextToken;

    $tenantA = Tenant::query()->create([
        'name' => 'شركة ألفا للبروفايل',
        'slug' => 'profile-alpha',
        'status' => Tenant::STATUS_ACTIVE,
        'features' => Plan::DEFAULT_FEATURES,
    ]);
    $tenantB = Tenant::query()->create([
        'name' => 'شركة بيتا للبروفايل',
        'slug' => 'profile-beta',
        'status' => Tenant::STATUS_ACTIVE,
        'features' => Plan::DEFAULT_FEATURES,
    ]);

    [$userA1, $userA2] = $context->runForTenant($tenantA, static function () use ($rbac, $tenantA): array {
        $u1 = User::query()->create(['name' => 'موظف أ1', 'email' => 'u1@alpha.test', 'password' => 'AlphaPass123!']);
        $rbac->provisionDefaultsForCurrentTenant($tenantA, $u1);
        $u2 = User::query()->create(['name' => 'موظف أ2', 'email' => 'u2@alpha.test', 'password' => 'AlphaPass123!']);

        return [$u1, $u2];
    });

    $userB = $context->runForTenant($tenantB, static function () use ($rbac, $tenantB): User {
        $u = User::query()->create(['name' => 'موظف ب', 'email' => 'ub@beta.test', 'password' => 'BetaPass123!']);
        $rbac->provisionDefaultsForCurrentTenant($tenantB, $u);

        return $u;
    });

    // User A1 logs in from 2 devices
    $tA1Dev1 = $this->postJson('/api/v1/tenant/auth/login', [
        'email' => 'u1@alpha.test',
        'password' => 'AlphaPass123!',
        'device_name' => 'laptop',
    ], ['X-Tenant-Slug' => 'profile-alpha'])->assertOk()->json('data.token');

    $tA1Dev2 = $this->postJson('/api/v1/tenant/auth/login', [
        'email' => 'u1@alpha.test',
        'password' => 'AlphaPass123!',
        'device_name' => 'tablet',
    ], ['X-Tenant-Slug' => 'profile-alpha'])->assertOk()->json('data.token');

    // User A2 (same tenant) and User B (other tenant) log in
    $tA2 = $this->postJson('/api/v1/tenant/auth/login', [
        'email' => 'u2@alpha.test',
        'password' => 'AlphaPass123!',
    ], ['X-Tenant-Slug' => 'profile-alpha'])->assertOk()->json('data.token');

    $tB = $this->postJson('/api/v1/tenant/auth/login', [
        'email' => 'ub@beta.test',
        'password' => 'BetaPass123!',
    ], ['X-Tenant-Slug' => 'profile-beta'])->assertOk()->json('data.token');

    $hA1 = ['X-Tenant-Slug' => 'profile-alpha', 'Authorization' => "Bearer {$tA1Dev1}"];
    $hA2 = ['X-Tenant-Slug' => 'profile-alpha', 'Authorization' => "Bearer {$tA2}"];
    $hB = ['X-Tenant-Slug' => 'profile-beta', 'Authorization' => "Bearer {$tB}"];

    // 1. Update Tenant User profile
    $this->putJson('/api/v1/tenant/profile', [
        'name' => 'أحمد المحاسب الأول',
        'phone' => '+966551234567',
        'job_title' => 'مدير مالي',
        'locale' => 'ar',
        'theme_preference' => 'light',
    ], $hA1)
        ->assertOk()
        ->assertJsonPath('data.profile.name', 'أحمد المحاسب الأول')
        ->assertJsonPath('data.profile.can_override_pos', true);

    // 2. Reject invalid .php avatar -> 422
    $badFile = UploadedFile::fake()->createWithContent('bad.php', '<?php phpinfo();');
    $this->withHeaders($hA1)
        ->post('/api/v1/tenant/profile/avatar', ['avatar' => $badFile], ['Accept' => 'application/json'])
        ->assertStatus(422);

    // 3. Upload valid PNG avatar via TenantFileService -> stored in tenants/{tenant_id}/avatar/... & appears in /bootstrap!
    $png = UploadedFile::fake()->createWithContent('avatar.png', tinyValidPngBytes());
    $avRes = $this->withHeaders($hA1)
        ->post('/api/v1/tenant/profile/avatar', ['avatar' => $png], ['Accept' => 'application/json'])
        ->assertCreated();

    $fileId = (string) $avRes->json('data.avatar_file_id');
    $context->runForTenant($tenantA, static function () use ($fileId, $tenantA): void {
        $file = TenantFile::query()->findOrFail($fileId);
        expect($file->category)->toBe('avatar')
            ->and($file->path)->toStartWith("tenants/{$tenantA->id}/avatar/")
            ->and(Storage::disk('local_private')->exists($file->path))->toBeTrue();
    });

    $this->getJson('/api/v1/tenant/bootstrap', $hA1)
        ->assertOk()
        ->assertJsonPath('data.user.avatar_url', fn ($v) => is_string($v) && str_contains($v, $fileId))
        ->assertJsonPath('data.user.theme_preference', 'light');

    // 4. Cross-User & Cross-Tenant Session Isolation:
    // Get User A2's token ID and User B's token ID
    $a2TokenId = (string) $this->getJson('/api/v1/tenant/profile/sessions', $hA2)->assertOk()->json('data.sessions.0.id');
    $bTokenId = (string) $this->getJson('/api/v1/tenant/profile/sessions', $hB)->assertOk()->json('data.sessions.0.id');

    // User A1 MUST NOT see A2's or B's sessions, and attempting to revoke them MUST return 404!
    $a1Sessions = collect($this->getJson('/api/v1/tenant/profile/sessions', $hA1)->assertOk()->json('data.sessions'));
    expect($a1Sessions)->toHaveCount(2)
        ->and($a1Sessions->pluck('id'))->not->toContain($a2TokenId)
        ->and($a1Sessions->pluck('id'))->not->toContain($bTokenId);

    $this->deleteJson("/api/v1/tenant/profile/sessions/{$a2TokenId}", [], $hA1)->assertNotFound();
    $this->deleteJson("/api/v1/tenant/profile/sessions/{$bTokenId}", [], $hA1)->assertNotFound();

    // User A2 & B tokens remain completely untouched and valid!
    $this->getJson('/api/v1/tenant/profile', $hA2)->assertOk();
    $this->getJson('/api/v1/tenant/profile', $hB)->assertOk();

    // 5. Cross-Guard Isolation: Super Admin token rejected on Tenant profile & Tenant token rejected on Super Admin profile!
    $this->getJson('/api/v1/tenant/profile', ['X-Tenant-Slug' => 'profile-alpha', 'Authorization' => "Bearer {$saToken}"])
        ->assertForbidden();
    $this->getJson('/api/v1/super-admin/profile', ['Authorization' => "Bearer {$tA1Dev1}"])
        ->assertForbidden();

    // 6. Revoke Other Sessions on User A1 invalidates Device 2 while keeping Device 1 alive
    $this->postJson('/api/v1/tenant/profile/sessions/revoke-others', [], $hA1)
        ->assertOk()
        ->assertJsonPath('data.revoked_count', 1);

    $this->getJson('/api/v1/tenant/profile', $hA1)->assertOk();
    $this->getJson('/api/v1/tenant/profile', ['X-Tenant-Slug' => 'profile-alpha', 'Authorization' => "Bearer {$tA1Dev2}"])
        ->assertUnauthorized();
});

it('includes chronological 6-month monthly_revenue_trend in Super Admin dashboard response', function (): void {
    $admin = SuperAdmin::query()->create([
        'name' => 'Dashboard Admin',
        'email' => 'dash-trend@accounting.test',
        'password' => 'Password123!',
        'is_active' => true,
    ]);
    $headers = ['Authorization' => 'Bearer '.$admin->createToken('sa', ['guard:super_admin'])->plainTextToken];

    $plan = Plan::query()->create([
        'code' => 'pro-trend',
        'name_ar' => 'باقة النمو',
        'name_en' => 'Growth Plan',
        'price_monthly' => '500.0000',
        'price_yearly' => '5000.0000',
        'currency' => 'SAR',
        'quotas' => ['max_users' => 10, 'max_branches' => 3, 'max_registers' => 3, 'max_storage_mb' => 2048],
        'features' => Plan::DEFAULT_FEATURES,
    ]);

    $tenant = Tenant::query()->create([
        'name' => 'شركة النمو',
        'slug' => 'growth-trend',
        'plan_id' => $plan->id,
        'status' => Tenant::STATUS_ACTIVE,
        'features' => Plan::DEFAULT_FEATURES,
    ]);

    PlatformInvoice::query()->create([
        'invoice_number' => 'PINV-TREND-001',
        'tenant_id' => $tenant->id,
        'plan_id' => $plan->id,
        'status' => PlatformInvoice::STATUS_PAID,
        'issue_date' => now()->toDateString(),
        'due_date' => now()->addDays(14)->toDateString(),
        'paid_at' => now(),
        'currency' => 'SAR',
        'subtotal' => '500.0000',
        'tax_rate' => '15.0000',
        'tax_amount' => '75.0000',
        'total' => '575.0000',
        'recipient_email' => 'billing@growth.test',
        'line_items' => [],
    ]);

    $res = $this->getJson('/api/v1/super-admin/dashboard', $headers)->assertOk();
    $trend = $res->json('data.monthly_revenue_trend');

    expect($trend)->toBeArray()->toHaveCount(6);
    $latestMonth = $trend[5];
    expect($latestMonth['month'])->toBe(now()->format('Y-m'))
        ->and($latestMonth['revenue'])->toBe('575.0000')
        ->and($latestMonth['invoices_count'])->toBe(1)
        ->and($latestMonth['new_tenants'])->toBe(1);
});
