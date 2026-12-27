<?php

namespace App\Http\Controllers\Api\V1\Tenant;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\ChatterEntry;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Tenancy\BranchScopeService;
use App\Services\TenantHub\TenantQuotaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class BranchController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly TenantQuotaService $quotaService,
        private readonly BranchScopeService $branchScope,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $query = Branch::query()
            ->orderByDesc('is_main')
            ->orderBy('code');

        $this->branchScope->scopeQuery($query, $actor, 'id');

        return ApiResponse::success(['branches' => $query->get()], 'Branches fetched.');
    }

    public function store(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');

        $this->quotaService->assertCanCreateBranch($tenant);

        $validated = $request->validate([
            'code' => [
                'required',
                'string',
                'max:32',
                Rule::unique('branches', 'code')->where('tenant_id', $tenant->id),
            ],
            'name_ar' => ['required', 'string', 'max:150'],
            'name_en' => ['required', 'string', 'max:150'],
            'phone' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:190'],
            'address_ar' => ['nullable', 'string', 'max:500'],
            'address_en' => ['nullable', 'string', 'max:500'],
            'city' => ['nullable', 'string', 'max:120'],
            'is_main' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $branch = DB::connection('pgsql')->transaction(function () use ($validated, $user): Branch {
            $isMain = (bool) ($validated['is_main'] ?? false);
            if ($isMain) {
                Branch::query()->where('is_main', true)->update(['is_main' => false]);
            }

            /** @var Branch $created */
            $created = Branch::query()->create([
                'code' => strtoupper(trim($validated['code'])),
                'name_ar' => trim($validated['name_ar']),
                'name_en' => trim($validated['name_en']),
                'phone' => $validated['phone'] ?? null,
                'email' => $validated['email'] ?? null,
                'address_ar' => $validated['address_ar'] ?? null,
                'address_en' => $validated['address_en'] ?? null,
                'city' => $validated['city'] ?? null,
                'is_main' => $isMain,
                'is_active' => (bool) ($validated['is_active'] ?? true),
            ]);

            ChatterEntry::query()->create([
                'entity_type' => 'branch',
                'entity_id' => $created->id,
                'author_id' => $user->id,
                'entry_type' => 'system_log',
                'body' => "تم إنشاء الفرع {$created->name_ar} ({$created->code}) | Branch created.",
            ]);

            return $created;
        });

        $this->auditLogger->record(
            event: 'tenant.branch.created',
            actor: $user,
            auditable: $branch,
            newValues: $branch->toArray(),
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(['branch' => $branch], 'Branch created successfully.', 201);
    }

    public function show(Request $request, Branch $branch): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $branch->id);

        return ApiResponse::success(['branch' => $branch], 'Branch fetched.');
    }

    public function update(Request $request, Branch $branch): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');
        $this->branchScope->assertBranchAccess($user, $branch->id);

        $validated = $request->validate([
            'code' => [
                'sometimes',
                'string',
                'max:32',
                Rule::unique('branches', 'code')->where('tenant_id', $tenant->id)->ignore($branch->id),
            ],
            'name_ar' => ['sometimes', 'string', 'max:150'],
            'name_en' => ['sometimes', 'string', 'max:150'],
            'phone' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:190'],
            'address_ar' => ['nullable', 'string', 'max:500'],
            'address_en' => ['nullable', 'string', 'max:500'],
            'city' => ['nullable', 'string', 'max:120'],
            'is_main' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        if (isset($validated['code'])) {
            $validated['code'] = strtoupper(trim($validated['code']));
        }

        $oldValues = $branch->toArray();

        DB::connection('pgsql')->transaction(function () use ($branch, $validated): void {
            if (! empty($validated['is_main'])) {
                Branch::query()->whereKeyNot($branch->id)->where('is_main', true)->update(['is_main' => false]);
            }
            $branch->update($validated);
        });

        $this->auditLogger->record(
            event: 'tenant.branch.updated',
            actor: $user,
            auditable: $branch,
            oldValues: $oldValues,
            newValues: $branch->fresh()->toArray(),
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(['branch' => $branch->fresh()], 'Branch updated successfully.');
    }

    public function destroy(Request $request, Branch $branch): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');
        $this->branchScope->assertBranchAccess($user, $branch->id);

        if ($branch->is_main) {
            return ApiResponse::error(
                'لا يمكن حذف الفرع الرئيسي | Cannot delete the main branch. Assign another branch as main first.',
                422
            );
        }

        $oldValues = $branch->toArray();
        $branch->delete();

        $this->auditLogger->record(
            event: 'tenant.branch.deleted',
            actor: $user,
            auditable: $branch,
            oldValues: $oldValues,
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(null, 'Branch deleted successfully.');
    }
}
