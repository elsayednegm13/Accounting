<?php

namespace App\Services\Inventory;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Models\Branch;
use App\Models\BranchItemStock;
use App\Models\ChatterEntry;
use App\Models\InventoryMovement;
use App\Models\Item;
use App\Models\ItemBatch;
use App\Models\Stocktake;
use App\Models\StocktakeLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\AccountingBootstrapService;
use App\Services\Accounting\JournalEngineService;
use App\Services\Operations\InventoryService;
use App\Services\Operations\LineCalculationService;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class StocktakeService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly InventoryService $inventoryService,
        private readonly AccountingBootstrapService $accountingBootstrap,
        private readonly JournalEngineService $journalEngine,
        private readonly LineCalculationService $calc,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * Start a new drift-safe branch stocktake capturing exact snapshot quantities at snapshot_taken_at.
     *
     * @param  array<string, mixed>  $payload
     */
    public function startStocktake(array $payload, User $actor, ?Request $request = null): Stocktake
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        $branchId = $this->inventoryService->resolveBranchId($payload['branch_id'] ?? null);

        if (! Branch::query()->whereKey($branchId)->exists()) {
            throw new HttpResponseException(ApiResponse::error('Selected branch not found.', 422));
        }

        $scope = (string) ($payload['scope'] ?? Stocktake::SCOPE_FULL);

        return DB::connection('pgsql')->transaction(function () use ($payload, $branchId, $scope, $tenant, $actor, $request): Stocktake {
            DB::connection('pgsql')->select('SELECT pg_advisory_xact_lock(?)', [crc32("stocktake:{$tenant->id}")]);

            $snapshotAt = now();
            $number = $this->allocateNextNumber($snapshotAt->format('Y'));

            /** @var Stocktake $stocktake */
            $stocktake = Stocktake::query()->create([
                'branch_id' => $branchId,
                'stocktake_number' => $number,
                'scope' => $scope,
                'category_id' => $scope === Stocktake::SCOPE_CATEGORY ? ($payload['category_id'] ?? null) : null,
                'status' => Stocktake::STATUS_IN_PROGRESS,
                'snapshot_taken_at' => $snapshotAt,
                'notes' => $payload['notes'] ?? null,
                'created_by' => $actor->id,
            ]);

            $itemsQuery = Item::query()
                ->where('type', Item::TYPE_PRODUCT)
                ->where('track_inventory', true)
                ->where('is_active', true)
                ->whereIn('item_structure', [Item::STRUCTURE_SIMPLE, Item::STRUCTURE_VARIANT])
                ->orderBy('sku');

            if ($scope === Stocktake::SCOPE_CATEGORY && ! empty($payload['category_id'])) {
                $itemsQuery->where('category_id', $payload['category_id']);
            } elseif ($scope === Stocktake::SCOPE_PARTIAL && ! empty($payload['item_ids']) && is_array($payload['item_ids'])) {
                $itemsQuery->whereIn('id', $payload['item_ids']);
            }

            $items = $itemsQuery->get();
            $branchStocks = BranchItemStock::query()
                ->where('branch_id', $branchId)
                ->whereIn('item_id', $items->pluck('id')->all())
                ->get()
                ->keyBy('item_id');

            foreach ($items as $item) {
                $bStock = $branchStocks->get($item->id);
                $unitCost = $bStock !== null && bccomp((string) $bStock->avg_cost, '0.0000', 4) > 0
                    ? bcadd((string) $bStock->avg_cost, '0', 4)
                    : bcadd((string) $item->cost_price, '0', 4);

                if ($item->track_batch_expiry) {
                    $batches = ItemBatch::query()
                        ->where('branch_id', $branchId)
                        ->where('item_id', $item->id)
                        ->whereIn('status', [ItemBatch::STATUS_ACTIVE, ItemBatch::STATUS_EXPIRED])
                        ->where('quantity_remaining', '>', 0)
                        ->orderBy('expiry_date')
                        ->get();

                    if ($batches->isNotEmpty()) {
                        foreach ($batches as $batch) {
                            $snapQty = bcadd((string) $batch->quantity_remaining, '0', 4);
                            StocktakeLine::query()->create([
                                'stocktake_id' => $stocktake->id,
                                'item_id' => $item->id,
                                'batch_id' => $batch->id,
                                'system_qty_snapshot' => $snapQty,
                                'expected_qty_at_post' => $snapQty,
                                'unit_cost' => $unitCost,
                            ]);
                        }
                        continue;
                    }
                }

                $snapQty = $bStock !== null
                    ? bcadd((string) $bStock->quantity, '0', 4)
                    : '0.0000';

                StocktakeLine::query()->create([
                    'stocktake_id' => $stocktake->id,
                    'item_id' => $item->id,
                    'batch_id' => null,
                    'system_qty_snapshot' => $snapQty,
                    'expected_qty_at_post' => $snapQty,
                    'unit_cost' => $unitCost,
                ]);
            }

            ChatterEntry::query()->create([
                'entity_type' => 'stocktake',
                'entity_id' => $stocktake->id,
                'author_id' => $actor->id,
                'entry_type' => 'system_log',
                'body' => "تم بدء جلسة الجرد المخزني رقم {$number} والتقاط أرصدة بداية الجرد.",
            ]);

            $this->auditLogger->record(
                event: 'inventory.stocktake.started',
                actor: $actor,
                auditable: $stocktake,
                newValues: ['stocktake_number' => $number, 'branch_id' => $branchId, 'scope' => $scope],
                request: $request,
                tenantId: $tenant->id,
            );

            return $this->hydrateLivePreview($stocktake->fresh(['branch', 'category', 'lines.item', 'lines.batch']));
        });
    }

    /**
     * Save progressive physical counts (supports barcode-by-barcode scanning) and recalculate live drift preview.
     *
     * @param  list<array{line_id?: string, item_id?: string, batch_id?: ?string, counted_qty: string|int|float, notes?: ?string}>  $linesPayload
     */
    public function updateCounts(Stocktake $stocktake, array $linesPayload, User $actor): Stocktake
    {
        return DB::connection('pgsql')->transaction(function () use ($stocktake, $linesPayload): Stocktake {
            /** @var Stocktake $locked */
            $locked = Stocktake::query()->whereKey($stocktake->id)->with('lines')->lockForUpdate()->firstOrFail();

            if (! in_array($locked->status, [Stocktake::STATUS_DRAFT, Stocktake::STATUS_IN_PROGRESS], true)) {
                throw new HttpResponseException(ApiResponse::error(
                    'لا يمكن تعديل كميات جرد مرحّل أو ملغى | Finalized stocktakes cannot be modified.',
                    422
                ));
            }

            $linesById = $locked->lines->keyBy('id');

            foreach ($linesPayload as $entry) {
                /** @var StocktakeLine|null $line */
                $line = null;
                if (! empty($entry['line_id'])) {
                    $line = $linesById->get((string) $entry['line_id']);
                } elseif (! empty($entry['item_id'])) {
                    $line = $locked->lines->first(static function (StocktakeLine $l) use ($entry): bool {
                        $batchMatches = array_key_exists('batch_id', $entry)
                            ? $l->batch_id === $entry['batch_id']
                            : true;

                        return $l->item_id === (string) $entry['item_id'] && $batchMatches;
                    });
                }

                if ($line === null) {
                    continue;
                }

                $counted = $this->calc->roundHalfUp((string) $entry['counted_qty'], 4);
                if (bccomp($counted, '0.0000', 4) < 0) {
                    throw new HttpResponseException(ApiResponse::error('Counted quantity cannot be negative.', 422));
                }

                $drift = $this->computeDriftDuringCount($locked, $line);
                $expected = bcadd((string) $line->system_qty_snapshot, $drift, 4);
                $varianceQty = bcsub($counted, $expected, 4);
                $varianceVal = $this->calc->roundHalfUp(bcmul($varianceQty, (string) $line->unit_cost, 8), 4);

                $line->update([
                    'movement_delta_during_count' => $drift,
                    'expected_qty_at_post' => $expected,
                    'counted_qty' => $counted,
                    'variance_qty' => $varianceQty,
                    'variance_value' => $varianceVal,
                    'notes' => array_key_exists('notes', $entry) ? $entry['notes'] : $line->notes,
                ]);
            }

            $countedCount = StocktakeLine::query()
                ->where('stocktake_id', $locked->id)
                ->whereNotNull('counted_qty')
                ->count();

            $locked->update([
                'status' => Stocktake::STATUS_IN_PROGRESS,
                'total_items_counted' => $countedCount,
            ]);

            return $this->hydrateLivePreview($locked->fresh(['branch', 'category', 'lines.item', 'lines.batch']));
        });
    }

    /**
     * Atomically post the stocktake with live drift reconciliation:
     * expected = snapshot + movements_since_snapshot; variance = counted - expected.
     * Posts balanced GL adjustment entries to 5120 (Loss) and/or 4210 (Gain) vs 1131 (Inventory).
     */
    public function postStocktake(Stocktake $stocktake, User $actor, ?Request $request = null): Stocktake
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        return DB::connection('pgsql')->transaction(function () use ($stocktake, $tenant, $actor, $request): Stocktake {
            /** @var Stocktake $locked */
            $locked = Stocktake::query()
                ->whereKey($stocktake->id)
                ->with(['branch', 'lines' => static fn ($q) => $q->orderBy('item_id')])
                ->lockForUpdate()
                ->firstOrFail();

            if (! in_array($locked->status, [Stocktake::STATUS_DRAFT, Stocktake::STATUS_IN_PROGRESS], true)) {
                throw new HttpResponseException(ApiResponse::error(
                    'هذا الجرد مرحّل أو ملغى مسبقاً | Stocktake is already finalized.',
                    422
                ));
            }

            $countedLines = $locked->lines->filter(static fn (StocktakeLine $l): bool => $l->counted_qty !== null);
            if ($countedLines->isEmpty()) {
                throw new HttpResponseException(ApiResponse::error(
                    'يرجى إدخال الكميات الفعلية لصنف واحد على الأقل قبل الاعتماد | Enter counted quantities for at least one item before posting.',
                    422
                ));
            }

            $itemsById = Item::query()->whereIn('id', $countedLines->pluck('item_id')->all())->get()->keyBy('id');

            $totalGainValue = '0.0000';
            $totalLossValue = '0.0000';

            foreach ($countedLines as $line) {
                /** @var Item $item */
                $item = $itemsById->get($line->item_id);
                $branchStock = $this->inventoryService->ensureBranchStock($item, $locked->branch_id, lock: true);

                $drift = $this->computeDriftDuringCount($locked, $line);
                $expected = bcadd((string) $line->system_qty_snapshot, $drift, 4);
                $counted = bcadd((string) $line->counted_qty, '0', 4);
                $varianceQty = bcsub($counted, $expected, 4);

                $unitCost = bccomp((string) $branchStock->avg_cost, '0.0000', 4) > 0
                    ? bcadd((string) $branchStock->avg_cost, '0', 4)
                    : (bccomp((string) $line->unit_cost, '0.0000', 4) > 0
                        ? bcadd((string) $line->unit_cost, '0', 4)
                        : bcadd((string) $item->cost_price, '0', 4));

                $varianceValue = $this->calc->roundHalfUp(bcmul($varianceQty, $unitCost, 8), 4);

                if (bccomp($varianceQty, '0.0000', 4) > 0) {
                    $mv = $this->inventoryService->receiveStock(
                        item: $item,
                        quantity: $varianceQty,
                        unitCost: $unitCost,
                        branchId: $locked->branch_id,
                        movementType: 'stocktake_gain',
                        batchData: $item->track_batch_expiry ? [
                            'batch_id' => $line->batch_id,
                            'batch_number' => $line->batch?->batch_number ?: ('STK-'.$locked->stocktake_number),
                            'expiry_date' => $line->batch?->expiry_date?->toDateString() ?: now()->addYear()->toDateString(),
                        ] : null,
                        referenceType: 'stocktake',
                        referenceId: $locked->id,
                        notes: "زيادة جرد مخزني {$locked->stocktake_number}",
                        actor: $actor,
                        request: $request,
                    );
                    $gainVal = (string) $mv->total_cost;
                    $totalGainValue = bcadd($totalGainValue, $gainVal, 4);
                    $varianceValue = $gainVal;
                } elseif (bccomp($varianceQty, '0.0000', 4) < 0) {
                    $absLossQty = substr($varianceQty, 1);
                    $deduction = $this->inventoryService->deductStock(
                        item: $item,
                        quantity: $absLossQty,
                        branchId: $locked->branch_id,
                        movementType: 'stocktake_loss',
                        specificBatchId: $line->batch_id,
                        referenceType: 'stocktake',
                        referenceId: $locked->id,
                        notes: "عجز جرد مخزني {$locked->stocktake_number}",
                        actor: $actor,
                        forceAllowNegative: true,
                        request: $request,
                    );
                    $lossVal = $deduction['total_cost'];
                    $totalLossValue = bcadd($totalLossValue, $lossVal, 4);
                    $varianceValue = '-'.$lossVal;
                }

                $line->update([
                    'movement_delta_during_count' => $drift,
                    'expected_qty_at_post' => $expected,
                    'variance_qty' => $varianceQty,
                    'unit_cost' => $unitCost,
                    'variance_value' => $varianceValue,
                ]);
            }

            $netVarianceValue = bcsub($totalGainValue, $totalLossValue, 4);
            $journalId = null;

            if (bccomp($totalGainValue, '0.0000', 4) > 0 || bccomp($totalLossValue, '0.0000', 4) > 0) {
                $accounts = $this->accountingBootstrap->ensureInventorySystemAccounts($tenant);
                $journalLines = [];

                if (bccomp($totalLossValue, '0.0000', 4) > 0) {
                    $journalLines[] = [
                        'account_id' => $accounts['loss']->id,
                        'branch_id' => $locked->branch_id,
                        'description' => "خسائر وعجز الجرد المخزني — {$locked->stocktake_number}",
                        'debit' => $totalLossValue,
                        'credit' => '0.0000',
                    ];
                    $journalLines[] = [
                        'account_id' => $accounts['inventory']->id,
                        'branch_id' => $locked->branch_id,
                        'description' => "تخفيض المخزون بعجز الجرد — {$locked->stocktake_number}",
                        'debit' => '0.0000',
                        'credit' => $totalLossValue,
                    ];
                }

                if (bccomp($totalGainValue, '0.0000', 4) > 0) {
                    $journalLines[] = [
                        'account_id' => $accounts['inventory']->id,
                        'branch_id' => $locked->branch_id,
                        'description' => "إضافة زيادة الجرد للمخزون — {$locked->stocktake_number}",
                        'debit' => $totalGainValue,
                        'credit' => '0.0000',
                    ];
                    $journalLines[] = [
                        'account_id' => $accounts['gain']->id,
                        'branch_id' => $locked->branch_id,
                        'description' => "فروق وزيادة الجرد المخزني — {$locked->stocktake_number}",
                        'debit' => '0.0000',
                        'credit' => $totalGainValue,
                    ];
                }

                $journal = $this->journalEngine->createAndPost([
                    'branch_id' => $locked->branch_id,
                    'entry_date' => now()->toDateString(),
                    'source_type' => 'stocktake',
                    'source_id' => $locked->id,
                    'description' => "قيد تسوية الجرد المخزني رقم {$locked->stocktake_number} — {$locked->branch->name_ar}",
                    'reference' => $locked->stocktake_number,
                    'idempotency_key' => "stk-post-{$locked->id}",
                    'lines' => $journalLines,
                ], $actor, $request);

                $journalId = $journal->id;
            }

            $locked->update([
                'status' => Stocktake::STATUS_POSTED,
                'posted_at' => now(),
                'posted_by' => $actor->id,
                'total_items_counted' => $countedLines->count(),
                'total_gain_value' => $totalGainValue,
                'total_loss_value' => $totalLossValue,
                'net_variance_value' => $netVarianceValue,
                'adjustment_journal_entry_id' => $journalId,
            ]);

            ChatterEntry::query()->create([
                'entity_type' => 'stocktake',
                'entity_id' => $locked->id,
                'author_id' => $actor->id,
                'entry_type' => 'system_log',
                'body' => "تم اعتماد الجرد المخزني ({$locked->stocktake_number}) وترحيل التسويات بنجاح (صافي الفارق: {$netVarianceValue}).",
                'meta' => ['adjustment_journal_entry_id' => $journalId],
            ]);

            $this->auditLogger->record(
                event: 'inventory.stocktake.posted',
                actor: $actor,
                auditable: $locked,
                newValues: [
                    'stocktake_number' => $locked->stocktake_number,
                    'total_gain_value' => $totalGainValue,
                    'total_loss_value' => $totalLossValue,
                    'net_variance_value' => $netVarianceValue,
                    'adjustment_journal_entry_id' => $journalId,
                ],
                request: $request,
                tenantId: $tenant->id,
            );

            return $locked->fresh(['branch', 'category', 'lines.item', 'lines.batch', 'adjustmentJournal']);
        });
    }

    /**
     * Refresh in-flight movement deltas for an open stocktake so the UI shows real-time expected quantities.
     */
    public function hydrateLivePreview(Stocktake $stocktake): Stocktake
    {
        if (! in_array($stocktake->status, [Stocktake::STATUS_DRAFT, Stocktake::STATUS_IN_PROGRESS], true)) {
            return $stocktake;
        }

        foreach ($stocktake->lines as $line) {
            $drift = $this->computeDriftDuringCount($stocktake, $line);
            $expected = bcadd((string) $line->system_qty_snapshot, $drift, 4);
            $line->setAttribute('movement_delta_during_count', $drift);
            $line->setAttribute('expected_qty_at_post', $expected);
            if ($line->counted_qty !== null) {
                $varQty = bcsub((string) $line->counted_qty, $expected, 4);
                $line->setAttribute('variance_qty', $varQty);
                $line->setAttribute('variance_value', $this->calc->roundHalfUp(bcmul($varQty, (string) $line->unit_cost, 8), 4));
            }
        }

        return $stocktake;
    }

    private function computeDriftDuringCount(Stocktake $stocktake, StocktakeLine $line): string
    {
        if ($line->batch_id !== null) {
            $currentQty = ItemBatch::query()
                ->whereKey($line->batch_id)
                ->value('quantity_remaining');
        } else {
            $currentQty = BranchItemStock::query()
                ->where('branch_id', $stocktake->branch_id)
                ->where('item_id', $line->item_id)
                ->value('quantity');
        }

        $current = bcadd((string) ($currentQty ?? '0'), '0', 4);
        $snapshot = bcadd((string) $line->system_qty_snapshot, '0', 4);

        return bcsub($current, $snapshot, 4);
    }

    private function allocateNextNumber(string $year): string
    {
        $prefix = "STK-{$year}-";
        $latest = Stocktake::query()
            ->where('stocktake_number', 'like', "{$prefix}%")
            ->orderByDesc('stocktake_number')
            ->value('stocktake_number');

        $seq = 1;
        if (is_string($latest) && preg_match('/-(\d+)$/', $latest, $m) === 1) {
            $seq = ((int) $m[1]) + 1;
        }

        return sprintf('%s%04d', $prefix, $seq);
    }
}
