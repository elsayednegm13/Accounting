<?php

namespace App\Http\Controllers\Api\V1\SuperAdmin;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\Rules\ValidTenantSlug;
use App\Http\Controllers\Controller;
use App\Models\Plan;
use App\Models\SuperAdmin;
use App\Models\Tenant;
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
        private readonly AuditLogger $auditLogger,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $query = Tenant::query()->with('plan:id,code,name_ar,name_en,price_monthly,currency');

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

        return ApiResponse::success([
            'tenants' => $paged['items'],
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
            'trial_days' => ['nullable', 'integer', 'min:1', 'max:365'],
            'locale' => ['nullable', 'string', Rule::in(['ar', 'en'])],
            'currency' => ['nullable', 'string', 'size:3'],
            'timezone' => ['nullable', 'string', 'max:64'],
            'features' => ['nullable', 'array'],
            'branding' => ['nullable', 'array'],
            'admin_name' => ['required', 'string', 'max:150'],
            'admin_email' => ['required', 'string', 'email', 'max:190'],
            'admin_password' => ['required', 'string', Password::min(8)],
        ]);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $result = $this->provisioningService->provision($validated, $admin, $request);

        return ApiResponse::success([
            'tenant' => $result['tenant'],
            'admin_user' => [
                'id' => $result['admin_user']->id,
                'name' => $result['admin_user']->name,
                'email' => $result['admin_user']->email,
            ],
        ], 'Tenant provisioned successfully.', 201);
    }

    public function show(Tenant $tenant): JsonResponse
    {
        return ApiResponse::success(['tenant' => $tenant->load('plan')], 'Tenant fetched.');
    }

    public function update(Request $request, Tenant $tenant): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:180'],
            'slug' => ['sometimes', 'string', 'max:63', new ValidTenantSlug, Rule::unique('tenants', 'slug')->ignore($tenant->id)],
            'custom_domain' => ['nullable', 'string', 'max:190', Rule::unique('tenants', 'custom_domain')->ignore($tenant->id)],
            'status' => ['sometimes', 'string', Rule::in(Tenant::VALID_STATUSES)],
            'plan_id' => ['nullable', 'uuid', 'exists:plans,id'],
            'trial_ends_at' => ['nullable', 'date'],
            'subscription_ends_at' => ['nullable', 'date'],
            'locale' => ['sometimes', 'string', Rule::in(['ar', 'en'])],
            'currency' => ['sometimes', 'string', 'size:3'],
            'timezone' => ['sometimes', 'string', 'max:64'],
            'features' => ['sometimes', 'array'],
            'sync_plan_features' => ['sometimes', 'boolean'],
            'branding' => ['sometimes', 'array'],
            'settings' => ['sometimes', 'array'],
        ]);

        $oldValues = $tenant->only(['name', 'slug', 'status', 'plan_id', 'features', 'branding']);

        if (isset($validated['slug'])) {
            $validated['slug'] = strtolower(trim($validated['slug']));
        }
        if (array_key_exists('custom_domain', $validated) && $validated['custom_domain'] !== null) {
            $trimmed = strtolower(trim((string) $validated['custom_domain']));
            $validated['custom_domain'] = $trimmed !== '' ? $trimmed : null;
        }

        $syncPlanFeatures = (bool) ($validated['sync_plan_features'] ?? false);
        unset($validated['sync_plan_features']);

        if ($syncPlanFeatures && ! empty($validated['plan_id'])) {
            /** @var Plan|null $plan */
            $plan = Plan::query()->find($validated['plan_id']);
            if ($plan !== null) {
                $validated['features'] = array_merge($plan->features ?? [], $validated['features'] ?? []);
            }
        } elseif (isset($validated['features'])) {
            $validated['features'] = array_merge($tenant->features ?? [], $validated['features']);
        }

        $tenant->update($validated);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $this->auditLogger->record(
            event: 'platform.tenant.updated',
            actor: $admin,
            auditable: $tenant,
            oldValues: $oldValues,
            newValues: $tenant->fresh()->only(['name', 'slug', 'status', 'plan_id', 'features', 'branding']),
            request: $request,
            tenantId: null,
        );

        return ApiResponse::success(['tenant' => $tenant->fresh()->load('plan')], 'Tenant updated successfully.');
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
}
