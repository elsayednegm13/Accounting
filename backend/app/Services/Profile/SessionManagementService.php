<?php

namespace App\Services\Profile;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Models\SuperAdmin;
use App\Models\User;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Laravel\Sanctum\NewAccessToken;
use Laravel\Sanctum\PersonalAccessToken;

class SessionManagementService
{
    public const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB

    /**
     * Strict whitelist for avatar image uploads.
     *
     * @var array<string, list<string>>
     */
    public const ALLOWED_AVATAR_MIMES = [
        'image/png' => ['png'],
        'image/jpeg' => ['jpg', 'jpeg'],
        'image/webp' => ['webp'],
    ];

    public function __construct(
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * Issue a Sanctum token and persist originating IP & User-Agent metadata on personal_access_tokens.
     *
     * @param  list<string>  $abilities
     */
    public function issueToken(
        SuperAdmin|User $authenticatable,
        string $name,
        array $abilities,
        ?Request $request = null,
    ): NewAccessToken {
        $newToken = $authenticatable->createToken($name, $abilities);

        $ip = $request?->ip();
        $ua = $request !== null ? trim((string) $request->userAgent()) : '';

        $newToken->accessToken->forceFill([
            'ip_address' => $ip ? Str::limit($ip, 45, '') : null,
            'user_agent' => $ua !== '' ? Str::limit($ua, 500, '') : null,
        ])->save();

        return $newToken;
    }

    /**
     * Return active sessions belonging strictly to this user with readable device/browser labels.
     *
     * @return list<array<string, mixed>>
     */
    public function listActiveSessions(SuperAdmin|User $user, ?PersonalAccessToken $currentToken = null): array
    {
        $tokens = $user->tokens()
            ->orderByDesc('last_used_at')
            ->orderByDesc('created_at')
            ->get();

        $currentId = $currentToken !== null ? (string) $currentToken->id : null;

        return $tokens->map(function (PersonalAccessToken $token) use ($currentId): array {
            $ua = is_string($token->user_agent) ? $token->user_agent : null;

            return [
                'id' => (string) $token->id,
                'name' => $token->name,
                'device_label' => $this->parseDeviceLabel($ua, $token->name),
                'device_type' => $this->detectDeviceType($ua),
                'ip_address' => $token->ip_address,
                'last_used_at' => $token->last_used_at?->toIso8601String(),
                'created_at' => $token->created_at?->toIso8601String(),
                'is_current' => $currentId !== null && (string) $token->id === $currentId,
            ];
        })->values()->all();
    }

    /**
     * Revoke a single session owned strictly by this user; forbids revoking the current session via this endpoint.
     */
    public function revokeSession(
        SuperAdmin|User $user,
        int|string $tokenId,
        ?PersonalAccessToken $currentToken = null,
        ?Request $request = null,
        ?string $tenantId = null,
    ): void {
        if (! is_numeric((string) $tokenId)) {
            throw new HttpResponseException(ApiResponse::error('Session not found.', 404));
        }

        /** @var PersonalAccessToken|null $token */
        $token = $user->tokens()->whereKey((int) $tokenId)->first();

        if ($token === null) {
            throw new HttpResponseException(ApiResponse::error('Session not found.', 404));
        }

        if ($currentToken !== null && (string) $token->id === (string) $currentToken->id) {
            throw new HttpResponseException(ApiResponse::error(
                'لا يمكن إنهاء الجلسة الحالية من قائمة الأجهزة، يرجى استخدام تسجيل الخروج | Cannot revoke the current active session.',
                422
            ));
        }

        $oldValues = [
            'token_id' => (string) $token->id,
            'name' => $token->name,
            'ip_address' => $token->ip_address,
        ];

        $token->delete();

        $event = $user instanceof SuperAdmin
            ? 'super_admin.profile.session_revoked'
            : 'tenant.profile.session_revoked';

        $this->auditLogger->record(
            event: $event,
            actor: $user,
            auditable: $user,
            oldValues: $oldValues,
            request: $request,
            tenantId: $tenantId,
        );
    }

    /**
     * Revoke all active tokens belonging to this user EXCEPT the current active token.
     */
    public function revokeOtherSessions(
        SuperAdmin|User $user,
        ?PersonalAccessToken $currentToken = null,
        ?Request $request = null,
        ?string $tenantId = null,
    ): int {
        $query = $user->tokens();
        if ($currentToken !== null) {
            $query->where('id', '!=', $currentToken->id);
        }

        $deletedCount = (int) $query->delete();

        $event = $user instanceof SuperAdmin
            ? 'super_admin.profile.other_sessions_revoked'
            : 'tenant.profile.other_sessions_revoked';

        $this->auditLogger->record(
            event: $event,
            actor: $user,
            auditable: $user,
            newValues: ['revoked_count' => $deletedCount],
            request: $request,
            tenantId: $tenantId,
        );

        return $deletedCount;
    }

    /**
     * Generate a short-lived signed download URL for a Super Admin private avatar.
     */
    public function buildSuperAdminAvatarUrl(SuperAdmin $admin, int $ttlMinutes = 30): ?string
    {
        if (empty($admin->avatar_path)) {
            return null;
        }

        return URL::temporarySignedRoute(
            'api.v1.super_admin.profile.avatar.show',
            now()->addMinutes($ttlMinutes),
            [
                'admin' => $admin->id,
                'v' => substr(sha1((string) $admin->avatar_path), 0, 12),
            ]
        );
    }

    private function detectDeviceType(?string $userAgent): string
    {
        if ($userAgent === null || trim($userAgent) === '') {
            return 'desktop';
        }

        $ua = strtolower($userAgent);
        if (str_contains($ua, 'ipad') || str_contains($ua, 'tablet')) {
            return 'tablet';
        }
        if (str_contains($ua, 'iphone') || str_contains($ua, 'android') || str_contains($ua, 'mobile')) {
            return 'mobile';
        }

        return 'desktop';
    }

    private function parseDeviceLabel(?string $userAgent, string $fallbackName): string
    {
        if ($userAgent === null || trim($userAgent) === '' || str_starts_with(strtolower($userAgent), 'symfony')) {
            return $this->humanizeTokenName($fallbackName);
        }

        $browser = match (true) {
            str_contains($userAgent, 'Edg/') => 'Microsoft Edge',
            str_contains($userAgent, 'OPR/') || str_contains($userAgent, 'Opera') => 'Opera',
            str_contains($userAgent, 'Firefox/') => 'Firefox',
            str_contains($userAgent, 'Chrome/') && ! str_contains($userAgent, 'Chromium') => 'Google Chrome',
            str_contains($userAgent, 'Safari/') && ! str_contains($userAgent, 'Chrome/') => 'Safari',
            default => null,
        };

        $os = match (true) {
            str_contains($userAgent, 'Windows') => 'Windows',
            str_contains($userAgent, 'iPhone') || str_contains($userAgent, 'iPad') => 'iOS',
            str_contains($userAgent, 'Mac OS X') || str_contains($userAgent, 'Macintosh') => 'macOS',
            str_contains($userAgent, 'Android') => 'Android',
            str_contains($userAgent, 'Linux') => 'Linux',
            default => null,
        };

        if ($browser !== null && $os !== null) {
            return "{$browser} · {$os}";
        }
        if ($browser !== null) {
            return $browser;
        }
        if ($os !== null) {
            return $os;
        }

        return $this->humanizeTokenName($fallbackName);
    }

    private function humanizeTokenName(string $name): string
    {
        return match ($name) {
            'super-admin-web', 'super-admin-api' => 'متصفح الويب',
            'tenant-web', 'tenant-api' => 'بوابة المنشأة',
            'pos-pwa' => 'تطبيق نقاط البيع',
            'tenant-onboarding-handoff' => 'جلسة التأسيس الفوري',
            default => Str::limit($name, 60),
        };
    }
}
