<?php

namespace App\Http\Controllers\Api\V1\Tenant;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Rbac\TenantPermissions;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Models\TenantFile;
use App\Models\User;
use App\Services\Profile\SessionManagementService;
use App\Services\TenantHub\TenantFileService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Laravel\Sanctum\PersonalAccessToken;

class ProfileController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly SessionManagementService $sessionService,
        private readonly TenantFileService $fileService,
        private readonly TenantRbacService $rbacService,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function show(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant')->load(['roles:id,code,name_ar,name_en', 'defaultBranch:id,code,name_ar,name_en']);

        return ApiResponse::success([
            'profile' => $this->serializeProfile($tenant, $user),
        ], 'User profile loaded.');
    }

    public function update(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'min:2', 'max:180'],
            'phone' => ['nullable', 'string', 'max:40'],
            'job_title' => ['nullable', 'string', 'max:120'],
            'locale' => ['sometimes', 'string', Rule::in(['ar', 'en'])],
            'theme_preference' => ['sometimes', 'string', Rule::in(['light', 'dark', 'system'])],
        ]);

        $oldValues = $user->only(['name', 'phone', 'job_title', 'locale', 'theme_preference']);

        $user->fill([
            'name' => isset($validated['name']) ? trim($validated['name']) : $user->name,
            'phone' => array_key_exists('phone', $validated) ? ($validated['phone'] !== null ? trim((string) $validated['phone']) : null) : $user->phone,
            'job_title' => array_key_exists('job_title', $validated) ? ($validated['job_title'] !== null ? trim((string) $validated['job_title']) : null) : $user->job_title,
            'locale' => $validated['locale'] ?? $user->locale ?? 'ar',
            'theme_preference' => $validated['theme_preference'] ?? $user->theme_preference ?? 'system',
        ])->save();

        $this->auditLogger->record(
            event: 'tenant.profile.updated',
            actor: $user,
            auditable: $user,
            oldValues: $oldValues,
            newValues: $user->only(['name', 'phone', 'job_title', 'locale', 'theme_preference']),
            request: $request,
            tenantId: $tenant->id,
        );

        $fresh = $user->fresh(['roles:id,code,name_ar,name_en', 'defaultBranch:id,code,name_ar,name_en']) ?? $user;

        return ApiResponse::success([
            'profile' => $this->serializeProfile($tenant, $fresh),
        ], 'Profile updated successfully.');
    }

    public function uploadAvatar(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');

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

        $record = $this->fileService->upload(
            tenant: $tenant,
            user: $user,
            uploadedFile: $uploadedFile,
            category: 'avatar',
            request: $request,
        );

        $oldFileId = $user->avatar_file_id;
        $user->forceFill(['avatar_file_id' => $record->id])->save();

        if (! empty($oldFileId) && $oldFileId !== $record->id) {
            $oldFile = TenantFile::query()->find($oldFileId);
            if ($oldFile !== null) {
                $this->fileService->delete($tenant, $user, $oldFile, $request);
            }
        }

        $this->auditLogger->record(
            event: 'tenant.profile.avatar_updated',
            actor: $user,
            auditable: $user,
            newValues: ['avatar_file_id' => $record->id],
            request: $request,
            tenantId: $tenant->id,
        );

        $fresh = $user->fresh(['roles:id,code,name_ar,name_en', 'defaultBranch:id,code,name_ar,name_en']) ?? $user;

        return ApiResponse::success([
            'avatar_file_id' => $record->id,
            'avatar_url' => $this->fileService->generateSignedDownloadUrl($tenant, $record),
            'profile' => $this->serializeProfile($tenant, $fresh),
        ], 'Avatar uploaded successfully.', 201);
    }

    public function updatePassword(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');

        $validated = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'string', 'confirmed', Password::min(8)->letters()->numbers()],
            'revoke_other_sessions' => ['nullable', 'boolean'],
        ]);

        if (! Hash::check($validated['current_password'], $user->password)) {
            return ApiResponse::error(
                'كلمة المرور الحالية غير صحيحة | Current password is incorrect.',
                422,
                ['current_password' => ['Current password is incorrect.']]
            );
        }

        $user->forceFill(['password' => $validated['password']])->save();

        $revokeOthers = (bool) ($validated['revoke_other_sessions'] ?? true);
        $revokedCount = 0;
        if ($revokeOthers) {
            $currentToken = $user->currentAccessToken() instanceof PersonalAccessToken
                ? $user->currentAccessToken()
                : null;
            $revokedCount = $this->sessionService->revokeOtherSessions($user, $currentToken, $request, $tenant->id);
        }

        $this->auditLogger->record(
            event: 'tenant.profile.password_changed',
            actor: $user,
            auditable: $user,
            newValues: ['revoked_other_sessions' => $revokeOthers, 'revoked_count' => $revokedCount],
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success([
            'revoked_sessions_count' => $revokedCount,
        ], 'Password updated successfully.');
    }

    public function sessions(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user('tenant');
        $currentToken = $user->currentAccessToken() instanceof PersonalAccessToken
            ? $user->currentAccessToken()
            : null;

        return ApiResponse::success([
            'sessions' => $this->sessionService->listActiveSessions($user, $currentToken),
        ], 'Active sessions loaded.');
    }

    public function revokeSession(Request $request, string $tokenId): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');
        $currentToken = $user->currentAccessToken() instanceof PersonalAccessToken
            ? $user->currentAccessToken()
            : null;

        $this->sessionService->revokeSession($user, $tokenId, $currentToken, $request, $tenant->id);

        return ApiResponse::success(null, 'Session revoked successfully.');
    }

    public function revokeOtherSessions(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');
        $currentToken = $user->currentAccessToken() instanceof PersonalAccessToken
            ? $user->currentAccessToken()
            : null;

        $count = $this->sessionService->revokeOtherSessions($user, $currentToken, $request, $tenant->id);

        return ApiResponse::success([
            'revoked_count' => $count,
        ], 'Other active sessions revoked successfully.');
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeProfile(Tenant $tenant, User $user): array
    {
        $avatarUrl = null;
        if (! empty($user->avatar_file_id)) {
            $avatarFile = TenantFile::query()->find($user->avatar_file_id);
            if ($avatarFile !== null) {
                $avatarUrl = $this->fileService->generateSignedDownloadUrl($tenant, $avatarFile);
            }
        }

        $permissions = $this->rbacService->getUserPermissions($tenant, $user);

        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'phone' => $user->phone,
            'job_title' => $user->job_title,
            'locale' => $user->locale ?: 'ar',
            'theme_preference' => $user->theme_preference ?: 'system',
            'avatar_file_id' => $user->avatar_file_id,
            'avatar_url' => $avatarUrl,
            'default_branch_id' => $user->default_branch_id,
            'default_branch' => $user->defaultBranch,
            'roles' => $user->roles->map(static fn ($r): array => [
                'id' => $r->id,
                'code' => $r->code,
                'name_ar' => $r->name_ar,
                'name_en' => $r->name_en,
            ])->values(),
            'can_override_pos' => in_array(TenantPermissions::POS_OVERRIDE, $permissions, true),
            'has_pos_pin' => ! empty($user->pos_pin_hash),
            'active_sessions_count' => $user->tokens()->count(),
        ];
    }
}
