<?php

namespace App\Http\Controllers\Api\V1\Tenant\Accounting;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\CostCenter;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Tenancy\BranchScopeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class CostCenterController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly BranchScopeService $branchScope,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $query = CostCenter::query()
            ->with([
                'parent:id,code,name_ar,name_en',
                'branch:id,code,name_ar,name_en',
            ])
            ->orderBy('code');

        if ($request->filled('is_active')) {
            $query->where('is_active', filter_var($request->query('is_active'), FILTER_VALIDATE_BOOLEAN));
        }

        $requestedBranchId = $request->filled('branch_id') ? trim((string) $request->query('branch_id')) : null;
        if ($requestedBranchId !== null && $requestedBranchId !== '' && $requestedBranchId !== 'all') {
            $this->branchScope->assertBranchAccess($actor, $requestedBranchId);
            $query->where('branch_id', $requestedBranchId);
        } elseif (! $this->branchScope->isUnrestricted($actor)) {
            $allowed = $this->branchScope->allowedBranchIds($actor) ?? [];
            $query->where(static function ($q) use ($allowed): void {
                $q->whereNull('branch_id');
                if ($allowed !== []) {
                    $q->orWhereIn('branch_id', $allowed);
                }
            });
        }

        return ApiResponse::success(['cost_centers' => $query->get()], 'Cost centers loaded.');
    }

    public function store(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'code' => [
                'required',
                'string',
                'max:32',
                Rule::unique('cost_centers', 'code')->where('tenant_id', $tenant->id)->whereNull('deleted_at'),
            ],
            'name_ar' => ['required', 'string', 'max:180'],
            'name_en' => ['nullable', 'string', 'max:180'],
            'parent_id' => ['nullable', 'uuid'],
            'branch_id' => ['nullable', 'uuid'],
            'description' => ['nullable', 'string', 'max:1000'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $validated['branch_id'] = $this->branchScope->resolveBranchIdForWrite($actor, $validated['branch_id'] ?? null);

        if (! empty($validated['parent_id']) && ! CostCenter::query()->whereKey($validated['parent_id'])->exists()) {
            return ApiResponse::error('Parent cost center not found.', 422);
        }
        if (! empty($validated['branch_id']) && ! Branch::query()->whereKey($validated['branch_id'])->exists()) {
            return ApiResponse::error('Branch not found.', 422);
        }

        /** @var CostCenter $cc */
        $cc = CostCenter::query()->create([
            'code' => strtoupper(trim($validated['code'])),
            'name_ar' => trim($validated['name_ar']),
            'name_en' => trim((string) ($validated['name_en'] ?? $validated['name_ar'])),
            'parent_id' => $validated['parent_id'] ?? null,
            'branch_id' => $validated['branch_id'] ?? null,
            'description' => $validated['description'] ?? null,
            'is_active' => (bool) ($validated['is_active'] ?? true),
        ]);

        $this->auditLogger->record(
            event: 'accounting.cost_center.created',
            actor: $actor,
            auditable: $cc,
            newValues: ['code' => $cc->code, 'name_ar' => $cc->name_ar],
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(
            ['cost_center' => $cc->load(['parent:id,code,name_ar,name_en', 'branch:id,code,name_ar,name_en'])],
            'Cost center created.',
            201
        );
    }

    public function update(Request $request, CostCenter $costCenter): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');
        if ($costCenter->branch_id !== null) {
            $this->branchScope->assertBranchAccess($actor, $costCenter->branch_id);
        } elseif (! $this->branchScope->isUnrestricted($actor)) {
            $this->branchScope->assertBranchAccess($actor, null);
        }

        $validated = $request->validate([
            'code' => [
                'sometimes',
                'string',
                'max:32',
                Rule::unique('cost_centers', 'code')
                    ->where('tenant_id', $tenant->id)
                    ->whereNull('deleted_at')
                    ->ignore($costCenter->id),
            ],
            'name_ar' => ['sometimes', 'string', 'max:180'],
            'name_en' => ['sometimes', 'string', 'max:180'],
            'parent_id' => ['nullable', 'uuid'],
            'branch_id' => ['nullable', 'uuid'],
            'description' => ['nullable', 'string', 'max:1000'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        if (! empty($validated['parent_id'])) {
            if ($validated['parent_id'] === $costCenter->id) {
                return ApiResponse::error('Cost center cannot be its own parent.', 422);
            }
            if (! CostCenter::query()->whereKey($validated['parent_id'])->exists()) {
                return ApiResponse::error('Parent cost center not found.', 422);
            }
        }
        if (array_key_exists('branch_id', $validated)) {
            $validated['branch_id'] = $this->branchScope->resolveBranchIdForWrite($actor, $validated['branch_id']);
        }
        if (! empty($validated['branch_id']) && ! Branch::query()->whereKey($validated['branch_id'])->exists()) {
            return ApiResponse::error('Branch not found.', 422);
        }

        if (isset($validated['code'])) {
            $validated['code'] = strtoupper(trim((string) $validated['code']));
        }

        $costCenter->update($validated);

        $this->auditLogger->record(
            event: 'accounting.cost_center.updated',
            actor: $actor,
            auditable: $costCenter,
            newValues: $validated,
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(
            ['cost_center' => $costCenter->fresh(['parent:id,code,name_ar,name_en', 'branch:id,code,name_ar,name_en'])],
            'Cost center updated.'
        );
    }

    public function destroy(Request $request, CostCenter $costCenter): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $costCenter->branch_id);

        $costCenter->delete();

        $this->auditLogger->record(
            event: 'accounting.cost_center.deleted',
            actor: $actor,
            auditable: $costCenter,
            newValues: ['code' => $costCenter->code],
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(null, 'Cost center deleted.');
    }
}
