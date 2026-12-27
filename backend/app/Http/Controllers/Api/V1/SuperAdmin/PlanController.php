<?php

namespace App\Http\Controllers\Api\V1\SuperAdmin;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\Plan;
use App\Models\SuperAdmin;
use App\Services\Platform\TenantFeatureService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PlanController extends Controller
{
    public function __construct(
        private readonly AuditLogger $auditLogger,
        private readonly TenantFeatureService $featureService,
    ) {}

    public function index(): JsonResponse
    {
        $plans = Plan::query()
            ->withCount('tenants')
            ->orderBy('sort_order')
            ->orderBy('price_monthly')
            ->get();

        return ApiResponse::success(['plans' => $plans], 'Plans fetched.');
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:64', 'regex:/^[a-z0-9][a-z0-9_-]*$/', 'unique:plans,code'],
            'preset_type' => ['nullable', 'string', Rule::in(TenantFeatureService::VALID_PRESETS)],
            'name_ar' => ['required', 'string', 'max:150'],
            'name_en' => ['required', 'string', 'max:150'],
            'description_ar' => ['nullable', 'string', 'max:1000'],
            'description_en' => ['nullable', 'string', 'max:1000'],
            'price_monthly' => ['required', 'numeric', 'min:0'],
            'price_yearly' => ['required', 'numeric', 'min:0'],
            'currency' => ['nullable', 'string', 'size:3'],
            'trial_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'is_public' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
            'sort_order' => ['nullable', 'integer'],
            'quotas' => ['nullable', 'array'],
            'features' => ['nullable', 'array'],
        ]);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $presetType = (string) ($validated['preset_type'] ?? TenantFeatureService::PRESET_FULL_SUITE);
        $baseFeatures = $presetType !== TenantFeatureService::PRESET_CUSTOM
            ? array_merge(Plan::DEFAULT_FEATURES, $this->featureService->presetFeatures($presetType))
            : Plan::DEFAULT_FEATURES;

        $mergedFeatures = isset($validated['features'])
            ? array_merge($baseFeatures, $this->featureService->normalizeFeatureOverrides($validated['features']))
            : $baseFeatures;

        $plan = Plan::query()->create([
            'code' => strtolower(trim($validated['code'])),
            'preset_type' => $presetType,
            'name_ar' => trim($validated['name_ar']),
            'name_en' => trim($validated['name_en']),
            'description_ar' => $validated['description_ar'] ?? null,
            'description_en' => $validated['description_en'] ?? null,
            'price_monthly' => bcadd((string) $validated['price_monthly'], '0', 4),
            'price_yearly' => bcadd((string) $validated['price_yearly'], '0', 4),
            'currency' => strtoupper((string) ($validated['currency'] ?? 'SAR')),
            'trial_days' => (int) ($validated['trial_days'] ?? 14),
            'is_public' => (bool) ($validated['is_public'] ?? true),
            'is_active' => (bool) ($validated['is_active'] ?? true),
            'sort_order' => (int) ($validated['sort_order'] ?? 0),
            'quotas' => array_merge(Plan::DEFAULT_QUOTAS, $validated['quotas'] ?? []),
            'features' => $mergedFeatures,
        ]);

        $this->auditLogger->record(
            event: 'platform.plan.created',
            actor: $admin,
            auditable: $plan,
            newValues: $plan->toArray(),
            request: $request,
            tenantId: null,
        );

        return ApiResponse::success(['plan' => $plan], 'Plan created successfully.', 201);
    }

    public function show(Plan $plan): JsonResponse
    {
        return ApiResponse::success(['plan' => $plan->loadCount('tenants')], 'Plan fetched.');
    }

    public function update(Request $request, Plan $plan): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['sometimes', 'string', 'max:64', 'regex:/^[a-z0-9][a-z0-9_-]*$/', Rule::unique('plans', 'code')->ignore($plan->id)],
            'preset_type' => ['sometimes', 'string', Rule::in(TenantFeatureService::VALID_PRESETS)],
            'name_ar' => ['sometimes', 'string', 'max:150'],
            'name_en' => ['sometimes', 'string', 'max:150'],
            'description_ar' => ['nullable', 'string', 'max:1000'],
            'description_en' => ['nullable', 'string', 'max:1000'],
            'price_monthly' => ['sometimes', 'numeric', 'min:0'],
            'price_yearly' => ['sometimes', 'numeric', 'min:0'],
            'currency' => ['sometimes', 'string', 'size:3'],
            'trial_days' => ['sometimes', 'integer', 'min:0', 'max:365'],
            'is_public' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer'],
            'quotas' => ['sometimes', 'array'],
            'features' => ['sometimes', 'array'],
        ]);

        $oldValues = $plan->toArray();

        if (isset($validated['price_monthly'])) {
            $validated['price_monthly'] = bcadd((string) $validated['price_monthly'], '0', 4);
        }
        if (isset($validated['price_yearly'])) {
            $validated['price_yearly'] = bcadd((string) $validated['price_yearly'], '0', 4);
        }
        if (isset($validated['currency'])) {
            $validated['currency'] = strtoupper($validated['currency']);
        }
        if (isset($validated['quotas'])) {
            $validated['quotas'] = array_merge($plan->quotas ?? Plan::DEFAULT_QUOTAS, $validated['quotas']);
        }
        if (isset($validated['features'])) {
            $validated['features'] = array_merge(
                $plan->features ?? Plan::DEFAULT_FEATURES,
                $this->featureService->normalizeFeatureOverrides($validated['features'])
            );
        }

        $plan->update($validated);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $this->auditLogger->record(
            event: 'platform.plan.updated',
            actor: $admin,
            auditable: $plan,
            oldValues: $oldValues,
            newValues: $plan->fresh()->toArray(),
            request: $request,
            tenantId: null,
        );

        return ApiResponse::success(['plan' => $plan->fresh()], 'Plan updated successfully.');
    }

    public function destroy(Request $request, Plan $plan): JsonResponse
    {
        if ($plan->tenants()->exists()) {
            return ApiResponse::error('Cannot delete a plan assigned to active tenants. Deactivate it instead.', 422);
        }

        $oldValues = $plan->toArray();
        $plan->delete();

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $this->auditLogger->record(
            event: 'platform.plan.deleted',
            actor: $admin,
            auditable: $plan,
            oldValues: $oldValues,
            request: $request,
            tenantId: null,
        );

        return ApiResponse::success(null, 'Plan deleted successfully.');
    }
}
