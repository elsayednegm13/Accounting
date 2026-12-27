<?php

namespace App\Http\Controllers\Api\V1\SuperAdmin;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\Rules\ValidTenantSlug;
use App\Core\Tenancy\TenantCacheService;
use App\Http\Controllers\Controller;
use App\Models\Plan;
use App\Models\SuperAdmin;
use App\Models\Tenant;
use App\Services\Platform\TenantFeatureService;
use App\Services\Platform\TenantProvisioningService;
use App\Support\ApiPaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class TenantController extends Controller
{
    public function __construct(
        private readonly TenantProvisioningService $provisioningService,
        private readonly TenantFeatureService $featureService,
        private readonly TenantCacheService $tenantCacheService,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $query = Tenant::query()->with('plan:id,code,preset_type,name_ar,name_en,price_monthly,currency,quotas,features');

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(static function ($q) use ($search): void {
                $q->where('name', 'ilike', "%{$search}%")
                    ->orWhere('slug', 'ilike', "%{$search}%");
            });
        }

        if ($status = trim((string) $request->query('status', ''))) {
            $query->where('status', $status);
        }

        if ($planId = trim((string) $request->query('plan_id', ''))) {
            $query->where('plan_id', $planId);
        }

        $paged = ApiPaginator::paginate($query->latest('created_at'), $request);
        $enriched = collect($paged['items'])->map(fn (Tenant $t): array => $this->formatTenant($t))->values();

        return ApiResponse::success([
            'tenants' => $enriched,
            'presets' => $this->featureService->presetCatalog(),
            'meta' => $paged['meta'],
        ], 'Tenants fetched.');
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:180'],
            'slug' => ['required', 'string', 'max:63', new ValidTenantSlug, 'unique:tenants,slug'],
            'custom_domain' => ['nullable', 'string', 'max:190', 'unique:tenants,custom_domain'],
            'status' => ['nullable', 'string', Rule::in(Tenant::VALID_STATUSES)],
            'plan_id' => ['nullable', 'uuid', 'exists:plans,id'],
            'deployment_preset' => ['nullable', 'string', Rule::in(TenantFeatureService::VALID_PRESETS)],
            'apply_preset_defaults' => ['nullable', 'boolean'],
            'trial_days' => ['nullable', 'integer', 'min:1', 'max:365'],
            'locale' => ['nullable', 'string', Rule::in(['ar', 'en'])],
            'currency' => ['nullable', 'string', 'size:3'],
            'timezone' => ['nullable', 'string', 'max:64'],
            'features' => ['nullable', 'array'],
            'feature_overrides' => ['nullable', 'array'],
            'quota_overrides' => ['nullable', 'array'],
            'branding' => ['nullable', 'array'],
            'admin_name' => ['required', 'string', 'max:150'],
            'admin_email' => ['required', 'string', 'email', 'max:190'],
            'admin_password' => ['required', 'string', Password::min(8)],
        ]);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $result = $this->provisioningService->provision($validated, $admin, $request);

        return ApiResponse::success([
            'tenant' => $this->formatTenant($result['tenant']),
            'admin_user' => [
                'id' => $result['admin_user']->id,
                'name' => $result['admin_user']->name,
                'email' => $result['admin_user']->email,
            ],
        ], 'Tenant provisioned successfully.', 201);
    }

    public function show(Tenant $tenant): JsonResponse
    {
        return ApiResponse::success([
            'tenant' => $this->formatTenant($tenant->load('plan')),
            'presets' => $this->featureService->presetCatalog(),
        ], 'Tenant fetched.');
    }

    public function update(Request $request, Tenant $tenant): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:180'],
            'slug' => ['sometimes', 'string', 'max:63', new ValidTenantSlug, Rule::unique('tenants', 'slug')->ignore($tenant->id)],
            'custom_domain' => ['nullable', 'string', 'max:190', Rule::unique('tenants', 'custom_domain')->ignore($tenant->id)],
            'status' => ['sometimes', 'string', Rule::in(Tenant::VALID_STATUSES)],
            'plan_id' => ['nullable', 'uuid', 'exists:plans,id'],
            'deployment_preset' => ['sometimes', 'string', Rule::in(TenantFeatureService::VALID_PRESETS)],
            'apply_preset_defaults' => ['sometimes', 'boolean'],
            'trial_ends_at' => ['nullable', 'date'],
            'subscription_ends_at' => ['nullable', 'date'],
            'locale' => ['sometimes', 'string', Rule::in(['ar', 'en'])],
            'currency' => ['sometimes', 'string', 'size:3'],
            'timezone' => ['sometimes', 'string', 'max:64'],
            'features' => ['sometimes', 'array'],
            'feature_overrides' => ['sometimes', 'array'],
            'quota_overrides' => ['sometimes', 'array'],
            'sync_plan_features' => ['sometimes', 'boolean'],
            'branding' => ['sometimes', 'array'],
            'settings' => ['sometimes', 'array'],
        ]);

        $oldValues = $tenant->only(['name', 'slug', 'status', 'plan_id', 'deployment_preset', 'features', 'feature_overrides', 'quota_overrides', 'branding']);

        if (isset($validated['slug'])) {
            $validated['slug'] = strtolower(trim($validated['slug']));
        }
        if (array_key_exists('custom_domain', $validated) && $validated['custom_domain'] !== null) {
            $trimmed = strtolower(trim((string) $validated['custom_domain']));
            $validated['custom_domain'] = $trimmed !== '' ? $trimmed : null;
        }

        $syncPlanFeatures = (bool) ($validated['sync_plan_features'] ?? false);
        $applyPresetDefaults = (bool) ($validated['apply_preset_defaults'] ?? false);
        unset($validated['sync_plan_features'], $validated['apply_preset_defaults']);

        if ($syncPlanFeatures && ! empty($validated['plan_id'])) {
            /** @var Plan|null $plan */
            $plan = Plan::query()->find($validated['plan_id']);
            if ($plan !== null) {
                $validated['features'] = array_merge($plan->features ?? [], $validated['features'] ?? []);
            }
        } elseif (isset($validated['features'])) {
            $validated['features'] = array_merge($tenant->features ?? [], $validated['features']);
        }

        if ($applyPresetDefaults && isset($validated['deployment_preset']) && $validated['deployment_preset'] !== TenantFeatureService::PRESET_CUSTOM) {
            $presetFeatures = $this->featureService->presetFeatures($validated['deployment_preset']);
            $explicitOverrides = isset($validated['feature_overrides'])
                ? $this->featureService->normalizeFeatureOverrides($validated['feature_overrides'])
                : [];
            $validated['feature_overrides'] = array_merge($presetFeatures, $explicitOverrides);
        } elseif (isset($validated['feature_overrides'])) {
            $validated['feature_overrides'] = $this->featureService->normalizeFeatureOverrides($validated['feature_overrides']);
        }

        if (isset($validated['quota_overrides'])) {
            $validated['quota_overrides'] = $this->featureService->normalizeQuotaOverrides($validated['quota_overrides']);
        }

        $tenant->update($validated);
        $fresh = $tenant->fresh()->load('plan');
        $this->tenantCacheService->forget($fresh);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $this->auditLogger->record(
            event: 'platform.tenant.updated',
            actor: $admin,
            auditable: $tenant,
            oldValues: $oldValues,
            newValues: $fresh->only(['name', 'slug', 'status', 'plan_id', 'deployment_preset', 'features', 'feature_overrides', 'quota_overrides', 'branding']),
            request: $request,
            tenantId: null,
        );

        return ApiResponse::success(['tenant' => $this->formatTenant($fresh)], 'Tenant updated successfully.');
    }

    public function customization(Request $request, Tenant $tenant): JsonResponse
    {
        $validated = $request->validate([
            'deployment_preset' => ['sometimes', 'string', Rule::in(TenantFeatureService::VALID_PRESETS)],
            'apply_preset_defaults' => ['sometimes', 'boolean'],
            'feature_overrides' => ['sometimes', 'array'],
            'quota_overrides' => ['sometimes', 'array'],
            'quota_overrides.max_users' => ['nullable', 'integer', 'min:0', 'max:100000'],
            'quota_overrides.max_branches' => ['nullable', 'integer', 'min:0', 'max:10000'],
            'quota_overrides.max_registers' => ['nullable', 'integer', 'min:0', 'max:10000'],
            'quota_overrides.max_storage_mb' => ['nullable', 'integer', 'min:0', 'max:10000000'],
            'quota_overrides.storage_limit_mb' => ['nullable', 'integer', 'min:0', 'max:10000000'],
        ]);

        $oldValues = $tenant->only(['deployment_preset', 'feature_overrides', 'quota_overrides']);

        $preset = (string) ($validated['deployment_preset'] ?? $tenant->deployment_preset ?? TenantFeatureService::PRESET_FULL_SUITE);
        $applyPresetDefaults = (bool) ($validated['apply_preset_defaults'] ?? false);

        $featureOverrides = is_array($tenant->feature_overrides) ? $tenant->feature_overrides : [];
        if ($applyPresetDefaults && $preset !== TenantFeatureService::PRESET_CUSTOM) {
            $featureOverrides = $this->featureService->presetFeatures($preset);
        }
        if (array_key_exists('feature_overrides', $validated)) {
            $incoming = $this->featureService->normalizeFeatureOverrides($validated['feature_overrides']);
            $featureOverrides = $applyPresetDefaults
                ? array_merge($featureOverrides, $incoming)
                : $incoming;
        }

        $quotaOverrides = array_key_exists('quota_overrides', $validated)
            ? $this->featureService->normalizeQuotaOverrides($validated['quota_overrides'])
            : (is_array($tenant->quota_overrides) ? $tenant->quota_overrides : []);

        $tenant->update([
            'deployment_preset' => $preset,
            'feature_overrides' => $featureOverrides,
            'quota_overrides' => $quotaOverrides,
        ]);

        $fresh = $tenant->fresh()->load('plan');
        $this->tenantCacheService->forget($fresh);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $this->auditLogger->record(
            event: 'platform.tenant.customization_updated',
            actor: $admin,
            auditable: $tenant,
            oldValues: $oldValues,
            newValues: $fresh->only(['deployment_preset', 'feature_overrides', 'quota_overrides']),
            request: $request,
            tenantId: null,
        );

        return ApiResponse::success([
            'tenant' => $this->formatTenant($fresh),
            'effective_features' => $this->featureService->effectiveFeatures($fresh),
            'effective_quotas' => $this->featureService->effectiveQuotas($fresh),
            'is_pos_only' => $this->featureService->isPosOnly($fresh),
        ], 'Tenant customization updated successfully.');
    }

    public function destroy(Request $request, Tenant $tenant): JsonResponse
    {
        $oldValues = $tenant->only(['id', 'name', 'slug', 'status']);
        $tenant->delete();

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $this->auditLogger->record(
            event: 'platform.tenant.deleted',
            actor: $admin,
            auditable: $tenant,
            oldValues: $oldValues,
            request: $request,
            tenantId: null,
        );

        return ApiResponse::success(null, 'Tenant archived successfully.');
    }

    /**
     * @return array<string, mixed>
     */
    private function formatTenant(Tenant $tenant): array
    {
        $arr = $tenant->toArray();
        $effectiveFeatures = $this->featureService->effectiveFeatures($tenant);
        $arr['deployment_preset'] = $tenant->deployment_preset ?: TenantFeatureService::PRESET_FULL_SUITE;
        $arr['feature_overrides'] = is_array($tenant->feature_overrides) ? $tenant->feature_overrides : [];
        $arr['quota_overrides'] = is_array($tenant->quota_overrides) ? $tenant->quota_overrides : [];
        $arr['effective_features'] = $effectiveFeatures;
        $arr['effective_quotas'] = $this->featureService->effectiveQuotas($tenant);
        $arr['is_pos_only'] = (bool) ($effectiveFeatures['is_pos_only'] ?? false);

        return $arr;
    }
}
