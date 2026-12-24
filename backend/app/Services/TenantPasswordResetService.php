<?php

namespace App\Services;

use App\Core\Audit\AuditLogger;
use App\Mail\TenantPasswordResetMail;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

class TenantPasswordResetService
{
    public function __construct(
        private readonly AuditLogger $auditLogger
    ) {}

    public function sendResetLink(Tenant $tenant, string $email, Request $request): bool
    {
        $normalizedEmail = strtolower(trim($email));

        /** @var User|null $user */
        $user = User::query()
            ->where('email', $normalizedEmail)
            ->where('is_active', true)
            ->first();

        if ($user === null) {
            // Do not leak whether the email exists.
            return false;
        }

        $plainToken = Str::random(64);
        $expiresMinutes = (int) config('auth.passwords.users.expire', 60);

        DB::table('password_reset_tokens')->upsert(
            [
                [
                    'tenant_id' => $tenant->id,
                    'email' => $normalizedEmail,
                    'token' => Hash::make($plainToken),
                    'created_at' => now(),
                ],
            ],
            ['tenant_id', 'email'],
            ['token', 'created_at']
        );

        $baseDomain = (string) config('tenancy.base_domain', 'localhost');
        $scheme = app()->environment('production') ? 'https' : 'http';
        $resetUrl = sprintf(
            '%s://%s.%s/reset-password?token=%s&email=%s',
            $scheme,
            $tenant->slug,
            $baseDomain,
            urlencode($plainToken),
            urlencode($normalizedEmail)
        );

        Mail::to($user->email)->queue(new TenantPasswordResetMail(
            tenantName: $tenant->name,
            tenantSlug: $tenant->slug,
            userName: $user->name,
            resetToken: $plainToken,
            resetUrl: $resetUrl,
            expiresInMinutes: $expiresMinutes,
        ));

        $this->auditLogger->record(
            event: 'tenant.auth.password_reset_requested',
            actor: $user,
            auditable: $user,
            request: $request,
            tenantId: $tenant->id,
        );

        return true;
    }

    public function resetPassword(
        Tenant $tenant,
        string $email,
        string $token,
        string $newPassword,
        Request $request
    ): bool {
        $normalizedEmail = strtolower(trim($email));
        $expiresMinutes = (int) config('auth.passwords.users.expire', 60);

        $record = DB::table('password_reset_tokens')
            ->where('tenant_id', $tenant->id)
            ->where('email', $normalizedEmail)
            ->first();

        if ($record === null) {
            return false;
        }

        $createdAt = Carbon::parse($record->created_at);
        if ($createdAt->addMinutes($expiresMinutes)->isPast()) {
            DB::table('password_reset_tokens')
                ->where('tenant_id', $tenant->id)
                ->where('email', $normalizedEmail)
                ->delete();

            return false;
        }

        if (! Hash::check($token, (string) $record->token)) {
            return false;
        }

        /** @var User|null $user */
        $user = User::query()
            ->where('email', $normalizedEmail)
            ->where('is_active', true)
            ->first();

        if ($user === null) {
            return false;
        }

        DB::transaction(function () use ($tenant, $user, $normalizedEmail, $newPassword, $request): void {
            $user->forceFill([
                'password' => $newPassword,
                'remember_token' => Str::random(60),
            ])->save();

            // Revoke existing tokens upon password reset.
            $user->tokens()->delete();

            DB::table('password_reset_tokens')
                ->where('tenant_id', $tenant->id)
                ->where('email', $normalizedEmail)
                ->delete();

            $this->auditLogger->record(
                event: 'tenant.auth.password_reset_completed',
                actor: $user,
                auditable: $user,
                request: $request,
                tenantId: $tenant->id,
            );
        });

        return true;
    }
}
