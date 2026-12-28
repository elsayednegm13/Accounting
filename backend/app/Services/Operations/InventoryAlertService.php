<?php

namespace App\Services\Operations;

use App\Models\BranchItemStock;
use App\Models\ItemBatch;
use Carbon\CarbonImmutable;

class InventoryAlertService
{
    private const MAX_ALERT_ITEMS = 100;

    public function __construct(
        private readonly LineCalculationService $calc,
    ) {}

    /**
     * Build strictly read-only Inventory Health & Expiry Radar alerts (ZERO database writes during GET).
     *
     * @param  list<string>|null  $allowedBranchIds
     * @return array<string, mixed>
     */
    public function getExpiryAndLowStockAlerts(?string $branchId = null, int $days = 60, ?array $allowedBranchIds = null): array
    {
        $today = CarbonImmutable::today();
        $horizonDays = max(90, $days);
        $horizonDate = $today->addDays($horizonDays)->toDateString();

        $stockQuery = BranchItemStock::query()
            ->with(['branch:id,code,name_ar,name_en', 'item:id,sku,barcode,name_ar,name_en,unit,reorder_level,track_inventory,item_structure'])
            ->whereHas('item', static fn ($q) => $q->where('track_inventory', true)->where('is_active', true));

        $this->applyBranchScope($stockQuery, $branchId, $allowedBranchIds);

        $stocks = $stockQuery->get();
        $lowStock = [];
        $outOfStock = [];
        $lowStockCount = 0;
        $outOfStockCount = 0;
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
                $outOfStockCount++;
                if (count($outOfStock) < self::MAX_ALERT_ITEMS) {
                    $outOfStock[] = $st;
                }
            } elseif (bccomp($threshold, '0.0000', 4) > 0 && bccomp($qty, $threshold, 4) <= 0) {
                $lowStockCount++;
                if (count($lowStock) < self::MAX_ALERT_ITEMS) {
                    $lowStock[] = $st;
                }
            }
        }

        // Pure read-only query filtered at PostgreSQL level by expiry horizon (uses idx_item_batches_tenant_status_exp)
        $batchQuery = ItemBatch::query()
            ->with(['branch:id,code,name_ar,name_en', 'item:id,sku,barcode,name_ar,name_en,expiry_alert_days'])
            ->where('quantity_remaining', '>', 0)
            ->whereIn('status', [ItemBatch::STATUS_ACTIVE, ItemBatch::STATUS_EXPIRED])
            ->whereNotNull('expiry_date')
            ->where('expiry_date', '<=', $horizonDate)
            ->orderBy('expiry_date');

        $this->applyBranchScope($batchQuery, $branchId, $allowedBranchIds);

        $batches = $batchQuery->get([
            'id',
            'branch_id',
            'item_id',
            'batch_number',
            'expiry_date',
            'quantity_remaining',
            'unit_cost',
            'status',
        ]);

        $expired = [];
        $expiring30 = [];
        $expiring60 = [];
        $expiring90 = [];
        $expiringWithinWindow = [];

        $expiredCount = 0;
        $expiring30Count = 0;
        $expiring60Count = 0;
        $expiring90Count = 0;
        $expiringWindowCount = 0;

        foreach ($batches as $batch) {
            if ($batch->expiry_date === null) {
                continue;
            }
            $expiryDateStr = $batch->expiry_date->toDateString();
            $daysRemaining = (int) $today->diffInDays(CarbonImmutable::parse($expiryDateStr), false);
            $isExpired = $daysRemaining < 0 || $batch->status === ItemBatch::STATUS_EXPIRED;

            $entry = [
                'id' => $batch->id,
                'branch_id' => $batch->branch_id,
                'item_id' => $batch->item_id,
                'batch_number' => $batch->batch_number,
                'expiry_date' => $expiryDateStr,
                'quantity_remaining' => (string) $batch->quantity_remaining,
                'unit_cost' => (string) $batch->unit_cost,
                'status' => $isExpired ? ItemBatch::STATUS_EXPIRED : $batch->status,
                'days_remaining' => $daysRemaining,
                'branch' => $batch->branch?->only(['id', 'code', 'name_ar', 'name_en']),
                'item' => $batch->item?->only(['id', 'sku', 'barcode', 'name_ar', 'name_en', 'expiry_alert_days']),
            ];

            if ($isExpired) {
                $expiredCount++;
                if (count($expired) < self::MAX_ALERT_ITEMS) {
                    $expired[] = $entry;
                }
            } else {
                if ($daysRemaining <= 30) {
                    $expiring30Count++;
                    if (count($expiring30) < self::MAX_ALERT_ITEMS) {
                        $expiring30[] = $entry;
                    }
                }
                if ($daysRemaining <= 60) {
                    $expiring60Count++;
                    if (count($expiring60) < self::MAX_ALERT_ITEMS) {
                        $expiring60[] = $entry;
                    }
                }
                if ($daysRemaining <= 90) {
                    $expiring90Count++;
                    if (count($expiring90) < self::MAX_ALERT_ITEMS) {
                        $expiring90[] = $entry;
                    }
                }
                if ($daysRemaining <= $days) {
                    $expiringWindowCount++;
                    if (count($expiringWithinWindow) < self::MAX_ALERT_ITEMS) {
                        $expiringWithinWindow[] = $entry;
                    }
                }
            }
        }

        return [
            'summary' => [
                'total_inventory_value' => $totalInventoryValue,
                'low_stock_count' => $lowStockCount,
                'out_of_stock_count' => $outOfStockCount,
                'expired_batches_count' => $expiredCount,
                'expiring_30_count' => $expiring30Count,
                'expiring_60_count' => $expiring60Count,
                'expiring_90_count' => $expiring90Count,
                'expiring_window_count' => $expiringWindowCount,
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
     * @param  \Illuminate\Database\Eloquent\Builder<\Illuminate\Database\Eloquent\Model>  $query
     * @param  list<string>|null  $allowedBranchIds
     */
    private function applyBranchScope(object $query, ?string $branchId, ?array $allowedBranchIds): void
    {
        if ($branchId !== null && trim($branchId) !== '') {
            $query->where('branch_id', $branchId);

            return;
        }

        if ($allowedBranchIds !== null) {
            if ($allowedBranchIds === []) {
                $query->whereRaw('1 = 0');

                return;
            }
            $query->whereIn('branch_id', $allowedBranchIds);
        }
    }
}
