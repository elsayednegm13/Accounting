<?php

use App\Core\Tenancy\TenantContext;
use App\Mail\TenantEmailVerificationMail;
use App\Mail\TenantPasswordResetMail;
use App\Models\SuperAdmin;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Support\Facades\Mail;

it('authenticates super admin and invalidates token on logout', function (): void {
    SuperAdmin::query()->create([
        'name' => 'Platform Admin',
        'email' => 'admin@platform.test',
        'password' => 'SuperSecret123!',
        'is_active' => true,
    ]);

    $login = $this->postJson('/api/v1/super-admin/auth/login', [
        'email' => 'admin@platform.test',
        'password' => 'SuperSecret123!',
    ]);

    $login->assertOk()
        ->assertJsonPath('success', true)
        ->assertJsonPath('data.super_admin.email', 'admin@platform.test');

    $token = $login->json('data.token');

    $this->getJson('/api/v1/super-admin/auth/me', ['Authorization' => 'Bearer '.$token])
        ->assertOk()
        ->assertJsonPath('data.super_admin.email', 'admin@platform.test');

    $this->postJson('/api/v1/super-admin/auth/logout', [], ['Authorization' => 'Bearer '.$token])
        ->assertOk()
        ->assertJsonPath('success', true);

    $this->getJson('/api/v1/super-admin/auth/me', ['Authorization' => 'Bearer '.$token])
        ->assertUnauthorized();
});

it('handles tenant login, logout, queued bilingual password reset, and queued email verification', function (): void {
    Mail::fake();

    $context = app(TenantContext::class);

    $tenant = Tenant::query()->create([
        'name' => 'Riyadh Tech',
        'slug' => 'riyadh-tech',
        'status' => Tenant::STATUS_ACTIVE,
    ]);

    $user = $context->runForTenant($tenant, static fn (): User => User::query()->create([
        'name' => 'Khalid',
        'email' => 'khalid@riyadhtech.test',
        'password' => 'OldPassword123!',
        'is_active' => true,
    ]));

    // 1. Tenant login & profile
    $login = $this->postJson('/api/v1/tenant/auth/login', [
        'email' => 'khalid@riyadhtech.test',
        'password' => 'OldPassword123!',
    ], ['X-Tenant-Slug' => 'riyadh-tech']);

    $login->assertOk()
        ->assertJsonPath('success', true)
        ->assertJsonPath('data.user.email', 'khalid@riyadhtech.test');

    $token = $login->json('data.token');

    // 2. Email verification notification is queued with bilingual content
    $this->postJson('/api/v1/tenant/auth/email/verification-notification', [], [
        'X-Tenant-Slug' => 'riyadh-tech',
        'Authorization' => 'Bearer '.$token,
    ])->assertStatus(202)
        ->assertJsonPath('success', true);

    $capturedVerificationUrl = null;
    Mail::assertQueued(TenantEmailVerificationMail::class, function (TenantEmailVerificationMail $mail) use (&$capturedVerificationUrl): bool {
        $capturedVerificationUrl = $mail->verificationUrl;
        $rendered = $mail->render();

        return $mail->hasTo('khalid@riyadhtech.test')
            && str_contains($rendered, 'تفعيل البريد الإلكتروني')
            && str_contains($rendered, 'Verify Your Email Address');
    });

    expect($capturedVerificationUrl)->not->toBeNull();

    // Verify email via signed URL
    $this->getJson($capturedVerificationUrl, ['X-Tenant-Slug' => 'riyadh-tech'])
        ->assertOk()
        ->assertJsonPath('success', true);

    $context->runForTenant($tenant, static function () use ($user): void {
        expect($user->fresh()->hasVerifiedEmail())->toBeTrue();
    });

    // 3. Forgot password queues bilingual reset email
    $this->postJson('/api/v1/tenant/auth/forgot-password', [
        'email' => 'khalid@riyadhtech.test',
    ], ['X-Tenant-Slug' => 'riyadh-tech'])
        ->assertOk()
        ->assertJsonPath('success', true);

    $capturedResetToken = null;
    Mail::assertQueued(TenantPasswordResetMail::class, function (TenantPasswordResetMail $mail) use (&$capturedResetToken): bool {
        $capturedResetToken = $mail->resetToken;
        $rendered = $mail->render();

        return $mail->hasTo('khalid@riyadhtech.test')
            && str_contains($rendered, 'استعادة كلمة المرور')
            && str_contains($rendered, 'Password Reset Request');
    });

    expect($capturedResetToken)->not->toBeNull();

    // 4. Reset password succeeds and invalidates old credentials
    $this->postJson('/api/v1/tenant/auth/reset-password', [
        'token' => $capturedResetToken,
        'email' => 'khalid@riyadhtech.test',
        'password' => 'NewPassword456!',
        'password_confirmation' => 'NewPassword456!',
    ], ['X-Tenant-Slug' => 'riyadh-tech'])
        ->assertOk()
        ->assertJsonPath('success', true);

    // Old password rejected
    $this->postJson('/api/v1/tenant/auth/login', [
        'email' => 'khalid@riyadhtech.test',
        'password' => 'OldPassword123!',
    ], ['X-Tenant-Slug' => 'riyadh-tech'])
        ->assertUnauthorized();

    // New password accepted and logout invalidates token
    $relogin = $this->postJson('/api/v1/tenant/auth/login', [
        'email' => 'khalid@riyadhtech.test',
        'password' => 'NewPassword456!',
    ], ['X-Tenant-Slug' => 'riyadh-tech']);
    $relogin->assertOk();
    $newToken = $relogin->json('data.token');

    $this->postJson('/api/v1/tenant/auth/logout', [], [
        'X-Tenant-Slug' => 'riyadh-tech',
        'Authorization' => 'Bearer '.$newToken,
    ])->assertOk();

    $this->getJson('/api/v1/tenant/auth/me', [
        'X-Tenant-Slug' => 'riyadh-tech',
        'Authorization' => 'Bearer '.$newToken,
    ])->assertUnauthorized();
});

it('reports healthy postgres accounting_app, redis, gotenberg and has resend mailer configured', function (): void {
    expect(config('mail.mailers.resend.transport'))->toBe('resend');

    $response = $this->getJson('/api/v1/health');

    $response->assertOk()
        ->assertJsonPath('success', true)
        ->assertJsonPath('data.status', 'healthy')
        ->assertJsonPath('data.services.postgres.ok', true)
        ->assertJsonPath('data.services.postgres.user', 'accounting_app')
        ->assertJsonPath('data.services.postgres.bypass_rls', false)
        ->assertJsonPath('data.services.redis.ok', true)
        ->assertJsonPath('data.services.gotenberg.ok', true);
});
