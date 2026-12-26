<?php

namespace App\Http\Controllers\Api\V1\SuperAdmin;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\SuperAdmin;
use App\Services\Profile\SessionManagementService;
use App\Services\TenantHub\TenantFileService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ProfileController extends Controller
{
    public function __construct(
        private readonly SessionManagementService $sessionService,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function show(Request $request): JsonResponse
    {
        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        return ApiResponse::success([
            'profile' => $this->serializeProfile($admin),
        ], 'Super admin profile loaded.');
    }

    public function update(Request $request): JsonResponse
    {
        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'min:2', 'max:180'],
            'phone' => ['nullable', 'string', 'max:40'],
            'job_title' => ['nullable', 'string', 'max:120'],
            'locale' => ['sometimes', 'string', Rule::in(['ar', 'en'])],
            'theme_preference' => ['sometimes', 'string', Rule::in(['light', 'dark', 'system'])],
        ]);

        $oldValues = $admin->only(['name', 'phone', 'job_title', 'locale', 'theme_preference']);

        $admin->fill([
            'name' => isset($validated['name']) ? trim($validated['name']) : $admin->name,
            'phone' => array_key_exists('phone', $validated) ? ($validated['phone'] !== null ? trim((string) $validated['phone']) : null) : $admin->phone,
            'job_title' => array_key_exists('job_title', $validated) ? ($validated['job_title'] !== null ? trim((string) $validated['job_title']) : null) : $admin->job_title,
            'locale' => $validated['locale'] ?? $admin->locale ?? 'ar',
            'theme_preference' => $validated['theme_preference'] ?? $admin->theme_preference ?? 'system',
        ])->save();

        $this->auditLogger->record(
            event: 'super_admin.profile.updated',
            actor: $admin,
            auditable: $admin,
            oldValues: $oldValues,
            newValues: $admin->only(['name', 'phone', 'job_title', 'locale', 'theme_preference']),
            request: $request,
            tenantId: null,
        );

        return ApiResponse::success([
            'profile' => $this->serializeProfile($admin->fresh() ?? $admin),
        ], 'Profile updated successfully.');
    }

    public function uploadAvatar(Request $request): JsonResponse
    {
        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $request->validate([
            'avatar' => ['required', 'file', 'max:2048'],
        ]);

        $uploadedFile = $request->file('avatar');
        if ($uploadedFile === null) {
            return ApiResponse::error('Avatar image is required.', 422, ['avatar' => ['Avatar file missing.']]);
        }

        $originalName = $uploadedFile->getClientOriginalName();
        $clientExt = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
        if ($clientExt !== '' && in_array($clientExt, TenantFileService::BLOCKED_EXTENSIONS, true)) {
            return ApiResponse::error('This file type is blocked for security reasons.', 422, ['avatar' => ['Blocked file extension.']]);
        }

        $sizeBytes = (int) $uploadedFile->getSize();
        if ($sizeBytes <= 0 || $sizeBytes > SessionManagementService::MAX_AVATAR_BYTES) {
            return ApiResponse::error('Avatar image must be under 2 MB.', 422, ['avatar' => ['Max size is 2 MB.']]);
        }

        $detectedMime = $uploadedFile->getMimeType() ?: 'application/octet-stream';
        if (! array_key_exists($detectedMime, SessionManagementService::ALLOWED_AVATAR_MIMES)) {
            return ApiResponse::error(
                'Only PNG, JPG, and WEBP images are allowed for avatars.',
                422,
                ['avatar' => ["Unsupported MIME type: {$detectedMime}."]]
            );
        }

        $safeExt = $clientExt !== '' && in_array($clientExt, SessionManagementService::ALLOWED_AVATAR_MIMES[$detectedMime], true)
            ? $clientExt
            : SessionManagementService::ALLOWED_AVATAR_MIMES[$detectedMime][0];

        $relativePath = sprintf('platform/avatars/%s/%s.%s', $admin->id, Str::uuid7()->toString(), $safeExt);
        $rawContents = file_get_contents($uploadedFile->getRealPath());
        Storage::disk('local_private')->put($relativePath, is_string($rawContents) ? $rawContents : '');

        $previousPath = $admin->avatar_path;
        $admin->forceFill(['avatar_path' => $relativePath])->save();

        if (! empty($previousPath) && $previousPath !== $relativePath && Storage::disk('local_private')->exists($previousPath)) {
            Storage::disk('local_private')->delete($previousPath);
        }

        $this->auditLogger->record(
            event: 'super_admin.profile.avatar_updated',
            actor: $admin,
            auditable: $admin,
            newValues: ['avatar_path' => $relativePath, 'mime_type' => $detectedMime, 'size_bytes' => $sizeBytes],
            request: $request,
            tenantId: null,
        );

        $fresh = $admin->fresh() ?? $admin;

        return ApiResponse::success([
            'avatar_url' => $this->sessionService->buildSuperAdminAvatarUrl($fresh),
            'profile' => $this->serializeProfile($fresh),
        ], 'Avatar uploaded successfully.', 201);
    }

    public function showAvatar(SuperAdmin $admin): StreamedResponse|JsonResponse
    {
        if (empty($admin->avatar_path) || ! Storage::disk('local_private')->exists($admin->avatar_path)) {
            return ApiResponse::error('Avatar not found.', 404);
        }

        $mime = Storage::disk('local_private')->mimeType($admin->avatar_path) ?: 'image/png';

        return Storage::disk('local_private')->response($admin->avatar_path, basename($admin->avatar_path), [
            'Content-Type' => $mime,
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, max-age=300',
        ]);
    }

    public function updatePassword(Request $request): JsonResponse
    {
        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $validated = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'string', 'confirmed', Password::min(8)->letters()->numbers()],
            'revoke_other_sessions' => ['nullable', 'boolean'],
        ]);

        if (! Hash::check($validated['current_password'], $admin->password)) {
            return ApiResponse::error(
                'كلمة المرور الحالية غير صحيحة | Current password is incorrect.',
                422,
                ['current_password' => ['Current password is incorrect.']]
            );
        }

        $admin->forceFill(['password' => $validated['password']])->save();

        $revokeOthers = (bool) ($validated['revoke_other_sessions'] ?? true);
        $revokedCount = 0;
        if ($revokeOthers) {
            /** @var PersonalAccessToken|null $currentToken */
            $currentToken = $admin->currentAccessToken() instanceof PersonalAccessToken
                ? $admin->currentAccessToken()
                : null;
            $revokedCount = $this->sessionService->revokeOtherSessions($admin, $currentToken, $request, null);
        }

        $this->auditLogger->record(
            event: 'super_admin.profile.password_changed',
            actor: $admin,
            auditable: $admin,
            newValues: ['revoked_other_sessions' => $revokeOthers, 'revoked_count' => $revokedCount],
            request: $request,
            tenantId: null,
        );

        return ApiResponse::success([
            'revoked_sessions_count' => $revokedCount,
        ], 'Password updated successfully.');
    }

    public function sessions(Request $request): JsonResponse
    {
        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');
        $currentToken = $admin->currentAccessToken() instanceof PersonalAccessToken
            ? $admin->currentAccessToken()
            : null;

        return ApiResponse::success([
            'sessions' => $this->sessionService->listActiveSessions($admin, $currentToken),
        ], 'Active sessions loaded.');
    }

    public function revokeSession(Request $request, string $tokenId): JsonResponse
    {
        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');
        $currentToken = $admin->currentAccessToken() instanceof PersonalAccessToken
            ? $admin->currentAccessToken()
            : null;

        $this->sessionService->revokeSession($admin, $tokenId, $currentToken, $request, null);

        return ApiResponse::success(null, 'Session revoked successfully.');
    }

    public function revokeOtherSessions(Request $request): JsonResponse
    {
        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');
        $currentToken = $admin->currentAccessToken() instanceof PersonalAccessToken
            ? $admin->currentAccessToken()
            : null;

        $count = $this->sessionService->revokeOtherSessions($admin, $currentToken, $request, null);

        return ApiResponse::success([
            'revoked_count' => $count,
        ], 'Other active sessions revoked successfully.');
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeProfile(SuperAdmin $admin): array
    {
        return [
            'id' => $admin->id,
            'name' => $admin->name,
            'email' => $admin->email,
            'phone' => $admin->phone,
            'job_title' => $admin->job_title,
            'locale' => $admin->locale ?: 'ar',
            'theme_preference' => $admin->theme_preference ?: 'system',
            'avatar_url' => $this->sessionService->buildSuperAdminAvatarUrl($admin),
            'is_active' => $admin->is_active,
            'last_login_at' => $admin->last_login_at?->toIso8601String(),
            'active_sessions_count' => $admin->tokens()->count(),
        ];
    }
}
