<?php

namespace App\Http\Controllers\Api\V1\Tenant\Operations;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\ItemCategory;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ItemCategoryController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function index(): JsonResponse
    {
        $categories = ItemCategory::query()
            ->withCount('items')
            ->orderBy('sort_order')
            ->orderBy('code')
            ->get();

        return ApiResponse::success(['categories' => $categories], 'Item categories loaded.');
    }

    public function store(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'parent_id' => ['nullable', 'uuid'],
            'code' => [
                'required',
                'string',
                'max:40',
                Rule::unique('item_categories', 'code')->where('tenant_id', $tenant->id)->whereNull('deleted_at'),
            ],
            'name_ar' => ['required', 'string', 'max:160'],
            'name_en' => ['required', 'string', 'max:160'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'show_in_pos' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        if (! empty($validated['parent_id']) && ! ItemCategory::query()->whereKey($validated['parent_id'])->exists()) {
            return ApiResponse::error('Parent category not found.', 422);
        }

        /** @var ItemCategory $category */
        $category = ItemCategory::query()->create([
            'parent_id' => $validated['parent_id'] ?? null,
            'code' => strtoupper(trim($validated['code'])),
            'name_ar' => trim($validated['name_ar']),
            'name_en' => trim($validated['name_en']),
            'sort_order' => $validated['sort_order'] ?? 0,
            'show_in_pos' => $validated['show_in_pos'] ?? true,
            'is_active' => $validated['is_active'] ?? true,
        ]);

        $this->auditLogger->record(
            event: 'operations.item_category.created',
            actor: $actor,
            auditable: $category,
            newValues: ['code' => $category->code, 'name_ar' => $category->name_ar],
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(['category' => $category], 'Item category created.', 201);
    }

    public function update(Request $request, ItemCategory $category): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $validated = $request->validate([
            'parent_id' => ['nullable', 'uuid'],
            'code' => [
                'sometimes',
                'string',
                'max:40',
                Rule::unique('item_categories', 'code')
                    ->where('tenant_id', $tenant->id)
                    ->whereNull('deleted_at')
                    ->ignore($category->id),
            ],
            'name_ar' => ['sometimes', 'string', 'max:160'],
            'name_en' => ['sometimes', 'string', 'max:160'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'show_in_pos' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        if (isset($validated['parent_id']) && $validated['parent_id'] === $category->id) {
            return ApiResponse::error('Category cannot be its own parent.', 422);
        }

        if (isset($validated['code'])) {
            $validated['code'] = strtoupper(trim($validated['code']));
        }

        $category->update($validated);

        return ApiResponse::success(['category' => $category->fresh()], 'Item category updated.');
    }

    public function destroy(ItemCategory $category): JsonResponse
    {
        $category->delete();

        return ApiResponse::success(null, 'Item category deleted.');
    }
}
