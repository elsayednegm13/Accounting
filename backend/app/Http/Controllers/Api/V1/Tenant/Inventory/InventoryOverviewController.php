<?php

namespace App\Http\Controllers\Api\V1\Tenant\Inventory;

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\BranchItemStock;
use App\Models\Item;
use App\Models\ItemBatch;
use App\Models\StockTransfer;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Inventory\ProductVariantAndBundleService;
use App\Services\Operations\InventoryService;
use App\Services\Tenancy\BranchScopeService;
use App\Support\ApiPaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class InventoryOverviewController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly InventoryService $inventoryService,
        private readonly ProductVariantAndBundleService $variantBundleService,
        private readonly BranchScopeService $branchScope,
    ) {}

    public function overview(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');
        $requestedBranchId = $request->filled('branch_id') ? (string) $request->query('branch_id') : null;
        $scope = $this->branchScope->resolveReportBranchFilter($actor, $requestedBranchId);
        $days = max(1, min(365, (int) $request->query('days', (int) data_get($tenant->settings, 'default_expiry_alert_days', 60))));

        $alerts = $this->inventoryService->getExpiryAndLowStockAlerts($scope['branch_id'], $days, $scope['allowed_branch_ids']);
        $transfersQuery = StockTransfer::query()
            ->where('status', StockTransfer::STATUS_IN_TRANSIT);
        $this->branchScope->scopeTransferQuery($transfersQuery, $actor, $requestedBranchId);
        $inTransitCount = $transfersQuery->count();

        $alerts['summary']['in_transit_transfers_count'] = $inTransitCount;
        $alerts['summary']['currency'] = $tenant->currency ?: 'SAR';

        return ApiResponse::success($alerts, 'Inventory overview loaded.');
    }

    public function branchStocks(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $query = BranchItemStock::query()
            ->with([
                'branch:id,code,name_ar,name_en',
                'item:id,category_id,sku,barcode,name_ar,name_en,unit,sale_price,cost_price,reorder_level,item_structure,track_batch_expiry,is_active',
            ])
            ->orderByDesc('updated_at');

        $this->branchScope->scopeQuery($query, $actor, 'branch_id', $request->query('branch_id'));
        if ($request->filled('item_id')) {
            $query->where('item_id', (string) $request->query('item_id'));
        }
        if ($request->filled('health')) {
            $health = (string) $request->query('health');
            if ($health === 'out_of_stock') {
                $query->where('quantity', '<=', 0);
            } elseif ($health === 'low_stock') {
                $query->where('quantity', '>', 0)->whereColumn('quantity', '<=', 'reorder_level')->where('reorder_level', '>', 0);
            } elseif ($health === 'healthy') {
                $query->where('quantity', '>', 0);
            }
        }
        if ($request->filled('search')) {
            $s = trim((string) $request->query('search'));
            $query->whereHas('item', static function ($q) use ($s): void {
                $q->where('sku', 'ilike', "%{$s}%")
                    ->orWhere('barcode', 'ilike', "%{$s}%")
                    ->orWhere('name_ar', 'ilike', "%{$s}%")
                    ->orWhere('name_en', 'ilike', "%{$s}%");
            });
        }

        $paged = ApiPaginator::paginate($query, $request);

        return ApiResponse::success([
            'stocks' => $paged['items'],
            'meta' => $paged['meta'],
        ], 'Branch stock matrix loaded.');
    }

    public function listBatches(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $query = ItemBatch::query()
            ->with([
                'branch:id,code,name_ar,name_en',
                'item:id,sku,barcode,name_ar,name_en,unit,expiry_alert_days',
            ])
            ->orderByRaw('expiry_date ASC NULLS LAST')
            ->orderByDesc('created_at');

        $this->branchScope->scopeQuery($query, $actor, 'branch_id', $request->query('branch_id'));
        if ($request->filled('item_id')) {
            $query->where('item_id', (string) $request->query('item_id'));
        }
        if ($request->filled('status')) {
            $query->where('status', (string) $request->query('status'));
        }
        if ($request->filled('expiring_within_days')) {
            $days = max(0, (int) $request->query('expiring_within_days'));
            $today = now()->toDateString();
            $limit = now()->addDays($days)->toDateString();
            $query->where('quantity_remaining', '>', 0)
                ->whereNotNull('expiry_date')
                ->whereDate('expiry_date', '>=', $today)
                ->whereDate('expiry_date', '<=', $limit);
        }

        $paged = ApiPaginator::paginate($query, $request);

        return ApiResponse::success([
            'batches' => $paged['items'],
            'meta' => $paged['meta'],
        ], 'Item batches loaded.');
    }

    public function storeBatch(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'item_id' => ['required', 'uuid'],
            'branch_id' => ['nullable', 'uuid'],
            'batch_number' => ['required', 'string', 'max:80'],
            'manufacture_date' => ['nullable', 'date'],
            'expiry_date' => ['required', 'date'],
            'quantity' => ['required', 'numeric', 'gt:0'],
            'unit_cost' => ['required', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $validated['branch_id'] = $this->branchScope->resolveBranchIdForWrite($actor, $validated['branch_id'] ?? null);

        /** @var Item|null $item */
        $item = Item::query()->whereKey($validated['item_id'])->first();
        if ($item === null || $item->type !== Item::TYPE_PRODUCT) {
            return ApiResponse::error('Product item not found.', 404);
        }

        if (! $item->track_inventory) {
            $item->update(['track_inventory' => true]);
        }

        $movement = $this->inventoryService->receiveStock(
            item: $item,
            quantity: (string) $validated['quantity'],
            unitCost: (string) $validated['unit_cost'],
            branchId: $validated['branch_id'] ?? null,
            movementType: 'manual_in',
            batchData: [
                'batch_number' => $validated['batch_number'],
                'manufacture_date' => $validated['manufacture_date'] ?? null,
                'expiry_date' => $validated['expiry_date'],
                'notes' => $validated['notes'] ?? null,
            ],
            notes: $validated['notes'] ?? "استلام تشغيلة {$validated['batch_number']}",
            actor: $actor,
            request: $request,
        );

        $batch = ItemBatch::query()
            ->with(['branch:id,code,name_ar,name_en', 'item:id,sku,name_ar,name_en'])
            ->find($movement->batch_id);

        return ApiResponse::success([
            'batch' => $batch,
            'movement' => $movement,
        ], 'Batch received and WAC updated.', 201);
    }

    public function createVariantsMatrix(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'category_id' => ['nullable', 'uuid'],
            'sku' => [
                'required',
                'string',
                'max:56',
                Rule::unique('items', 'sku')->where('tenant_id', $tenant->id)->whereNull('deleted_at'),
            ],
            'name_ar' => ['required', 'string', 'max:160'],
            'name_en' => ['nullable', 'string', 'max:160'],
            'unit' => ['nullable', 'string', 'max:32'],
            'sale_price' => ['required', 'numeric', 'min:0'],
            'cost_price' => ['nullable', 'numeric', 'min:0'],
            'tax_rate_id' => ['nullable', 'uuid'],
            'tax_inclusive' => ['nullable', 'boolean'],
            'track_inventory' => ['nullable', 'boolean'],
            'track_batch_expiry' => ['nullable', 'boolean'],
            'expiry_alert_days' => ['nullable', 'integer', 'min:1', 'max:365'],
            'reorder_level' => ['nullable', 'numeric', 'min:0'],
            'branch_id' => ['nullable', 'uuid'],
            'attributes' => ['nullable', 'array'],
            'attributes.*.name' => ['required_with:attributes', 'string', 'max:60'],
            'attributes.*.values' => ['required_with:attributes', 'array', 'min:1'],
            'attributes.*.values.*' => ['string', 'max:60'],
            'variants' => ['nullable', 'array'],
            'variants.*.attributes' => ['required_with:variants', 'array'],
            'variants.*.sku' => ['nullable', 'string', 'max:64'],
            'variants.*.barcode' => ['nullable', 'string', 'max:64'],
            'variants.*.sale_price' => ['nullable', 'numeric', 'min:0'],
            'variants.*.cost_price' => ['nullable', 'numeric', 'min:0'],
            'variants.*.opening_stock' => ['nullable', 'numeric', 'min:0'],
        ]);

        $validated['branch_id'] = $this->branchScope->resolveBranchIdForWrite($actor, $validated['branch_id'] ?? null);

        $res = $this->variantBundleService->createVariableProductWithMatrix($validated, $actor, $request);

        return ApiResponse::success($res, 'Variable product matrix generated.', 201);
    }

    public function syncBundle(Request $request, Item $item): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'components' => ['required', 'array', 'min:1'],
            'components.*.component_item_id' => ['required', 'uuid'],
            'components.*.quantity' => ['required', 'numeric', 'gt:0'],
        ]);

        $bundle = $this->variantBundleService->syncBundleComponents($item, $validated['components'], $actor, $request);

        return ApiResponse::success([
            'item' => $bundle,
            'available_quantity' => $this->inventoryService->getAvailableQuantity($bundle),
        ], 'Bundle components updated.');
    }
}
