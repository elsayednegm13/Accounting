<?php

namespace App\Http\Controllers\Api\V1\Tenant;

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\PlatformInvoice;
use App\Models\Tenant;
use App\Models\TenantFile;
use App\Models\TenantNotification;
use App\Models\User;
use App\Services\Platform\TenantFeatureService;
use App\Services\Tenancy\BranchScopeService;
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
        private readonly TenantFeatureService $featureService,
        private readonly BranchScopeService $branchScope,
    ) {}

    public function __invoke(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant()->load('plan:id,code,preset_type,name_ar,name_en,quotas,features');

        /** @var User $user */
        $user = $request->user('tenant')->load(['roles:id,code,name_ar,name_en,is_system', 'defaultBranch:id,code,name_ar,name_en']);

        $permissions = $this->rbacService->getUserPermissions($tenant, $user);
        $quotas = $this->quotaService->summary($tenant);
        $effectiveFeatures = $this->featureService->effectiveFeatures($tenant);
        $isPosOnly = (bool) ($effectiveFeatures['is_pos_only'] ?? false);
        $allowedBranches = $this->branchScope->allowedBranches($user)->map(static fn (Branch $b): array => [
            'id' => $b->id,
            'code' => $b->code,
            'name_ar' => $b->name_ar,
            'name_en' => $b->name_en,
            'is_main' => (bool) $b->is_main,
        ])->values();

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

        $unpaidInvoiceId = PlatformInvoice::query()
            ->where('tenant_id', $tenant->id)
            ->whereIn('status', [PlatformInvoice::STATUS_ISSUED, PlatformInvoice::STATUS_OVERDUE])
            ->orderBy('due_date')
            ->orderByDesc('created_at')
            ->value('id');

        return ApiResponse::success([
            'tenant' => [
                'id' => $tenant->id,
                'name' => $tenant->name,
                'slug' => $tenant->slug,
                'status' => $tenant->status,
                'billing_only' => $tenant->isSuspended(),
                'is_readonly' => $tenant->isReadOnly(),
                'unpaid_invoice_id' => is_string($unpaidInvoiceId) && $unpaidInvoiceId !== '' ? $unpaidInvoiceId : null,
                'deployment_preset' => $tenant->deployment_preset ?: TenantFeatureService::PRESET_FULL_SUITE,
                'is_pos_only' => $isPosOnly,
                'locale' => $tenant->locale,
                'currency' => $tenant->currency,
                'timezone' => $tenant->timezone,
                'trial_ends_at' => $tenant->trial_ends_at?->toIso8601String(),
                'subscription_ends_at' => $tenant->subscription_ends_at?->toIso8601String(),
                'settings' => $tenant->settings ?? [],
                'features' => $effectiveFeatures,
                'effective_features' => $effectiveFeatures,
                'branding' => array_merge($branding, ['logo_url' => $logoUrl]),
                'plan' => $tenant->plan ? [
                    'id' => $tenant->plan->id,
                    'code' => $tenant->plan->code,
                    'preset_type' => $tenant->plan->preset_type ?? TenantFeatureService::PRESET_FULL_SUITE,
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
                'branch_access_mode' => $user->branch_access_mode ?: User::BRANCH_ACCESS_ALL,
                'allowed_branches' => $allowedBranches,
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
