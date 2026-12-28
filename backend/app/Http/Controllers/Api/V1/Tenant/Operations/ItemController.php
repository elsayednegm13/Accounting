<?php

namespace App\Http\Controllers\Api\V1\Tenant\Operations;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Models\Item;
use App\Models\ItemCategory;
use App\Models\ItemModifierGroup;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Operations\InventoryService;
use App\Services\Tenancy\BranchScopeService;
use App\Support\ApiPaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class ItemController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly InventoryService $inventoryService,
        private readonly BranchScopeService $branchScope,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $allowedBranchIds = $this->branchScope->allowedBranchIds($actor);

        $query = Item::query()
            ->with([
                'category:id,code,name_ar,name_en',
                'taxRate:id,code,name_ar,name_en,rate,category',
                'modifierGroups.modifiers',
                'variants:id,parent_item_id,sku,barcode,name_ar,name_en,variant_attributes,sale_price,cost_price,current_stock',
                'bundleComponents.componentItem:id,sku,barcode,name_ar,name_en,current_stock,cost_price',
                'branchStocks' => static function ($q) use ($allowedBranchIds): void {
                    $q->with('branch:id,code,name_ar,name_en');
                    if ($allowedBranchIds !== null) {
                        if ($allowedBranchIds === []) {
                            $q->whereRaw('1 = 0');
                        } else {
                            $q->whereIn('branch_id', $allowedBranchIds);
                        }
                    }
                },
            ])
            ->orderBy('sku');

        if ($request->filled('type')) {
            $query->where('type', (string) $request->query('type'));
        }

        if ($request->filled('item_structure')) {
            $query->where('item_structure', (string) $request->query('item_structure'));
        }

        if ($request->filled('category_id')) {
            $query->where('category_id', (string) $request->query('category_id'));
        }

        if ($request->filled('show_in_pos')) {
            $query->where('show_in_pos', filter_var($request->query('show_in_pos'), FILTER_VALIDATE_BOOLEAN));
        }

        if ($request->filled('search')) {
            $s = trim((string) $request->query('search'));
            $query->where(static function ($q) use ($s): void {
                $q->where('sku', 'ilike', "%{$s}%")
                    ->orWhere('barcode', 'ilike', "%{$s}%")
                    ->orWhere('name_ar', 'ilike', "%{$s}%")
                    ->orWhere('name_en', 'ilike', "%{$s}%");
            });
        }

        $paged = ApiPaginator::paginate($query, $request);

        return ApiResponse::success([
            'items' => $paged['items'],
            'meta' => $paged['meta'],
        ], 'Items loaded.');
    }

    public function store(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'category_id' => ['nullable', 'uuid'],
            'type' => ['required', 'string', Rule::in([Item::TYPE_SERVICE, Item::TYPE_PRODUCT])],
            'item_structure' => ['nullable', 'string', Rule::in(Item::VALID_STRUCTURES)],
            'sku' => [
                'required',
                'string',
                'max:64',
                Rule::unique('items', 'sku')->where('tenant_id', $tenant->id)->whereNull('deleted_at'),
            ],
            'barcode' => [
                'nullable',
                'string',
                'max:64',
                Rule::unique('items', 'barcode')->where('tenant_id', $tenant->id),
            ],
            'name_ar' => ['required', 'string', 'max:180'],
            'name_en' => ['nullable', 'string', 'max:180'],
            'description_ar' => ['nullable', 'string', 'max:1000'],
            'description_en' => ['nullable', 'string', 'max:1000'],
            'unit' => ['nullable', 'string', 'max:32'],
            'sale_price' => ['required', 'numeric', 'min:0'],
            'cost_price' => ['nullable', 'numeric', 'min:0'],
            'tax_rate_id' => ['nullable', 'uuid'],
            'tax_inclusive' => ['nullable', 'boolean'],
            'revenue_account_id' => ['nullable', 'uuid'],
            'cogs_account_id' => ['nullable', 'uuid'],
            'inventory_account_id' => ['nullable', 'uuid'],
            'track_inventory' => ['nullable', 'boolean'],
            'track_batch_expiry' => ['nullable', 'boolean'],
            'expiry_alert_days' => ['nullable', 'integer', 'min:1', 'max:365'],
            'allow_negative_stock_override' => ['nullable', 'boolean'],
            'reorder_level' => ['nullable', 'numeric', 'min:0'],
            'opening_stock' => ['nullable', 'numeric', 'min:0'],
            'opening_branch_id' => ['nullable', 'uuid'],
            'opening_batch_number' => ['nullable', 'string', 'max:80'],
            'opening_expiry_date' => ['nullable', 'date'],
            'show_in_pos' => ['nullable', 'boolean'],
            'kitchen_station' => ['nullable', 'string', 'max:32'],
            'is_active' => ['nullable', 'boolean'],
            'modifier_group_ids' => ['nullable', 'array'],
            'modifier_group_ids.*' => ['uuid'],
        ]);

        if ($err = $this->validateItemRelations($validated)) {
            return $err;
        }

        if (! empty($validated['opening_stock']) && bccomp((string) $validated['opening_stock'], '0', 4) > 0) {
            $validated['opening_branch_id'] = $this->branchScope->resolveBranchIdForWrite(
                $actor,
                $validated['opening_branch_id'] ?? null
            );
        }

        $trackInventory = ($validated['type'] === Item::TYPE_PRODUCT) && (bool) ($validated['track_inventory'] ?? false);

        $item = DB::connection('pgsql')->transaction(function () use ($validated, $tenant, $actor, $trackInventory, $request): Item {
            /** @var Item $created */
            $structure = (string) ($validated['item_structure'] ?? Item::STRUCTURE_SIMPLE);
            $trackBatch = $trackInventory && (bool) ($validated['track_batch_expiry'] ?? false);

            $created = Item::query()->create([
                'category_id' => $validated['category_id'] ?? null,
                'type' => $validated['type'],
                'item_structure' => $validated['type'] === Item::TYPE_PRODUCT ? $structure : Item::STRUCTURE_SIMPLE,
                'is_sellable' => $structure !== Item::STRUCTURE_VARIABLE_PARENT,
                'sku' => strtoupper(trim($validated['sku'])),
                'barcode' => isset($validated['barcode']) && trim($validated['barcode']) !== '' ? trim($validated['barcode']) : null,
                'name_ar' => trim($validated['name_ar']),
                'name_en' => trim((string) ($validated['name_en'] ?? $validated['name_ar'])),
                'description_ar' => $validated['description_ar'] ?? null,
                'description_en' => $validated['description_en'] ?? null,
                'unit' => $validated['unit'] ?? 'unit',
                'sale_price' => (string) $validated['sale_price'],
                'cost_price' => (string) ($validated['cost_price'] ?? '0'),
                'tax_rate_id' => $validated['tax_rate_id'] ?? TaxRate::query()->where('is_default', true)->value('id'),
                'tax_inclusive' => (bool) ($validated['tax_inclusive'] ?? false),
                'revenue_account_id' => $validated['revenue_account_id'] ?? null,
                'cogs_account_id' => $validated['cogs_account_id'] ?? null,
                'inventory_account_id' => $validated['inventory_account_id'] ?? null,
                'track_inventory' => $trackInventory,
                'track_batch_expiry' => $trackBatch,
                'expiry_alert_days' => (int) ($validated['expiry_alert_days'] ?? 60),
                'allow_negative_stock_override' => $validated['allow_negative_stock_override'] ?? null,
                'current_stock' => '0.0000',
                'reorder_level' => (string) ($validated['reorder_level'] ?? '0'),
                'show_in_pos' => (bool) ($validated['show_in_pos'] ?? true),
                'kitchen_station' => $validated['kitchen_station'] ?? null,
                'is_active' => (bool) ($validated['is_active'] ?? true),
            ]);

            if (is_array($validated['modifier_group_ids'] ?? null)) {
                $this->syncModifierGroups($tenant, $created, $validated['modifier_group_ids']);
            }

            if ($trackInventory && $tenant->hasFeature('inventory') && ! empty($validated['opening_stock']) && bccomp((string) $validated['opening_stock'], '0', 4) > 0) {
                $this->inventoryService->recordMovement(
                    item: $created,
                    movementType: 'manual_in',
                    quantityDelta: (string) $validated['opening_stock'],
                    unitCost: (string) ($validated['cost_price'] ?? '0'),
                    branchId: $validated['opening_branch_id'] ?? null,
                    notes: 'رصيد افتتاحي للمخزون | Opening stock',
                    actor: $actor,
                    request: $request,
                    batchData: $trackBatch ? [
                        'batch_number' => $validated['opening_batch_number'] ?? ('INIT-'.now()->format('Ymd')),
                        'expiry_date' => $validated['opening_expiry_date'] ?? now()->addYear()->toDateString(),
                    ] : null,
                );
            }

            return $created;
        });

        $this->auditLogger->record(
            event: 'operations.item.created',
            actor: $actor,
            auditable: $item,
            newValues: ['sku' => $item->sku, 'type' => $item->type, 'sale_price' => (string) $item->sale_price],
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(
            ['item' => $item->fresh(['category:id,code,name_ar,name_en', 'taxRate:id,code,name_ar,name_en,rate', 'modifierGroups.modifiers'])],
            'Item created.',
            201
        );
    }

    public function show(Request $request, Item $item): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $allowedBranchIds = $this->branchScope->allowedBranchIds($actor);

        $scopeBranch = static function ($q) use ($allowedBranchIds): void {
            if ($allowedBranchIds !== null) {
                if ($allowedBranchIds === []) {
                    $q->whereRaw('1 = 0');
                } else {
                    $q->whereIn('branch_id', $allowedBranchIds);
                }
            }
        };

        $item->load([
            'category:id,code,name_ar,name_en',
            'taxRate:id,code,name_ar,name_en,rate,category',
            'modifierGroups.modifiers',
            'parentItem:id,sku,name_ar,name_en',
            'variants:id,parent_item_id,sku,barcode,name_ar,name_en,variant_attributes,sale_price,cost_price,current_stock',
            'bundleComponents.componentItem:id,sku,barcode,name_ar,name_en,current_stock,cost_price,sale_price',
            'branchStocks' => static function ($q) use ($scopeBranch): void {
                $q->with('branch:id,code,name_ar,name_en');
                $scopeBranch($q);
            },
            'batches' => static function ($q) use ($scopeBranch): void {
                $q->with('branch:id,code,name_ar,name_en')->orderBy('expiry_date');
                $scopeBranch($q);
            },
            'inventoryMovements' => static function ($q) use ($scopeBranch): void {
                $q->with(['branch:id,code,name_ar,name_en', 'batch:id,batch_number,expiry_date'])->limit(40);
                $scopeBranch($q);
            },
        ]);

        $scopedBranchId = ($allowedBranchIds !== null && count($allowedBranchIds) === 1) ? $allowedBranchIds[0] : null;

        return ApiResponse::success([
            'item' => $item,
            'available_quantity' => $this->inventoryService->getAvailableQuantity($item, $scopedBranchId),
        ], 'Item loaded.');
    }

    public function update(Request $request, Item $item): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $validated = $request->validate([
            'category_id' => ['nullable', 'uuid'],
            'type' => ['sometimes', 'string', Rule::in([Item::TYPE_SERVICE, Item::TYPE_PRODUCT])],
            'sku' => [
                'sometimes',
                'string',
                'max:64',
                Rule::unique('items', 'sku')->where('tenant_id', $tenant->id)->whereNull('deleted_at')->ignore($item->id),
            ],
            'barcode' => [
                'nullable',
                'string',
                'max:64',
                Rule::unique('items', 'barcode')->where('tenant_id', $tenant->id)->ignore($item->id),
            ],
            'name_ar' => ['sometimes', 'string', 'max:180'],
            'name_en' => ['sometimes', 'string', 'max:180'],
            'description_ar' => ['nullable', 'string', 'max:1000'],
            'description_en' => ['nullable', 'string', 'max:1000'],
            'unit' => ['nullable', 'string', 'max:32'],
            'sale_price' => ['sometimes', 'numeric', 'min:0'],
            'cost_price' => ['sometimes', 'numeric', 'min:0'],
            'tax_rate_id' => ['nullable', 'uuid'],
            'tax_inclusive' => ['nullable', 'boolean'],
            'revenue_account_id' => ['nullable', 'uuid'],
            'cogs_account_id' => ['nullable', 'uuid'],
            'inventory_account_id' => ['nullable', 'uuid'],
            'track_inventory' => ['nullable', 'boolean'],
            'track_batch_expiry' => ['nullable', 'boolean'],
            'expiry_alert_days' => ['nullable', 'integer', 'min:1', 'max:365'],
            'allow_negative_stock_override' => ['nullable', 'boolean'],
            'reorder_level' => ['nullable', 'numeric', 'min:0'],
            'show_in_pos' => ['nullable', 'boolean'],
            'kitchen_station' => ['nullable', 'string', 'max:32'],
            'is_active' => ['nullable', 'boolean'],
            'modifier_group_ids' => ['nullable', 'array'],
            'modifier_group_ids.*' => ['uuid'],
        ]);

        if ($err = $this->validateItemRelations($validated)) {
            return $err;
        }

        DB::connection('pgsql')->transaction(function () use ($validated, $tenant, $item): void {
            $update = collect($validated)->except(['modifier_group_ids'])->all();
            if (isset($update['sku'])) {
                $update['sku'] = strtoupper(trim((string) $update['sku']));
            }
            if (array_key_exists('barcode', $update) && trim((string) $update['barcode']) === '') {
                $update['barcode'] = null;
            }
            $effectiveType = $update['type'] ?? $item->type;
            if ($effectiveType === Item::TYPE_SERVICE) {
                $update['track_inventory'] = false;
            }

            $item->update($update);

            if (array_key_exists('modifier_group_ids', $validated)) {
                $this->syncModifierGroups($tenant, $item, $validated['modifier_group_ids'] ?? []);
            }
        });

        return ApiResponse::success(
            ['item' => $item->fresh(['category:id,code,name_ar,name_en', 'taxRate:id,code,name_ar,name_en,rate', 'modifierGroups.modifiers'])],
            'Item updated.'
        );
    }

    public function destroy(Item $item): JsonResponse
    {
        $item->delete();

        return ApiResponse::success(null, 'Item deleted.');
    }

    public function adjustStock(Request $request, Item $item): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        if ($item->type !== Item::TYPE_PRODUCT || ! $item->track_inventory) {
            return ApiResponse::error(
                'تتبع المخزون غير مفعّل لهذا الصنف | Inventory tracking is not enabled for this item.',
                422
            );
        }

        $validated = $request->validate([
            'movement_type' => ['required', 'string', Rule::in(['manual_in', 'manual_out'])],
            'quantity' => ['required', 'numeric', 'gt:0'],
            'unit_cost' => ['nullable', 'numeric', 'min:0'],
            'branch_id' => ['nullable', 'uuid'],
            'batch_id' => ['nullable', 'uuid'],
            'batch_number' => ['nullable', 'string', 'max:80'],
            'expiry_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $validated['branch_id'] = $this->branchScope->resolveBranchIdForWrite($actor, $validated['branch_id'] ?? null);

        $delta = $validated['movement_type'] === 'manual_out'
            ? '-'.(string) $validated['quantity']
            : (string) $validated['quantity'];

        $batchData = (! empty($validated['batch_id']) || ! empty($validated['batch_number']))
            ? [
                'batch_id' => $validated['batch_id'] ?? null,
                'batch_number' => $validated['batch_number'] ?? null,
                'expiry_date' => $validated['expiry_date'] ?? null,
            ]
            : null;

        $movement = $this->inventoryService->recordMovement(
            item: $item,
            movementType: $validated['movement_type'],
            quantityDelta: $delta,
            unitCost: isset($validated['unit_cost']) ? (string) $validated['unit_cost'] : null,
            branchId: $validated['branch_id'] ?? null,
            notes: $validated['notes'] ?? null,
            actor: $actor,
            request: $request,
            batchData: $batchData,
        );

        return ApiResponse::success([
            'item' => $item->fresh(),
            'movement' => $movement,
        ], 'Stock adjusted.', 201);
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    private function validateItemRelations(array $validated): ?JsonResponse
    {
        if (! empty($validated['category_id']) && ! ItemCategory::query()->whereKey($validated['category_id'])->exists()) {
            return ApiResponse::error('Category not found.', 422);
        }
        if (! empty($validated['tax_rate_id']) && ! TaxRate::query()->whereKey($validated['tax_rate_id'])->exists()) {
            return ApiResponse::error('Tax rate not found.', 422);
        }
        foreach (['revenue_account_id', 'cogs_account_id', 'inventory_account_id'] as $field) {
            if (! empty($validated[$field]) && ! Account::query()->whereKey($validated[$field])->where('is_group', false)->exists()) {
                return ApiResponse::error("Invalid non-group account for {$field}.", 422);
            }
        }

        return null;
    }

    /**
     * Sync pivot rows with explicit UUID PK & tenant_id for PostgreSQL RLS compatibility.
     *
     * @param  list<string>  $groupIds
     */
    private function syncModifierGroups(Tenant $tenant, Item $item, array $groupIds): void
    {
        $uniqueIds = array_values(array_unique($groupIds));
        if ($uniqueIds !== []) {
            $validIds = ItemModifierGroup::query()->whereIn('id', $uniqueIds)->pluck('id')->all();
            $uniqueIds = array_values(array_intersect($uniqueIds, $validIds));
        }

        DB::connection('pgsql')->table('item_modifier_group_item')
            ->where('item_id', $item->id)
            ->delete();

        $now = now();
        $rows = [];
        foreach ($uniqueIds as $idx => $gid) {
            $rows[] = [
                'id' => Str::uuid()->toString(),
                'tenant_id' => $tenant->id,
                'item_id' => $item->id,
                'modifier_group_id' => $gid,
                'sort_order' => $idx,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        if ($rows !== []) {
            DB::connection('pgsql')->table('item_modifier_group_item')->insert($rows);
        }
    }
}
