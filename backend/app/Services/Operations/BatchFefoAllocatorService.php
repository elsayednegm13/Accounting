<?php

namespace App\Services\Operations;

use App\Core\Http\ApiResponse;
use App\Models\InventoryMovement;
use App\Models\Item;
use App\Models\ItemBatch;
use App\Models\User;
use Illuminate\Http\Exceptions\HttpResponseException;

class BatchFefoAllocatorService
{
    public function __construct(
        private readonly LineCalculationService $calc,
    ) {}

    /**
     * Create or increment a batch record during stock receipt (caller must hold an active transaction).
     *
     * @param  array<string, mixed>  $batchData
     */
    public function upsertBatchOnReceive(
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

    /**
     * Allocate & deduct batches using strict FEFO (Earliest Expiry First) while blocking expired batches.
     *
     * @return array{
     *   total_cost: string,
     *   movements: list<InventoryMovement>,
     *   allocations: list<array{batch_id: ?string, batch_number: ?string, expiry_date: ?string, quantity: string, unit_cost: string, total_cost: string}>
     * }
     */
    public function allocateAndDeduct(
        Item $lockedItem,
        string $resolvedBranchId,
        string $qty,
        string $oldQty,
        string $wac,
        bool $allowNegative,
        string $movementType,
        ?string $specificBatchId,
        ?string $referenceType,
        ?string $referenceId,
        ?string $notes,
        ?User $actor
    ): array {
        $today = now()->toDateString();

        // Mark past-expiry active batches as expired during deduction writes
        ItemBatch::query()
            ->where('branch_id', $resolvedBranchId)
            ->where('item_id', $lockedItem->id)
            ->where('status', ItemBatch::STATUS_ACTIVE)
            ->whereNotNull('expiry_date')
            ->where('expiry_date', '<', $today)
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
            // FEFO ordering: earliest expiry date first (null expiry dates last)
            $batchesToUse = ItemBatch::query()
                ->where('branch_id', $resolvedBranchId)
                ->where('item_id', $lockedItem->id)
                ->where('status', ItemBatch::STATUS_ACTIVE)
                ->where('quantity_remaining', '>', 0)
                ->where(static function ($q) use ($today): void {
                    $q->whereNull('expiry_date')->orWhere('expiry_date', '>=', $today);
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

        $movements = [];
        $allocations = [];
        $totalCost = '0.0000';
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

        return [
            'total_cost' => $totalCost,
            'movements' => $movements,
            'allocations' => $allocations,
        ];
    }
}
