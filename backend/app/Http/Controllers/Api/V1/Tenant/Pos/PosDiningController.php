<?php

namespace App\Http\Controllers\Api\V1\Tenant\Pos;

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Events\PosTableStatusUpdated;
use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\PosDiningArea;
use App\Models\PosTable;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Tenancy\BranchScopeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PosDiningController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly BranchScopeService $branchScope,
    ) {}

    public function indexAreas(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $query = PosDiningArea::query()->with(['branch:id,code,name_ar,name_en', 'tables'])->orderBy('sort_order');
        $this->branchScope->scopeQuery($query, $actor, 'branch_id', $request->query('branch_id'));

        return ApiResponse::success(['dining_areas' => $query->get()], 'Dining areas loaded.');
    }

    public function storeArea(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'branch_id' => ['required', 'uuid'],
            'name_ar' => ['required', 'string', 'max:160'],
            'name_en' => ['nullable', 'string', 'max:160'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        if (! Branch::query()->whereKey($validated['branch_id'])->exists()) {
            return ApiResponse::error('Branch not found.', 422);
        }
        $this->branchScope->assertBranchAccess($actor, (string) $validated['branch_id']);

        $area = PosDiningArea::query()->create([
            'branch_id' => $validated['branch_id'],
            'name_ar' => trim($validated['name_ar']),
            'name_en' => trim((string) ($validated['name_en'] ?? $validated['name_ar'])),
            'sort_order' => (int) ($validated['sort_order'] ?? 0),
            'is_active' => (bool) ($validated['is_active'] ?? true),
        ]);

        return ApiResponse::success(['dining_area' => $area], 'Dining area created.', 201);
    }

    public function updateArea(Request $request, PosDiningArea $diningArea): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $diningArea->branch_id);

        $validated = $request->validate([
            'name_ar' => ['sometimes', 'string', 'max:160'],
            'name_en' => ['sometimes', 'string', 'max:160'],
            'sort_order' => ['sometimes', 'integer', 'min:0'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $diningArea->update($validated);

        return ApiResponse::success(['dining_area' => $diningArea->fresh('tables')], 'Dining area updated.');
    }

    public function destroyArea(Request $request, PosDiningArea $diningArea): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $diningArea->branch_id);

        $diningArea->delete();

        return ApiResponse::success(null, 'Dining area deleted.');
    }

    public function indexTables(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $query = PosTable::query()
            ->with(['diningArea:id,name_ar,name_en', 'currentOrder:id,order_number,total,status'])
            ->orderBy('code');

        $this->branchScope->scopeQuery($query, $actor, 'branch_id', $request->query('branch_id'));
        if ($request->filled('dining_area_id')) {
            $query->where('dining_area_id', (string) $request->query('dining_area_id'));
        }

        return ApiResponse::success(['tables' => $query->get()], 'Dining tables loaded.');
    }

    public function storeTable(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'dining_area_id' => ['required', 'uuid'],
            'code' => ['required', 'string', 'max:32'],
            'name_ar' => ['required', 'string', 'max:160'],
            'name_en' => ['nullable', 'string', 'max:160'],
            'capacity' => ['nullable', 'integer', 'min:1', 'max:50'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        /** @var PosDiningArea $area */
        $area = PosDiningArea::query()->findOrFail($validated['dining_area_id']);
        $this->branchScope->assertBranchAccess($actor, $area->branch_id);

        $code = strtoupper(trim($validated['code']));
        if (PosTable::query()->where('tenant_id', $tenant->id)->where('branch_id', $area->branch_id)->where('code', $code)->exists()) {
            return ApiResponse::error('Table code already exists in this branch.', 422);
        }

        $table = PosTable::query()->create([
            'branch_id' => $area->branch_id,
            'dining_area_id' => $area->id,
            'code' => $code,
            'name_ar' => trim($validated['name_ar']),
            'name_en' => trim((string) ($validated['name_en'] ?? $validated['name_ar'])),
            'capacity' => (int) ($validated['capacity'] ?? 4),
            'status' => 'available',
            'is_active' => (bool) ($validated['is_active'] ?? true),
        ]);

        return ApiResponse::success(['table' => $table->load('diningArea')], 'Dining table created.', 201);
    }

    public function updateTable(Request $request, PosTable $table): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $table->branch_id);

        $validated = $request->validate([
            'name_ar' => ['sometimes', 'string', 'max:160'],
            'name_en' => ['sometimes', 'string', 'max:160'],
            'capacity' => ['sometimes', 'integer', 'min:1', 'max:50'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $table->update($validated);

        return ApiResponse::success(['table' => $table->fresh('diningArea')], 'Dining table updated.');
    }

    public function destroyTable(Request $request, PosTable $table): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $table->branch_id);

        $table->delete();

        return ApiResponse::success(null, 'Dining table deleted.');
    }

    public function updateTableStatus(Request $request, PosTable $table): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $table->branch_id);

        $validated = $request->validate([
            'status' => ['required', 'string', Rule::in(PosTable::STATUSES)],
        ]);

        $update = ['status' => $validated['status']];
        if ($validated['status'] === 'available') {
            $update['current_order_id'] = null;
        }

        $table->update($update);
        $fresh = $table->fresh('diningArea');

        event(PosTableStatusUpdated::fromModel($fresh));

        return ApiResponse::success(['table' => $fresh], 'Table status updated.');
    }
}
