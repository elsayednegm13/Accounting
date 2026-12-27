<?php

namespace App\Http\Controllers\Api\V1\Tenant;

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Models\TenantFile;
use App\Models\TenantNotification;
use App\Models\User;
use App\Services\TenantHub\TenantFileService;
use App\Services\TenantHub\TenantQuotaService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class BootstrapController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly TenantRbacService $rbacService,
        private readonly TenantQuotaService $quotaService,
        private readonly TenantFileService $fileService,
    ) {}

    public function __invoke(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant()->load('plan:id,code,name_ar,name_en,quotas,features');

        /** @var User $user */
        $user = $request->user('tenant')->load(['roles:id,code,name_ar,name_en,is_system', 'defaultBranch:id,code,name_ar,name_en']);

        $permissions = $this->rbacService->getUserPermissions($tenant, $user);
        $quotas = $this->quotaService->summary($tenant);

        $branding = is_array($tenant->branding) ? $tenant->branding : [];
        $fileIdsToLoad = array_values(array_unique(array_filter([
            ! empty($branding['logo_file_id']) ? (string) $branding['logo_file_id'] : null,
            ! empty($user->avatar_file_id) ? (string) $user->avatar_file_id : null,
        ])));

        $loadedFiles = $fileIdsToLoad !== []
            ? TenantFile::query()->whereIn('id', $fileIdsToLoad)->get()->keyBy('id')
            : collect();

        $logoUrl = null;
        if (! empty($branding['logo_file_id'])) {
            /** @var TenantFile|null $logoFile */
            $logoFile = $loadedFiles->get((string) $branding['logo_file_id']);
            if ($logoFile !== null) {
                $logoUrl = $this->fileService->generateSignedDownloadUrl($tenant, $logoFile);
            }
        }

        $avatarUrl = null;
        if (! empty($user->avatar_file_id)) {
            /** @var TenantFile|null $avatarFile */
            $avatarFile = $loadedFiles->get((string) $user->avatar_file_id);
            if ($avatarFile !== null) {
                $avatarUrl = $this->fileService->generateSignedDownloadUrl($tenant, $avatarFile);
            }
        }

        $unreadNotifications = TenantNotification::query()
            ->where('user_id', $user->id)
            ->whereNull('read_at')
            ->count();

        return ApiResponse::success([
            'tenant' => [
                'id' => $tenant->id,
                'name' => $tenant->name,
                'slug' => $tenant->slug,
                'status' => $tenant->status,
                'locale' => $tenant->locale,
                'currency' => $tenant->currency,
                'timezone' => $tenant->timezone,
                'trial_ends_at' => $tenant->trial_ends_at?->toIso8601String(),
                'subscription_ends_at' => $tenant->subscription_ends_at?->toIso8601String(),
                'settings' => $tenant->settings ?? [],
                'features' => $tenant->features ?? [],
                'branding' => array_merge($branding, ['logo_url' => $logoUrl]),
                'plan' => $tenant->plan ? [
                    'id' => $tenant->plan->id,
                    'code' => $tenant->plan->code,
                    'name_ar' => $tenant->plan->name_ar,
                    'name_en' => $tenant->plan->name_en,
                ] : null,
            ],
            'quotas' => $quotas,
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone,
                'job_title' => $user->job_title,
                'locale' => $user->locale,
                'theme_preference' => $user->theme_preference ?: 'system',
                'avatar_url' => $avatarUrl,
                'has_pos_pin' => ! empty($user->pos_pin_hash),
                'default_branch_id' => $user->default_branch_id,
                'default_branch' => $user->defaultBranch,
                'roles' => $user->roles->map(static fn ($r): array => [
                    'id' => $r->id,
                    'code' => $r->code,
                    'name_ar' => $r->name_ar,
                    'name_en' => $r->name_en,
                ])->values(),
                'permissions' => $permissions,
            ],
            'unread_notifications_count' => $unreadNotifications,
        ], 'Tenant bootstrap loaded.');
    }
}
