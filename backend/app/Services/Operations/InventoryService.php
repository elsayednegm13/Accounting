<?php

namespace App\Services\Operations;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Models\Branch;
use App\Models\BranchItemStock;
use App\Models\InventoryMovement;
use App\Models\Item;
use App\Models\ItemBatch;
use App\Models\ItemBundleComponent;
use App\Models\Tenant;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class InventoryService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly LineCalculationService $calc,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * Resolve an explicit branch_id or fall back automatically to the tenant's main branch.
     */
    public function resolveBranchId(?string $branchId = null): string
    {
        if ($branchId !== null && trim($branchId) !== '') {
            $exists = Branch::query()->whereKey($branchId)->exists();
            if ($exists) {
                return $branchId;
            }
        }

        $mainId = Branch::query()
            ->orderByDesc('is_main')
            ->orderBy('created_at')
            ->value('id');

        if (is_string($mainId) && $mainId !== '') {
            return $mainId;
        }

        // Bare-tenant fallback (e.g., minimal unit tests that didn't seed a branch)
        /** @var Branch $created */
        $created = Branch::query()->create([
            'code' => 'MAIN',
            'name_ar' => 'الفرع الرئيسي',
            'name_en' => 'Main Branch',
            'is_main' => true,
            'is_active' => true,
        ]);

        return $created->id;
    }

    /**
     * Fetch or lazily create a branch_item_stocks row (optionally locked FOR UPDATE).
     */
    public function ensureBranchStock(Item $item, ?string $branchId = null, bool $lock = false): BranchItemStock
    {
        $resolvedBranchId = $this->resolveBranchId($branchId);

        $query = BranchItemStock::query()
            ->where('branch_id', $resolvedBranchId)
            ->where('item_id', $item->id);

        if ($lock) {
            $query->lockForUpdate();
        }

        /** @var BranchItemStock|null $stock */
        $stock = $query->first();

        if ($stock !== null) {
            return $stock;
        }

        // First-time branch row initialization: inherit existing item cost_price & reorder_level
        $hasOtherBranchRows = BranchItemStock::query()->where('item_id', $item->id)->exists();
        $initialQty = ! $hasOtherBranchRows ? bcadd((string) $item->current_stock, '0', 4) : '0.0000';

        /** @var BranchItemStock $created */
        $created = BranchItemStock::query()->create([
            'branch_id' => $resolvedBranchId,
            'item_id' => $item->id,
            'quantity' => $initialQty,
            'reserved_quantity' => '0.0000',
            'avg_cost' => bcadd((string) $item->cost_price, '0', 4),
            'reorder_level' => bcadd((string) $item->reorder_level, '0', 4),
        ]);

        if ($lock) {
            return BranchItemStock::query()->whereKey($created->id)->lockForUpdate()->firstOrFail();
        }

        return $created;
    }

    /**
     * Resolve effective negative-stock permission: explicit force override -> item override -> tenant setting -> false.
     */
    public function isNegativeStockAllowed(Item $item, bool $forceAllowNegative = false): bool
    {
        if ($forceAllowNegative) {
            return true;
        }

        if ($item->allow_negative_stock_override !== null) {
            return (bool) $item->allow_negative_stock_override;
        }

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        return (bool) data_get($tenant->settings, 'allow_negative_stock', false);
    }

    /**
     * Receive stock into a branch, recalculating exact 4-decimal Weighted Average Cost (WAC)
     * and optionally creating/incrementing a batch & expiry record.
     *
     * @param  array{batch_id?: ?string, batch_number?: ?string, manufacture_date?: ?string, expiry_date?: ?string, notes?: ?string, allow_missing_expiry?: bool}|null  $batchData
     */
    public function receiveStock(
        Item $item,
        string $quantity,
        ?string $unitCost = null,
        ?string $branchId = null,
        string $movementType = 'manual_in',
        ?array $batchData = null,
        ?string $referenceType = null,
        ?string $referenceId = null,
        ?string $notes = null,
        ?User $actor = null,
        ?Request $request = null
    ): InventoryMovement {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        $qty = $this->calc->roundHalfUp($quantity, 4);

        if (bccomp($qty, '0.0000', 4) <= 0) {
            throw new HttpResponseException(ApiResponse::error(
                'كمية الاستلام المخزني يجب أن تكون أكبر من صفر | Stock receipt quantity must be greater than zero.',
                422
            ));
        }

        return DB::connection('pgsql')->transaction(function () use (
            $item,
            $qty,
            $unitCost,
            $branchId,
            $movementType,
            $batchData,
            $referenceType,
            $referenceId,
            $notes,
            $actor,
            $tenant,
            $request
        ): InventoryMovement {
            /** @var Item $lockedItem */
            $lockedItem = Item::query()->whereKey($item->id)->lockForUpdate()->firstOrFail();

            // Composite bundle return: restore component items automatically
            if ($lockedItem->item_structure === Item::STRUCTURE_COMPOSITE) {
                $components = ItemBundleComponent::query()
                    ->where('bundle_item_id', $lockedItem->id)
                    ->orderBy('component_item_id')
                    ->with('componentItem')
                    ->get();

                $firstMovement = null;
                $totalReturnCost = '0.0000';
                foreach ($components as $comp) {
                    if ($comp->componentItem === null) {
                        continue;
                    }
                    $compQty = $this->calc->roundHalfUp(bcmul($qty, (string) $comp->quantity, 8), 4);
                    $mv = $this->receiveStock(
                        item: $comp->componentItem,
                        quantity: $compQty,
                        unitCost: null,
                        branchId: $branchId,
                        movementType: 'bundle_component_return',
                        batchData: ['allow_missing_expiry' => true],
                        referenceType: $referenceType,
                        referenceId: $referenceId,
                        notes: $notes ? "{$notes} (مكوّن باقة {$lockedItem->sku})" : "مكوّن باقة {$lockedItem->sku}",
                        actor: $actor,
                        request: $request,
                    );
                    $firstMovement ??= $mv;
                    $totalReturnCost = bcadd($totalReturnCost, (string) $mv->total_cost, 4);
                }

                if ($firstMovement !== null) {
                    $summary = clone $firstMovement;
                    $summary->total_cost = $totalReturnCost;

                    return $summary;
                }
            }

            $resolvedBranchId = $this->resolveBranchId($branchId);
            $branchStock = $this->ensureBranchStock($lockedItem, $resolvedBranchId, lock: true);

            $oldQty = bcadd((string) $branchStock->quantity, '0', 4);
            $oldWac = bcadd((string) $branchStock->avg_cost, '0', 4);
            $inCost = $unitCost !== null
                ? $this->calc->roundHalfUp($unitCost, 4)
                : (bccomp($oldWac, '0.0000', 4) > 0 ? $oldWac : bcadd((string) $lockedItem->cost_price, '0', 4));

            $newQty = bcadd($oldQty, $qty, 4);

            // Exact Weighted Average Cost (WAC) with clean recovery after negative/zero balance
            if (bccomp($oldQty, '0.0000', 4) <= 0 || bccomp($newQty, '0.0000', 4) <= 0) {
                $newWac = $inCost;
            } else {
                $oldVal = bcmul($oldQty, $oldWac, 8);
                $inVal = bcmul($qty, $inCost, 8);
                $newWac = $this->calc->roundHalfUp(bcdiv(bcadd($oldVal, $inVal, 8), $newQty, 8), 4);
            }

            $batchId = null;
            if ($lockedItem->track_batch_expiry) {
                $batchId = $this->upsertBatchOnReceive(
                    branchId: $resolvedBranchId,
                    item: $lockedItem,
                    qty: $qty,
                    unitCost: $inCost,
                    batchData: $batchData ?? [],
                );
            } elseif (! empty($batchData['batch_number'])) {
                $batchId = $this->upsertBatchOnReceive(
                    branchId: $resolvedBranchId,
                    item: $lockedItem,
                    qty: $qty,
                    unitCost: $inCost,
                    batchData: $batchData,
                );
            }

            $branchStock->update([
                'quantity' => $newQty,
                'avg_cost' => $newWac,
                'last_movement_at' => now(),
            ]);

            $this->syncItemAggregates($lockedItem, $newWac);

            $totalCost = $this->calc->roundHalfUp(bcmul($qty, $inCost, 8), 4);

            /** @var InventoryMovement $movement */
            $movement = InventoryMovement::query()->create([
                'branch_id' => $resolvedBranchId,
                'item_id' => $lockedItem->id,
                'batch_id' => $batchId,
                'movement_type' => $movementType,
                'quantity_delta' => $qty,
                'unit_cost' => $inCost,
                'total_cost' => $totalCost,
                'stock_after' => $newQty,
                'avg_cost_after' => $newWac,
                'reference_type' => $referenceType,
                'reference_id' => $referenceId,
                'notes' => $notes,
                'created_by' => $actor?->id,
            ]);

            if ($actor !== null && $movementType === 'manual_in') {
                $this->auditLogger->record(
                    event: 'operations.inventory.adjusted',
                    actor: $actor,
                    auditable: $lockedItem,
                    oldValues: ['branch_id' => $resolvedBranchId, 'quantity' => $oldQty, 'avg_cost' => $oldWac],
                    newValues: ['branch_id' => $resolvedBranchId, 'quantity' => $newQty, 'avg_cost' => $newWac, 'delta' => $qty],
                    request: $request,
                    tenantId: $tenant->id,
                );
            }

            return $movement;
        });
    }

    /**
     * Deduct stock from a branch with:
     * - Configurable negative stock policy (per-item override -> tenant setting -> force flag for offline POS sync)
     * - Composite bundle component auto-deduction & exact COGS summation
     * - Strict FEFO (Earliest Expiry First) batch selection and expired-batch blocking
     *
     * @return array{
     *   total_cost: string,
     *   unit_cost: string,
     *   primary_movement: InventoryMovement,
     *   movements: list<InventoryMovement>,
     *   batch_allocations: list<array{batch_id: ?string, batch_number: ?string, expiry_date: ?string, quantity: string, unit_cost: string, total_cost: string}>
     * }
     */
    public function deductStock(
        Item $item,
        string $quantity,
        ?string $branchId = null,
        string $movementType = 'sale',
        ?string $specificBatchId = null,
        ?string $referenceType = null,
        ?string $referenceId = null,
        ?string $notes = null,
        ?User $actor = null,
        bool $forceAllowNegative = false,
        ?Request $request = null
    ): array {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        $qty = $this->calc->roundHalfUp($quantity, 4);

        if (bccomp($qty, '0.0000', 4) <= 0) {
            throw new HttpResponseException(ApiResponse::error(
                'كمية الصرف المخزني يجب أن تكون أكبر من صفر | Stock deduction quantity must be greater than zero.',
                422
            ));
        }

        return DB::connection('pgsql')->transaction(function () use (
            $item,
            $qty,
            $branchId,
            $movementType,
            $specificBatchId,
            $referenceType,
            $referenceId,
            $notes,
            $actor,
            $forceAllowNegative,
            $tenant,
            $request
        ): array {
            /** @var Item $lockedItem */
            $lockedItem = Item::query()->whereKey($item->id)->lockForUpdate()->firstOrFail();

            if ($lockedItem->item_structure === Item::STRUCTURE_VARIABLE_PARENT || ! $lockedItem->is_sellable) {
                throw new HttpResponseException(ApiResponse::error(
                    'لا يمكن البيع أو الصرف مباشرة من المنتج الأب للمتغيرات؛ يرجى اختيار أحد المتغيرات | Cannot deduct directly from a variable parent item.',
                    422
                ));
            }

            // Composite bundle: lock components in ascending item_id order and deduct each component
            if ($lockedItem->item_structure === Item::STRUCTURE_COMPOSITE) {
                $components = ItemBundleComponent::query()
                    ->where('bundle_item_id', $lockedItem->id)
                    ->orderBy('component_item_id')
                    ->with('componentItem')
                    ->get();

                if ($components->isEmpty()) {
                    throw new HttpResponseException(ApiResponse::error(
                        'الباقة المجمّعة لا تحتوي على أي مكونات مرتبطة | Composite bundle has no components configured.',
                        422
                    ));
                }

                $allMovements = [];
                $allAllocations = [];
                $totalCogs = '0.0000';

                foreach ($components as $comp) {
                    if ($comp->componentItem === null) {
                        continue;
                    }
                    $compQty = $this->calc->roundHalfUp(bcmul($qty, (string) $comp->quantity, 8), 4);
                    $res = $this->deductStock(
                        item: $comp->componentItem,
                        quantity: $compQty,
                        branchId: $branchId,
                        movementType: 'bundle_component_sale',
                        specificBatchId: null,
                        referenceType: $referenceType,
                        referenceId: $referenceId,
                        notes: $notes ? "{$notes} (مكوّن باقة {$lockedItem->sku})" : "مكوّن باقة {$lockedItem->sku}",
                        actor: $actor,
                        forceAllowNegative: $forceAllowNegative,
                        request: $request,
                    );

                    $totalCogs = bcadd($totalCogs, $res['total_cost'], 4);
                    $allMovements = array_merge($allMovements, $res['movements']);
                    $allAllocations = array_merge($allAllocations, $res['batch_allocations']);
                }

                $unitCogs = $this->calc->roundHalfUp(bcdiv($totalCogs, $qty, 8), 4);
                $primary = clone $allMovements[0];
                $primary->total_cost = $totalCogs;
                $primary->unit_cost = $unitCogs;

                return [
                    'total_cost' => $totalCogs,
                    'unit_cost' => $unitCogs,
                    'primary_movement' => $primary,
                    'movements' => $allMovements,
                    'batch_allocations' => $allAllocations,
                ];
            }

            $resolvedBranchId = $this->resolveBranchId($branchId);
            $branchStock = $this->ensureBranchStock($lockedItem, $resolvedBranchId, lock: true);

            $oldQty = bcadd((string) $branchStock->quantity, '0', 4);
            $wac = bccomp((string) $branchStock->avg_cost, '0.0000', 4) > 0
                ? bcadd((string) $branchStock->avg_cost, '0', 4)
                : bcadd((string) $lockedItem->cost_price, '0', 4);

            $allowNegative = $this->isNegativeStockAllowed($lockedItem, $forceAllowNegative);
            $stockAfter = bcsub($oldQty, $qty, 4);

            if (! $allowNegative && bccomp($stockAfter, '0.0000', 4) < 0) {
                throw new HttpResponseException(ApiResponse::error(
                    "الرصيد المخزني غير كافٍ للصنف ({$lockedItem->name_ar}): المتاح {$oldQty} | Insufficient stock for {$lockedItem->name_en} (available: {$oldQty}).",
                    422,
                    ['stock' => ["Insufficient stock for item {$lockedItem->sku}."]]
                ));
            }

            $movements = [];
            $allocations = [];
            $totalCost = '0.0000';

            if ($lockedItem->track_batch_expiry) {
                $today = now()->toDateString();

                // Automatically mark past-expiry active batches as expired
                ItemBatch::query()
                    ->where('branch_id', $resolvedBranchId)
                    ->where('item_id', $lockedItem->id)
                    ->where('status', ItemBatch::STATUS_ACTIVE)
                    ->whereNotNull('expiry_date')
                    ->whereDate('expiry_date', '<', $today)
                    ->update(['status' => ItemBatch::STATUS_EXPIRED]);

                if ($specificBatchId !== null && $specificBatchId !== '') {
                    /** @var ItemBatch|null $batch */
                    $batch = ItemBatch::query()
                        ->whereKey($specificBatchId)
                        ->where('branch_id', $resolvedBranchId)
                        ->where('item_id', $lockedItem->id)
                        ->lockForUpdate()
                        ->first();

                    if ($batch === null) {
                        throw new HttpResponseException(ApiResponse::error(
                            'التشغيلة المحددة غير موجودة في هذا الفرع | Selected batch not found in this branch.',
                            422
                        ));
                    }

                    if ($batch->status === ItemBatch::STATUS_EXPIRED || ($batch->expiry_date !== null && $batch->expiry_date->toDateString() < $today)) {
                        throw new HttpResponseException(ApiResponse::error(
                            "لا يمكن صرف تشغيلة منتهية الصلاحية ({$batch->batch_number}) | Cannot deduct from an expired batch ({$batch->batch_number}).",
                            422,
                            ['batch' => ['Batch is expired.']]
                        ));
                    }

                    if (! $allowNegative && bccomp((string) $batch->quantity_remaining, $qty, 4) < 0) {
                        throw new HttpResponseException(ApiResponse::error(
                            "الكمية المتبقية في التشغيلة ({$batch->batch_number}) غير كافية | Insufficient remaining quantity in batch {$batch->batch_number}.",
                            422
                        ));
                    }

                    $batchesToUse = collect([$batch]);
                } else {
                    // FEFO ordering: Earliest expiry date first (null expiry dates last)
                    $batchesToUse = ItemBatch::query()
                        ->where('branch_id', $resolvedBranchId)
                        ->where('item_id', $lockedItem->id)
                        ->where('status', ItemBatch::STATUS_ACTIVE)
                        ->where('quantity_remaining', '>', 0)
                        ->where(static function ($q) use ($today): void {
                            $q->whereNull('expiry_date')->orWhereDate('expiry_date', '>=', $today);
                        })
                        ->orderByRaw('expiry_date ASC NULLS LAST')
                        ->orderBy('created_at')
                        ->lockForUpdate()
                        ->get();

                    $totalValidBatchQty = '0.0000';
                    foreach ($batchesToUse as $b) {
                        $totalValidBatchQty = bcadd($totalValidBatchQty, (string) $b->quantity_remaining, 4);
                    }

                    if (! $allowNegative && bccomp($totalValidBatchQty, $qty, 4) < 0) {
                        $hasExpiredStock = ItemBatch::query()
                            ->where('branch_id', $resolvedBranchId)
                            ->where('item_id', $lockedItem->id)
                            ->where('status', ItemBatch::STATUS_EXPIRED)
                            ->where('quantity_remaining', '>', 0)
                            ->exists();

                        $msg = $hasExpiredStock && bccomp($totalValidBatchQty, '0.0000', 4) === 0
                            ? "جميع التشغيلات المتوفرة للصنف ({$lockedItem->name_ar}) منتهية الصلاحية ولا يمكن صرفها | All available batches for {$lockedItem->name_en} are expired."
                            : "الرصيد الصالح غير كافٍ للصنف ({$lockedItem->name_ar}): المتاح غير المنتهي {$totalValidBatchQty} | Insufficient non-expired batch stock for {$lockedItem->name_en} (valid: {$totalValidBatchQty}).";

                        throw new HttpResponseException(ApiResponse::error($msg, 422, ['batch' => [$msg]]));
                    }
                }

                $remaining = $qty;
                $runningStock = $oldQty;

                foreach ($batchesToUse as $batch) {
                    if (bccomp($remaining, '0.0000', 4) <= 0) {
                        break;
                    }

                    $batchAvail = bcadd((string) $batch->quantity_remaining, '0', 4);
                    $take = ($specificBatchId !== null && $allowNegative)
                        ? $remaining
                        : (bccomp($batchAvail, $remaining, 4) >= 0 ? $remaining : $batchAvail);

                    if (bccomp($take, '0.0000', 4) <= 0) {
                        continue;
                    }

                    $newBatchRem = bcsub($batchAvail, $take, 4);
                    $batch->update([
                        'quantity_remaining' => $newBatchRem,
                        'status' => bccomp($newBatchRem, '0.0000', 4) <= 0 ? ItemBatch::STATUS_DEPLETED : ItemBatch::STATUS_ACTIVE,
                    ]);

                    $runningStock = bcsub($runningStock, $take, 4);
                    $sliceCost = $this->calc->roundHalfUp(bcmul($take, $wac, 8), 4);
                    $totalCost = bcadd($totalCost, $sliceCost, 4);

                    /** @var InventoryMovement $mv */
                    $mv = InventoryMovement::query()->create([
                        'branch_id' => $resolvedBranchId,
                        'item_id' => $lockedItem->id,
                        'batch_id' => $batch->id,
                        'movement_type' => $movementType,
                        'quantity_delta' => '-'.$take,
                        'unit_cost' => $wac,
                        'total_cost' => $sliceCost,
                        'stock_after' => $runningStock,
                        'avg_cost_after' => $wac,
                        'reference_type' => $referenceType,
                        'reference_id' => $referenceId,
                        'notes' => $notes,
                        'created_by' => $actor?->id,
                    ]);

                    $movements[] = $mv;
                    $allocations[] = [
                        'batch_id' => $batch->id,
                        'batch_number' => $batch->batch_number,
                        'expiry_date' => $batch->expiry_date?->toDateString(),
                        'quantity' => $take,
                        'unit_cost' => $wac,
                        'total_cost' => $sliceCost,
                    ];

                    $remaining = bcsub($remaining, $take, 4);
                }

                // If negative stock was explicitly allowed and remainder > 0, record unbatched remainder
                if (bccomp($remaining, '0.0000', 4) > 0 && $allowNegative) {
                    $runningStock = bcsub($runningStock, $remaining, 4);
                    $sliceCost = $this->calc->roundHalfUp(bcmul($remaining, $wac, 8), 4);
                    $totalCost = bcadd($totalCost, $sliceCost, 4);

                    /** @var InventoryMovement $mv */
                    $mv = InventoryMovement::query()->create([
                        'branch_id' => $resolvedBranchId,
                        'item_id' => $lockedItem->id,
                        'batch_id' => null,
                        'movement_type' => $movementType,
                        'quantity_delta' => '-'.$remaining,
                        'unit_cost' => $wac,
                        'total_cost' => $sliceCost,
                        'stock_after' => $runningStock,
                        'avg_cost_after' => $wac,
                        'reference_type' => $referenceType,
                        'reference_id' => $referenceId,
                        'notes' => $notes,
                        'created_by' => $actor?->id,
                    ]);
                    $movements[] = $mv;
                    $allocations[] = [
                        'batch_id' => null,
                        'batch_number' => null,
                        'expiry_date' => null,
                        'quantity' => $remaining,
                        'unit_cost' => $wac,
                        'total_cost' => $sliceCost,
                    ];
                }
            } else {
                $totalCost = $this->calc->roundHalfUp(bcmul($qty, $wac, 8), 4);

                /** @var InventoryMovement $mv */
                $mv = InventoryMovement::query()->create([
                    'branch_id' => $resolvedBranchId,
                    'item_id' => $lockedItem->id,
                    'batch_id' => null,
                    'movement_type' => $movementType,
                    'quantity_delta' => '-'.$qty,
                    'unit_cost' => $wac,
                    'total_cost' => $totalCost,
                    'stock_after' => $stockAfter,
                    'avg_cost_after' => $wac,
                    'reference_type' => $referenceType,
                    'reference_id' => $referenceId,
                    'notes' => $notes,
                    'created_by' => $actor?->id,
                ]);
                $movements[] = $mv;
                $allocations[] = [
                    'batch_id' => null,
                    'batch_number' => null,
                    'expiry_date' => null,
                    'quantity' => $qty,
                    'unit_cost' => $wac,
                    'total_cost' => $totalCost,
                ];
            }

            $branchStock->update([
                'quantity' => $stockAfter,
                'last_movement_at' => now(),
            ]);

            $this->syncItemAggregates($lockedItem, $wac);

            if ($actor !== null && $movementType === 'manual_out') {
                $this->auditLogger->record(
                    event: 'operations.inventory.adjusted',
                    actor: $actor,
                    auditable: $lockedItem,
                    oldValues: ['branch_id' => $resolvedBranchId, 'quantity' => $oldQty],
                    newValues: ['branch_id' => $resolvedBranchId, 'quantity' => $stockAfter, 'delta' => '-'.$qty],
                    request: $request,
                    tenantId: $tenant->id,
                );
            }

            $primary = clone $movements[0];
            $primary->total_cost = $totalCost;
            $primary->unit_cost = $wac;

            return [
                'total_cost' => $totalCost,
                'unit_cost' => $wac,
                'primary_movement' => $primary,
                'movements' => $movements,
                'batch_allocations' => $allocations,
            ];
        });
    }

    /**
     * Backward-compatible movement facade delegating cleanly to receiveStock / deductStock.
     */
    public function recordMovement(
        Item $item,
        string $movementType,
        string $quantityDelta,
        ?string $unitCost = null,
        ?string $branchId = null,
        ?string $referenceType = null,
        ?string $referenceId = null,
        ?string $notes = null,
        ?User $actor = null,
        bool $allowNegativeStock = false,
        ?Request $request = null,
        ?array $batchData = null
    ): InventoryMovement {
        $delta = $this->calc->roundHalfUp($quantityDelta, 4);
        if (bccomp($delta, '0.0000', 4) === 0) {
            throw new HttpResponseException(ApiResponse::error('Stock adjustment quantity delta cannot be zero.', 422));
        }

        if (bccomp($delta, '0.0000', 4) > 0) {
            return $this->receiveStock(
                item: $item,
                quantity: $delta,
                unitCost: $unitCost,
                branchId: $branchId,
                movementType: $movementType,
                batchData: $batchData,
                referenceType: $referenceType,
                referenceId: $referenceId,
                notes: $notes,
                actor: $actor,
                request: $request,
            );
        }

        $absQty = substr($delta, 1);
        $res = $this->deductStock(
            item: $item,
            quantity: $absQty,
            branchId: $branchId,
            movementType: $movementType,
            specificBatchId: $batchData['batch_id'] ?? null,
            referenceType: $referenceType,
            referenceId: $referenceId,
            notes: $notes,
            actor: $actor,
            forceAllowNegative: $allowNegativeStock,
            request: $request,
        );

        return $res['primary_movement'];
    }

    /**
     * Compute real-time available quantity for any item (simple, variant, or composite bundle).
     */
    public function getAvailableQuantity(Item $item, ?string $branchId = null): string
    {
        if ($item->item_structure === Item::STRUCTURE_COMPOSITE) {
            $components = ItemBundleComponent::query()
                ->where('bundle_item_id', $item->id)
                ->with('componentItem')
                ->get();

            if ($components->isEmpty()) {
                return '0.0000';
            }

            $minBundles = null;
            foreach ($components as $comp) {
                if ($comp->componentItem === null || bccomp((string) $comp->quantity, '0.0000', 4) <= 0) {
                    return '0.0000';
                }

                $compAvail = $this->getAvailableQuantity($comp->componentItem, $branchId);
                if (bccomp($compAvail, '0.0000', 4) <= 0) {
                    return '0.0000';
                }

                $possible = bcdiv($compAvail, (string) $comp->quantity, 0); // integer floor
                if ($minBundles === null || bccomp($possible, $minBundles, 0) < 0) {
                    $minBundles = $possible;
                }
            }

            return bcadd($minBundles ?? '0', '0', 4);
        }

        if ($branchId !== null && trim($branchId) !== '') {
            $qty = BranchItemStock::query()
                ->where('branch_id', $branchId)
                ->where('item_id', $item->id)
                ->value('quantity');

            return bcadd((string) ($qty ?? '0'), '0', 4);
        }

        $sum = BranchItemStock::query()
            ->where('item_id', $item->id)
            ->sum('quantity');

        if ($sum === null || ! BranchItemStock::query()->where('item_id', $item->id)->exists()) {
            return bcadd((string) $item->current_stock, '0', 4);
        }

        return bcadd((string) $sum, '0', 4);
    }

    /**
     * Build Inventory Health & Expiry Radar alerts (low stock, out of stock, expired, 30/60/90d expiring).
     *
     * @param  list<string>|null  $allowedBranchIds
     * @return array<string, mixed>
     */
    public function getExpiryAndLowStockAlerts(?string $branchId = null, int $days = 60, ?array $allowedBranchIds = null): array
    {
        $today = CarbonImmutable::today();

        // Sync past-expiry status passively
        ItemBatch::query()
            ->where('status', ItemBatch::STATUS_ACTIVE)
            ->whereNotNull('expiry_date')
            ->whereDate('expiry_date', '<', $today->toDateString())
            ->update(['status' => ItemBatch::STATUS_EXPIRED]);

        $stockQuery = BranchItemStock::query()
            ->with(['branch:id,code,name_ar,name_en', 'item:id,sku,barcode,name_ar,name_en,unit,reorder_level,track_inventory,item_structure'])
            ->whereHas('item', static fn ($q) => $q->where('track_inventory', true)->where('is_active', true));

        if ($branchId !== null && trim($branchId) !== '') {
            $stockQuery->where('branch_id', $branchId);
        } elseif ($allowedBranchIds !== null) {
            if ($allowedBranchIds === []) {
                $stockQuery->whereRaw('1 = 0');
            } else {
                $stockQuery->whereIn('branch_id', $allowedBranchIds);
            }
        }

        $stocks = $stockQuery->get();
        $lowStock = [];
        $outOfStock = [];
        $totalInventoryValue = '0.0000';

        foreach ($stocks as $st) {
            $qty = bcadd((string) $st->quantity, '0', 4);
            $cost = bcadd((string) $st->avg_cost, '0', 4);
            if (bccomp($qty, '0.0000', 4) > 0) {
                $totalInventoryValue = bcadd($totalInventoryValue, $this->calc->roundHalfUp(bcmul($qty, $cost, 8), 4), 4);
            }

            $threshold = bccomp((string) $st->reorder_level, '0.0000', 4) > 0
                ? (string) $st->reorder_level
                : (string) ($st->item?->reorder_level ?? '0');

            if (bccomp($qty, '0.0000', 4) <= 0) {
                $outOfStock[] = $st;
            } elseif (bccomp($threshold, '0.0000', 4) > 0 && bccomp($qty, $threshold, 4) <= 0) {
                $lowStock[] = $st;
            }
        }

        $batchQuery = ItemBatch::query()
            ->with(['branch:id,code,name_ar,name_en', 'item:id,sku,barcode,name_ar,name_en,expiry_alert_days'])
            ->where('quantity_remaining', '>', 0)
            ->whereIn('status', [ItemBatch::STATUS_ACTIVE, ItemBatch::STATUS_EXPIRED])
            ->whereNotNull('expiry_date')
            ->orderBy('expiry_date');

        if ($branchId !== null && trim($branchId) !== '') {
            $batchQuery->where('branch_id', $branchId);
        } elseif ($allowedBranchIds !== null) {
            if ($allowedBranchIds === []) {
                $batchQuery->whereRaw('1 = 0');
            } else {
                $batchQuery->whereIn('branch_id', $allowedBranchIds);
            }
        }

        $batches = $batchQuery->get();

        $expired = [];
        $expiring30 = [];
        $expiring60 = [];
        $expiring90 = [];
        $expiringWithinWindow = [];

        foreach ($batches as $batch) {
            if ($batch->expiry_date === null) {
                continue;
            }
            $daysRemaining = (int) $today->diffInDays(CarbonImmutable::parse($batch->expiry_date->toDateString()), false);
            $entry = array_merge($batch->toArray(), ['days_remaining' => $daysRemaining]);

            if ($daysRemaining < 0 || $batch->status === ItemBatch::STATUS_EXPIRED) {
                $expired[] = $entry;
            } else {
                if ($daysRemaining <= 30) {
                    $expiring30[] = $entry;
                }
                if ($daysRemaining <= 60) {
                    $expiring60[] = $entry;
                }
                if ($daysRemaining <= 90) {
                    $expiring90[] = $entry;
                }
                if ($daysRemaining <= $days) {
                    $expiringWithinWindow[] = $entry;
                }
            }
        }

        return [
            'summary' => [
                'total_inventory_value' => $totalInventoryValue,
                'low_stock_count' => count($lowStock),
                'out_of_stock_count' => count($outOfStock),
                'expired_batches_count' => count($expired),
                'expiring_30_count' => count($expiring30),
                'expiring_60_count' => count($expiring60),
                'expiring_90_count' => count($expiring90),
                'expiring_window_count' => count($expiringWithinWindow),
                'window_days' => $days,
            ],
            'low_stock' => $lowStock,
            'out_of_stock' => $outOfStock,
            'expired_batches' => $expired,
            'expiring_30' => $expiring30,
            'expiring_60' => $expiring60,
            'expiring_90' => $expiring90,
            'expiring_within_window' => $expiringWithinWindow,
        ];
    }

    /**
     * Keep items.current_stock and items.cost_price synchronized as branch aggregates.
     */
    public function syncItemAggregates(Item $item, ?string $fallbackCost = null): void
    {
        $rows = BranchItemStock::query()
            ->where('item_id', $item->id)
            ->get(['quantity', 'avg_cost']);

        $totalQty = '0.0000';
        $posQty = '0.0000';
        $posVal = '0.0000';

        foreach ($rows as $row) {
            $q = bcadd((string) $row->quantity, '0', 4);
            $c = bcadd((string) $row->avg_cost, '0', 4);
            $totalQty = bcadd($totalQty, $q, 4);
            if (bccomp($q, '0.0000', 4) > 0) {
                $posQty = bcadd($posQty, $q, 4);
                $posVal = bcadd($posVal, bcmul($q, $c, 8), 8);
            }
        }

        $aggCost = bccomp($posQty, '0.0000', 4) > 0
            ? $this->calc->roundHalfUp(bcdiv($posVal, $posQty, 8), 4)
            : ($fallbackCost !== null ? $this->calc->roundHalfUp($fallbackCost, 4) : bcadd((string) $item->cost_price, '0', 4));

        $item->update([
            'current_stock' => $totalQty,
            'cost_price' => $aggCost,
        ]);
    }

    /**
     * @param  array<string, mixed>  $batchData
     */
    private function upsertBatchOnReceive(
        string $branchId,
        Item $item,
        string $qty,
        string $unitCost,
        array $batchData
    ): ?string {
        $batchNumber = isset($batchData['batch_number']) ? trim((string) $batchData['batch_number']) : '';
        $expiryDate = isset($batchData['expiry_date']) && trim((string) $batchData['expiry_date']) !== ''
            ? trim((string) $batchData['expiry_date'])
            : null;
        $allowMissing = (bool) ($batchData['allow_missing_expiry'] ?? false);

        if (! empty($batchData['batch_id'])) {
            /** @var ItemBatch|null $existing */
            $existing = ItemBatch::query()->whereKey($batchData['batch_id'])->lockForUpdate()->first();
            if ($existing !== null) {
                $newRem = bcadd((string) $existing->quantity_remaining, $qty, 4);
                $existing->update([
                    'quantity_received' => bcadd((string) $existing->quantity_received, $qty, 4),
                    'quantity_remaining' => $newRem,
                    'status' => ($existing->expiry_date !== null && $existing->expiry_date->toDateString() < now()->toDateString())
                        ? ItemBatch::STATUS_EXPIRED
                        : ItemBatch::STATUS_ACTIVE,
                ]);

                return $existing->id;
            }
        }

        if ($batchNumber === '') {
            if ($allowMissing) {
                $batchNumber = 'RET-'.now()->format('YmdHis');
            } else {
                throw new HttpResponseException(ApiResponse::error(
                    "يجب إدخال رقم التشغيلة وتاريخ الانتهاء للصنف ({$item->name_ar}) | Batch number and expiry date are required for {$item->name_en}.",
                    422,
                    ['batch_number' => ['Batch number is required for batch-tracked items.']]
                ));
            }
        }

        if ($expiryDate === null && $item->track_batch_expiry && ! $allowMissing) {
            throw new HttpResponseException(ApiResponse::error(
                "يجب تحديد تاريخ الانتهاء للتشغيلة ({$batchNumber}) | Expiry date is required for batch {$batchNumber}.",
                422,
                ['expiry_date' => ['Expiry date is required for batch-tracked items.']]
            ));
        }

        /** @var ItemBatch|null $batch */
        $batch = ItemBatch::query()
            ->where('branch_id', $branchId)
            ->where('item_id', $item->id)
            ->where('batch_number', $batchNumber)
            ->lockForUpdate()
            ->first();

        $isExpired = $expiryDate !== null && $expiryDate < now()->toDateString();

        if ($batch !== null) {
            $newRem = bcadd((string) $batch->quantity_remaining, $qty, 4);
            $batch->update([
                'quantity_received' => bcadd((string) $batch->quantity_received, $qty, 4),
                'quantity_remaining' => $newRem,
                'unit_cost' => $unitCost,
                'expiry_date' => $expiryDate ?? $batch->expiry_date,
                'status' => $isExpired ? ItemBatch::STATUS_EXPIRED : ItemBatch::STATUS_ACTIVE,
            ]);

            return $batch->id;
        }

        /** @var ItemBatch $created */
        $created = ItemBatch::query()->create([
            'branch_id' => $branchId,
            'item_id' => $item->id,
            'batch_number' => $batchNumber,
            'manufacture_date' => $batchData['manufacture_date'] ?? null,
            'expiry_date' => $expiryDate,
            'quantity_received' => $qty,
            'quantity_remaining' => $qty,
            'unit_cost' => $unitCost,
            'status' => $isExpired ? ItemBatch::STATUS_EXPIRED : ItemBatch::STATUS_ACTIVE,
            'notes' => $batchData['notes'] ?? null,
        ]);

        return $created->id;
    }
}
