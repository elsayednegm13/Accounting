<?php

namespace App\Services\Inventory;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Models\Branch;
use App\Models\ChatterEntry;
use App\Models\Item;
use App\Models\JournalEntry;
use App\Models\StockTransfer;
use App\Models\StockTransferLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\AccountingBootstrapService;
use App\Services\Accounting\JournalEngineService;
use App\Services\Operations\InventoryService;
use App\Services\Operations\LineCalculationService;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class StockTransferService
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
     * Create a branch-to-branch stock transfer (either two-step draft or instant ship+receive).
     *
     * @param  array<string, mixed>  $payload
     */
    public function create(array $payload, User $actor, ?Request $request = null): StockTransfer
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $fromBranchId = (string) $payload['from_branch_id'];
        $toBranchId = (string) $payload['to_branch_id'];
        if ($fromBranchId === $toBranchId) {
            throw new HttpResponseException(ApiResponse::error(
                'لا يمكن التحويل من الفرع إلى نفسه | Source and destination branches must be different.',
                422
            ));
        }

        if (! Branch::query()->whereKey($fromBranchId)->exists() || ! Branch::query()->whereKey($toBranchId)->exists()) {
            throw new HttpResponseException(ApiResponse::error('Selected branch not found in this company.', 422));
        }

        $mode = (string) ($payload['transfer_mode'] ?? StockTransfer::MODE_TWO_STEP);
        $autoExecute = array_key_exists('auto_execute', $payload)
            ? (bool) $payload['auto_execute']
            : ($mode === StockTransfer::MODE_INSTANT);

        return DB::connection('pgsql')->transaction(function () use (
            $payload,
            $fromBranchId,
            $toBranchId,
            $mode,
            $autoExecute,
            $tenant,
            $actor,
            $request
        ): StockTransfer {
            DB::connection('pgsql')->select('SELECT pg_advisory_xact_lock(?)', [crc32("stock-transfer:{$tenant->id}")]);

            $transferDate = isset($payload['transfer_date'])
                ? now()->parse((string) $payload['transfer_date'])->toDateString()
                : now()->toDateString();
            $year = substr($transferDate, 0, 4);
            $transferNumber = $this->allocateNextNumber($year);

            /** @var StockTransfer $transfer */
            $transfer = StockTransfer::query()->create([
                'transfer_number' => $transferNumber,
                'from_branch_id' => $fromBranchId,
                'to_branch_id' => $toBranchId,
                'transfer_mode' => $mode,
                'status' => StockTransfer::STATUS_DRAFT,
                'transfer_date' => $transferDate,
                'notes' => $payload['notes'] ?? null,
                'created_by' => $actor->id,
            ]);

            $rawLines = is_array($payload['lines'] ?? null) ? $payload['lines'] : [];
            if ($rawLines === []) {
                throw new HttpResponseException(ApiResponse::error('At least one transfer item is required.', 422));
            }

            foreach ($rawLines as $idx => $line) {
                /** @var Item|null $item */
                $item = Item::query()->whereKey($line['item_id'])->first();
                if ($item === null || ! $item->track_inventory || $item->type !== Item::TYPE_PRODUCT) {
                    throw new HttpResponseException(ApiResponse::error(
                        'جميع الأصناف في التحويل يجب أن تكون منتجات مفعّل لها تتبع المخزون | All transfer items must be inventory-tracked products.',
                        422
                    ));
                }

                $qty = $this->calc->roundHalfUp((string) $line['quantity'], 4);
                if (bccomp($qty, '0.0000', 4) <= 0) {
                    throw new HttpResponseException(ApiResponse::error('Transfer line quantity must be greater than zero.', 422));
                }

                StockTransferLine::query()->create([
                    'stock_transfer_id' => $transfer->id,
                    'line_number' => $idx + 1,
                    'item_id' => $item->id,
                    'source_batch_id' => $line['source_batch_id'] ?? null,
                    'quantity_shipped' => $qty,
                    'quantity_received' => '0.0000',
                    'notes' => $line['notes'] ?? null,
                ]);
            }

            ChatterEntry::query()->create([
                'entity_type' => 'stock_transfer',
                'entity_id' => $transfer->id,
                'author_id' => $actor->id,
                'entry_type' => 'system_log',
                'body' => "تم إنشاء إذن تحويل مخزني رقم {$transferNumber}.",
                'meta' => ['transfer_mode' => $mode],
            ]);

            if ($mode === StockTransfer::MODE_INSTANT && $autoExecute) {
                return $this->executeInstantTransfer($transfer, $actor, $request);
            }

            return $transfer->fresh(['fromBranch', 'toBranch', 'lines.item', 'lines.sourceBatch']);
        });
    }

    /**
     * Step 1 of Two-Step Transfer: deduct from source branch and post Debit 1132 (In-Transit) / Credit 1131 (Inventory).
     */
    public function ship(StockTransfer $transfer, User $actor, ?Request $request = null): StockTransfer
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        return DB::connection('pgsql')->transaction(function () use ($transfer, $tenant, $actor, $request): StockTransfer {
            /** @var StockTransfer $locked */
            $locked = StockTransfer::query()
                ->whereKey($transfer->id)
                ->with(['fromBranch', 'toBranch', 'lines' => static fn ($q) => $q->orderBy('item_id')])
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->status !== StockTransfer::STATUS_DRAFT) {
                throw new HttpResponseException(ApiResponse::error(
                    'يمكن شحن التحويل في حالة المسودة فقط | Only draft transfers can be shipped.',
                    422
                ));
            }

            if ($locked->transfer_mode === StockTransfer::MODE_INSTANT) {
                return $this->executeInstantTransfer($locked, $actor, $request);
            }

            $totalTransferCost = '0.0000';
            $itemsById = Item::query()->whereIn('id', $locked->lines->pluck('item_id')->all())->get()->keyBy('id');

            foreach ($locked->lines as $line) {
                /** @var Item $item */
                $item = $itemsById->get($line->item_id);
                $deduction = $this->inventoryService->deductStock(
                    item: $item,
                    quantity: (string) $line->quantity_shipped,
                    branchId: $locked->from_branch_id,
                    movementType: 'transfer_out',
                    specificBatchId: $line->source_batch_id,
                    referenceType: 'stock_transfer',
                    referenceId: $locked->id,
                    notes: "شحن تحويل مخزني {$locked->transfer_number}",
                    actor: $actor,
                    request: $request,
                );

                $firstAlloc = $deduction['batch_allocations'][0] ?? null;
                $line->update([
                    'source_batch_id' => $firstAlloc['batch_id'] ?? $line->source_batch_id,
                    'batch_number' => $firstAlloc['batch_number'] ?? null,
                    'expiry_date' => $firstAlloc['expiry_date'] ?? null,
                    'unit_cost' => $deduction['unit_cost'],
                    'total_cost' => $deduction['total_cost'],
                ]);

                $totalTransferCost = bcadd($totalTransferCost, $deduction['total_cost'], 4);
            }

            $shippingJournalId = null;
            if (bccomp($totalTransferCost, '0.0000', 4) > 0) {
                $accounts = $this->accountingBootstrap->ensureInventorySystemAccounts($tenant);
                $journal = $this->journalEngine->createAndPost([
                    'branch_id' => $locked->from_branch_id,
                    'entry_date' => $locked->transfer_date->toDateString(),
                    'source_type' => 'stock_transfer',
                    'source_id' => $locked->id,
                    'description' => "شحن تحويل مخزني {$locked->transfer_number} من {$locked->fromBranch->name_ar} إلى {$locked->toBranch->name_ar}",
                    'reference' => $locked->transfer_number,
                    'idempotency_key' => "trf-ship-{$locked->id}",
                    'lines' => [
                        [
                            'account_id' => $accounts['in_transit']->id,
                            'branch_id' => $locked->from_branch_id,
                            'description' => "بضاعة في الطريق — {$locked->transfer_number}",
                            'debit' => $totalTransferCost,
                            'credit' => '0.0000',
                        ],
                        [
                            'account_id' => $accounts['inventory']->id,
                            'branch_id' => $locked->from_branch_id,
                            'description' => "صرف مخزون للتحويل — {$locked->transfer_number}",
                            'debit' => '0.0000',
                            'credit' => $totalTransferCost,
                        ],
                    ],
                ], $actor, $request);
                $shippingJournalId = $journal->id;
            }

            $locked->update([
                'status' => StockTransfer::STATUS_IN_TRANSIT,
                'shipped_at' => now(),
                'shipped_by' => $actor->id,
                'total_cost' => $totalTransferCost,
                'shipping_journal_entry_id' => $shippingJournalId,
            ]);

            ChatterEntry::query()->create([
                'entity_type' => 'stock_transfer',
                'entity_id' => $locked->id,
                'author_id' => $actor->id,
                'entry_type' => 'system_log',
                'body' => "تم شحن البضاعة ({$locked->transfer_number}) وإثباتها في حساب البضاعة في الطريق بقيمة {$totalTransferCost}.",
                'meta' => ['shipping_journal_entry_id' => $shippingJournalId],
            ]);

            $this->auditLogger->record(
                event: 'inventory.stock_transfer.shipped',
                actor: $actor,
                auditable: $locked,
                newValues: ['transfer_number' => $locked->transfer_number, 'total_cost' => $totalTransferCost],
                request: $request,
                tenantId: $tenant->id,
            );

            return $locked->fresh(['fromBranch', 'toBranch', 'lines.item', 'shippingJournal']);
        });
    }

    /**
     * Step 2 of Two-Step Transfer: receive into destination branch with same batch & cost,
     * and clear 1132 (In-Transit) -> 1131 (Inventory).
     */
    public function receive(StockTransfer $transfer, User $actor, ?Request $request = null): StockTransfer
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        return DB::connection('pgsql')->transaction(function () use ($transfer, $tenant, $actor, $request): StockTransfer {
            /** @var StockTransfer $locked */
            $locked = StockTransfer::query()
                ->whereKey($transfer->id)
                ->with(['fromBranch', 'toBranch', 'lines' => static fn ($q) => $q->orderBy('item_id')])
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->status !== StockTransfer::STATUS_IN_TRANSIT) {
                throw new HttpResponseException(ApiResponse::error(
                    'يمكن استلام التحويل فقط عندما يكون في حالة بضاعة في الطريق | Only in-transit transfers can be received.',
                    422
                ));
            }

            $totalReceivedCost = '0.0000';
            $itemsById = Item::query()->whereIn('id', $locked->lines->pluck('item_id')->all())->get()->keyBy('id');

            foreach ($locked->lines as $line) {
                /** @var Item $item */
                $item = $itemsById->get($line->item_id);
                $qtyToReceive = (string) $line->quantity_shipped;

                $this->inventoryService->receiveStock(
                    item: $item,
                    quantity: $qtyToReceive,
                    unitCost: (string) $line->unit_cost,
                    branchId: $locked->to_branch_id,
                    movementType: 'transfer_in',
                    batchData: ($item->track_batch_expiry || ! empty($line->batch_number)) ? [
                        'batch_number' => $line->batch_number ?: ('TRF-'.$locked->transfer_number),
                        'expiry_date' => $line->expiry_date?->toDateString(),
                        'allow_missing_expiry' => $line->expiry_date === null,
                    ] : null,
                    referenceType: 'stock_transfer',
                    referenceId: $locked->id,
                    notes: "استلام تحويل مخزني {$locked->transfer_number}",
                    actor: $actor,
                    request: $request,
                );

                $line->update(['quantity_received' => $qtyToReceive]);
                $totalReceivedCost = bcadd($totalReceivedCost, (string) $line->total_cost, 4);
            }

            $receivingJournalId = null;
            if (bccomp($totalReceivedCost, '0.0000', 4) > 0) {
                $accounts = $this->accountingBootstrap->ensureInventorySystemAccounts($tenant);
                $journal = $this->journalEngine->createAndPost([
                    'branch_id' => $locked->to_branch_id,
                    'entry_date' => now()->toDateString(),
                    'source_type' => 'stock_transfer',
                    'source_id' => $locked->id,
                    'description' => "استلام تحويل مخزني {$locked->transfer_number} في {$locked->toBranch->name_ar}",
                    'reference' => $locked->transfer_number,
                    'idempotency_key' => "trf-recv-{$locked->id}",
                    'lines' => [
                        [
                            'account_id' => $accounts['inventory']->id,
                            'branch_id' => $locked->to_branch_id,
                            'description' => "إضافة مخزون مستلم — {$locked->transfer_number}",
                            'debit' => $totalReceivedCost,
                            'credit' => '0.0000',
                        ],
                        [
                            'account_id' => $accounts['in_transit']->id,
                            'branch_id' => $locked->from_branch_id,
                            'description' => "إقفال بضاعة في الطريق — {$locked->transfer_number}",
                            'debit' => '0.0000',
                            'credit' => $totalReceivedCost,
                        ],
                    ],
                ], $actor, $request);
                $receivingJournalId = $journal->id;
            }

            $locked->update([
                'status' => StockTransfer::STATUS_RECEIVED,
                'received_at' => now(),
                'received_by' => $actor->id,
                'receiving_journal_entry_id' => $receivingJournalId,
            ]);

            ChatterEntry::query()->create([
                'entity_type' => 'stock_transfer',
                'entity_id' => $locked->id,
                'author_id' => $actor->id,
                'entry_type' => 'system_log',
                'body' => "تم استلام البضاعة في {$locked->toBranch->name_ar} وإقفال حساب البضاعة في الطريق.",
                'meta' => ['receiving_journal_entry_id' => $receivingJournalId],
            ]);

            $this->auditLogger->record(
                event: 'inventory.stock_transfer.received',
                actor: $actor,
                auditable: $locked,
                newValues: ['transfer_number' => $locked->transfer_number, 'total_cost' => $totalReceivedCost],
                request: $request,
                tenantId: $tenant->id,
            );

            return $locked->fresh(['fromBranch', 'toBranch', 'lines.item', 'shippingJournal', 'receivingJournal']);
        });
    }

    /**
     * Instant Mode: deduct from source, receive into destination, and post direct branch-to-branch journal atomically.
     */
    public function executeInstantTransfer(StockTransfer $transfer, User $actor, ?Request $request = null): StockTransfer
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        return DB::connection('pgsql')->transaction(function () use ($transfer, $tenant, $actor, $request): StockTransfer {
            /** @var StockTransfer $locked */
            $locked = StockTransfer::query()
                ->whereKey($transfer->id)
                ->with(['fromBranch', 'toBranch', 'lines' => static fn ($q) => $q->orderBy('item_id')])
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->status !== StockTransfer::STATUS_DRAFT) {
                throw new HttpResponseException(ApiResponse::error('Only draft transfers can be executed.', 422));
            }

            $totalTransferCost = '0.0000';
            $itemsById = Item::query()->whereIn('id', $locked->lines->pluck('item_id')->all())->get()->keyBy('id');

            foreach ($locked->lines as $line) {
                /** @var Item $item */
                $item = $itemsById->get($line->item_id);
                $qty = (string) $line->quantity_shipped;

                $deduction = $this->inventoryService->deductStock(
                    item: $item,
                    quantity: $qty,
                    branchId: $locked->from_branch_id,
                    movementType: 'transfer_out',
                    specificBatchId: $line->source_batch_id,
                    referenceType: 'stock_transfer',
                    referenceId: $locked->id,
                    notes: "تحويل فوري صادر {$locked->transfer_number}",
                    actor: $actor,
                    request: $request,
                );

                $firstAlloc = $deduction['batch_allocations'][0] ?? null;

                foreach ($deduction['batch_allocations'] as $alloc) {
                    $this->inventoryService->receiveStock(
                        item: $item,
                        quantity: $alloc['quantity'],
                        unitCost: $alloc['unit_cost'],
                        branchId: $locked->to_branch_id,
                        movementType: 'transfer_in',
                        batchData: ($item->track_batch_expiry || ! empty($alloc['batch_number'])) ? [
                            'batch_number' => $alloc['batch_number'] ?: ('TRF-'.$locked->transfer_number),
                            'expiry_date' => $alloc['expiry_date'],
                            'allow_missing_expiry' => $alloc['expiry_date'] === null,
                        ] : null,
                        referenceType: 'stock_transfer',
                        referenceId: $locked->id,
                        notes: "تحويل فوري وارد {$locked->transfer_number}",
                        actor: $actor,
                        request: $request,
                    );
                }

                $line->update([
                    'source_batch_id' => $firstAlloc['batch_id'] ?? $line->source_batch_id,
                    'batch_number' => $firstAlloc['batch_number'] ?? null,
                    'expiry_date' => $firstAlloc['expiry_date'] ?? null,
                    'quantity_received' => $qty,
                    'unit_cost' => $deduction['unit_cost'],
                    'total_cost' => $deduction['total_cost'],
                ]);

                $totalTransferCost = bcadd($totalTransferCost, $deduction['total_cost'], 4);
            }

            $journalId = null;
            if (bccomp($totalTransferCost, '0.0000', 4) > 0) {
                $accounts = $this->accountingBootstrap->ensureInventorySystemAccounts($tenant);
                $journal = $this->journalEngine->createAndPost([
                    'branch_id' => $locked->to_branch_id,
                    'entry_date' => $locked->transfer_date->toDateString(),
                    'source_type' => 'stock_transfer',
                    'source_id' => $locked->id,
                    'description' => "تحويل واستلام فوري {$locked->transfer_number} من {$locked->fromBranch->name_ar} إلى {$locked->toBranch->name_ar}",
                    'reference' => $locked->transfer_number,
                    'idempotency_key' => "trf-inst-{$locked->id}",
                    'lines' => [
                        [
                            'account_id' => $accounts['inventory']->id,
                            'branch_id' => $locked->to_branch_id,
                            'description' => "استلام فوري في {$locked->toBranch->name_ar} — {$locked->transfer_number}",
                            'debit' => $totalTransferCost,
                            'credit' => '0.0000',
                        ],
                        [
                            'account_id' => $accounts['inventory']->id,
                            'branch_id' => $locked->from_branch_id,
                            'description' => "صرف فوري من {$locked->fromBranch->name_ar} — {$locked->transfer_number}",
                            'debit' => '0.0000',
                            'credit' => $totalTransferCost,
                        ],
                    ],
                ], $actor, $request);
                $journalId = $journal->id;
            }

            $now = now();
            $locked->update([
                'status' => StockTransfer::STATUS_RECEIVED,
                'shipped_at' => $now,
                'shipped_by' => $actor->id,
                'received_at' => $now,
                'received_by' => $actor->id,
                'total_cost' => $totalTransferCost,
                'shipping_journal_entry_id' => $journalId,
                'receiving_journal_entry_id' => $journalId,
            ]);

            ChatterEntry::query()->create([
                'entity_type' => 'stock_transfer',
                'entity_id' => $locked->id,
                'author_id' => $actor->id,
                'entry_type' => 'system_log',
                'body' => "تم تنفيذ التحويل والاستلام الفوري ({$locked->transfer_number}) بنجاح بقيمة {$totalTransferCost}.",
                'meta' => ['journal_entry_id' => $journalId],
            ]);

            return $locked->fresh(['fromBranch', 'toBranch', 'lines.item', 'shippingJournal', 'receivingJournal']);
        });
    }

    /**
     * Cancel a draft transfer, or cleanly unwind an in-transit transfer (restoring source stock & reversing shipping journal).
     */
    public function cancel(StockTransfer $transfer, User $actor, ?Request $request = null): StockTransfer
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        return DB::connection('pgsql')->transaction(function () use ($transfer, $tenant, $actor, $request): StockTransfer {
            /** @var StockTransfer $locked */
            $locked = StockTransfer::query()
                ->whereKey($transfer->id)
                ->with(['fromBranch', 'toBranch', 'lines'])
                ->lockForUpdate()
                ->firstOrFail();

            if (! in_array($locked->status, [StockTransfer::STATUS_DRAFT, StockTransfer::STATUS_IN_TRANSIT], true)) {
                throw new HttpResponseException(ApiResponse::error(
                    'لا يمكن إلغاء تحويل مستلم أو ملغى مسبقاً | Finalized transfers cannot be cancelled.',
                    422
                ));
            }

            if ($locked->status === StockTransfer::STATUS_IN_TRANSIT) {
                $itemsById = Item::query()->whereIn('id', $locked->lines->pluck('item_id')->all())->get()->keyBy('id');

                foreach ($locked->lines as $line) {
                    /** @var Item $item */
                    $item = $itemsById->get($line->item_id);
                    $this->inventoryService->receiveStock(
                        item: $item,
                        quantity: (string) $line->quantity_shipped,
                        unitCost: (string) $line->unit_cost,
                        branchId: $locked->from_branch_id,
                        movementType: 'transfer_in',
                        batchData: ($item->track_batch_expiry || ! empty($line->batch_number)) ? [
                            'batch_id' => $line->source_batch_id,
                            'batch_number' => $line->batch_number,
                            'expiry_date' => $line->expiry_date?->toDateString(),
                            'allow_missing_expiry' => true,
                        ] : null,
                        referenceType: 'stock_transfer',
                        referenceId: $locked->id,
                        notes: "إرجاع بضاعة بسبب إلغاء التحويل {$locked->transfer_number}",
                        actor: $actor,
                        request: $request,
                    );
                }

                if ($locked->shipping_journal_entry_id !== null) {
                    $shippingJournal = JournalEntry::query()->find($locked->shipping_journal_entry_id);
                    if ($shippingJournal !== null && $shippingJournal->status === JournalEntry::STATUS_POSTED) {
                        $this->journalEngine->reverse(
                            entry: $shippingJournal,
                            reversalDate: now()->toDateString(),
                            reason: "إلغاء التحويل المخزني {$locked->transfer_number}",
                            actor: $actor,
                            request: $request,
                        );
                    }
                }
            }

            $locked->update(['status' => StockTransfer::STATUS_CANCELLED]);

            ChatterEntry::query()->create([
                'entity_type' => 'stock_transfer',
                'entity_id' => $locked->id,
                'author_id' => $actor->id,
                'entry_type' => 'system_log',
                'body' => "تم إلغاء إذن التحويل المخزني {$locked->transfer_number}.",
            ]);

            $this->auditLogger->record(
                event: 'inventory.stock_transfer.cancelled',
                actor: $actor,
                auditable: $locked,
                newValues: ['transfer_number' => $locked->transfer_number],
                request: $request,
                tenantId: $tenant->id,
            );

            return $locked->fresh(['fromBranch', 'toBranch', 'lines.item']);
        });
    }

    private function allocateNextNumber(string $year): string
    {
        $prefix = "TRF-{$year}-";
        $latest = StockTransfer::query()
            ->where('transfer_number', 'like', "{$prefix}%")
            ->orderByDesc('transfer_number')
            ->value('transfer_number');

        $seq = 1;
        if (is_string($latest) && preg_match('/-(\d+)$/', $latest, $m) === 1) {
            $seq = ((int) $m[1]) + 1;
        }

        return sprintf('%s%04d', $prefix, $seq);
    }
}
