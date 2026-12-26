<?php

namespace App\Services\Purchasing;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Models\Account;
use App\Models\Branch;
use App\Models\ChatterEntry;
use App\Models\Contact;
use App\Models\CostCenter;
use App\Models\Item;
use App\Models\PurchaseBill;
use App\Models\PurchaseBillLine;
use App\Models\PurchaseReturn;
use App\Models\PurchaseReturnLine;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\TreasuryAccount;
use App\Models\User;
use App\Services\Accounting\AccountingBootstrapService;
use App\Services\Accounting\AccountingMetricsService;
use App\Services\Accounting\JournalEngineService;
use App\Services\Operations\InventoryService;
use App\Services\Operations\LineCalculationService;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PurchaseReturnService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly LineCalculationService $calc,
        private readonly InventoryService $inventoryService,
        private readonly AccountingBootstrapService $accountingBootstrap,
        private readonly JournalEngineService $journalEngine,
        private readonly AccountingMetricsService $metricsService,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $payload
     */
    public function createDraft(array $payload, User $actor): PurchaseReturn
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        /** @var PurchaseBill|null $bill */
        $bill = null;
        if (! empty($payload['purchase_bill_id'])) {
            $bill = PurchaseBill::query()->with('lines')->whereKey($payload['purchase_bill_id'])->first();
            if ($bill === null || ! in_array($bill->status, [PurchaseBill::STATUS_POSTED, PurchaseBill::STATUS_PARTIALLY_PAID, PurchaseBill::STATUS_PAID], true)) {
                throw new HttpResponseException(ApiResponse::error(
                    'يمكن إنشاء مرتجع مرتبط فقط بفاتورة مشتريات مرحّلة | Linked purchase bill must be posted.',
                    422
                ));
            }
        }

        $branchId = $this->inventoryService->resolveBranchId($payload['branch_id'] ?? $bill?->branch_id);
        if (! Branch::query()->whereKey($branchId)->exists()) {
            throw new HttpResponseException(ApiResponse::error('Selected branch not found.', 422));
        }

        $contactId = $payload['contact_id'] ?? $bill?->contact_id;
        /** @var Contact|null $supplier */
        $supplier = Contact::query()->whereKey($contactId)->first();
        if ($supplier === null) {
            throw new HttpResponseException(ApiResponse::error('Selected supplier not found.', 422));
        }

        $settlementMode = (string) ($payload['settlement_mode'] ?? PurchaseReturn::SETTLEMENT_PAYABLE_CREDIT);
        if ($settlementMode === PurchaseReturn::SETTLEMENT_TREASURY_REFUND) {
            if (empty($payload['treasury_account_id']) || ! TreasuryAccount::query()->whereKey($payload['treasury_account_id'])->exists()) {
                throw new HttpResponseException(ApiResponse::error(
                    'يجب اختيار الخزينة/البنك عند اختيار استرداد نقدي | Valid treasury_account_id is required for treasury refund.',
                    422
                ));
            }
        }

        if (! empty($payload['cost_center_id']) && ! CostCenter::query()->whereKey($payload['cost_center_id'])->exists()) {
            throw new HttpResponseException(ApiResponse::error('Selected cost center not found.', 422));
        }

        $returnDate = isset($payload['return_date']) ? (string) $payload['return_date'] : now()->toDateString();
        $currency = strtoupper((string) ($payload['currency'] ?? $bill?->currency ?? $tenant->currency ?? 'SAR'));
        $prepared = $this->prepareLines($payload['lines'] ?? [], $bill);

        return DB::connection('pgsql')->transaction(function () use (
            $branchId,
            $supplier,
            $bill,
            $settlementMode,
            $payload,
            $returnDate,
            $currency,
            $prepared,
            $actor
        ): PurchaseReturn {
            $draftNumber = 'DRAFT-PR-'.substr($returnDate, 0, 4).'-'.strtoupper(Str::random(6));

            /** @var PurchaseReturn $return */
            $return = PurchaseReturn::query()->create([
                'branch_id' => $branchId,
                'contact_id' => $supplier->id,
                'purchase_bill_id' => $bill?->id,
                'cost_center_id' => $payload['cost_center_id'] ?? $bill?->cost_center_id,
                'return_number' => $draftNumber,
                'status' => PurchaseReturn::STATUS_DRAFT,
                'settlement_mode' => $settlementMode,
                'treasury_account_id' => $settlementMode === PurchaseReturn::SETTLEMENT_TREASURY_REFUND
                    ? ($payload['treasury_account_id'] ?? null)
                    : null,
                'return_date' => $returnDate,
                'currency' => $currency,
                'subtotal' => $prepared['totals']['subtotal'],
                'taxable_amount' => $prepared['totals']['taxable_amount'],
                'tax_total' => $prepared['totals']['tax_total'],
                'total' => $prepared['totals']['total'],
                'reason' => $payload['reason'] ?? null,
                'notes' => $payload['notes'] ?? null,
                'created_by' => $actor->id,
            ]);

            foreach ($prepared['lines'] as $lineData) {
                PurchaseReturnLine::query()->create(array_merge($lineData, [
                    'purchase_return_id' => $return->id,
                ]));
            }

            return $return->load(['branch', 'contact', 'purchaseBill', 'costCenter', 'treasuryAccount', 'lines.item', 'lines.batch']);
        });
    }

    public function cancelDraft(PurchaseReturn $return, User $actor): PurchaseReturn
    {
        if ($return->status !== PurchaseReturn::STATUS_DRAFT) {
            throw new HttpResponseException(ApiResponse::error('Posted purchase returns cannot be cancelled.', 422));
        }

        $return->update(['status' => PurchaseReturn::STATUS_CANCELLED]);

        ChatterEntry::query()->create([
            'entity_type' => 'purchase_return',
            'entity_id' => $return->id,
            'author_id' => $actor->id,
            'entry_type' => 'system_log',
            'body' => "تم إلغاء مسودة مرتجع المشتريات {$return->return_number}.",
        ]);

        return $return->fresh(['branch', 'contact', 'lines.item']);
    }

    /**
     * Atomically post PurchaseReturn:
     * 1) Re-validates returnable quantities on linked purchase bill lines under lock.
     * 2) Deducts stock via InventoryService (honoring specific batch_id or FEFO) and captures exact WAC outgoing cost.
     * 3) Posts 100% balanced GL journal handling cost_variance = return_taxable - wac_total via 4210 (gain) or 5120 (loss).
     * 4) Reduces linked PurchaseBill balance_due & updates returned_amount when settlement_mode = payable_credit.
     */
    public function post(PurchaseReturn $return, User $actor, ?Request $request = null): PurchaseReturn
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $posted = DB::connection('pgsql')->transaction(function () use ($return, $tenant, $actor, $request): PurchaseReturn {
            /** @var PurchaseReturn $locked */
            $locked = PurchaseReturn::query()
                ->whereKey($return->id)
                ->with(['branch', 'contact', 'treasuryAccount', 'purchaseBill', 'lines.item', 'lines.purchaseBillLine'])
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->status !== PurchaseReturn::STATUS_DRAFT) {
                throw new HttpResponseException(ApiResponse::error(
                    'مرتجع المشتريات مرحّل أو ملغى بالفعل | Purchase return is already posted or cancelled.',
                    422
                ));
            }

            if ($locked->lines->isEmpty() || bccomp((string) $locked->total, '0.0000', 4) <= 0) {
                throw new HttpResponseException(ApiResponse::error('Purchase return must have at least one line with total > 0.', 422));
            }

            DB::connection('pgsql')->select('SELECT pg_advisory_xact_lock(?)', [crc32("pr-seq:{$tenant->id}")]);
            $returnDateStr = $locked->return_date->format('Y-m-d');
            $returnNumber = $this->allocateNextReturnNumber(substr($returnDateStr, 0, 4));

            $wacCostTotal = '0.0000';

            foreach ($locked->lines as $line) {
                /** @var Item $item */
                $item = $line->item;

                // Enforce returnable limit if linked to a purchase bill line
                if ($line->purchase_bill_line_id !== null) {
                    /** @var PurchaseBillLine $billLine */
                    $billLine = PurchaseBillLine::query()
                        ->whereKey($line->purchase_bill_line_id)
                        ->lockForUpdate()
                        ->firstOrFail();

                    $maxReturnable = bcsub((string) $billLine->quantity, (string) $billLine->returned_quantity, 4);
                    if (bccomp((string) $line->quantity, $maxReturnable, 4) > 0) {
                        throw new HttpResponseException(ApiResponse::error(
                            "الكمية المرتجعة ({$line->quantity}) للصنف ({$item->name_ar}) تتجاوز المتبقي القابل للإرجاع ({$maxReturnable}) | Return quantity exceeds returnable quantity ({$maxReturnable}).",
                            422
                        ));
                    }

                    $billLine->update([
                        'returned_quantity' => bcadd((string) $billLine->returned_quantity, (string) $line->quantity, 4),
                    ]);
                }

                $deduction = $this->inventoryService->deductStock(
                    item: $item,
                    quantity: (string) $line->quantity,
                    branchId: $locked->branch_id,
                    movementType: 'purchase_return',
                    specificBatchId: $line->batch_id,
                    referenceType: 'purchase_return',
                    referenceId: $locked->id,
                    notes: "مرتجع مشتريات {$returnNumber}",
                    actor: $actor,
                    request: $request,
                );

                $line->update([
                    'wac_unit_cost' => $deduction['unit_cost'],
                    'wac_total' => $deduction['total_cost'],
                ]);

                $wacCostTotal = bcadd($wacCostTotal, $deduction['total_cost'], 4);
            }

            // Compute exact cost variance = return_taxable - wac_cost_total
            $costVariance = bcsub((string) $locked->taxable_amount, $wacCostTotal, 4);
            $sysAccounts = $this->accountingBootstrap->ensureInventorySystemAccounts($tenant);

            if ($locked->settlement_mode === PurchaseReturn::SETTLEMENT_TREASURY_REFUND) {
                if ($locked->treasuryAccount === null) {
                    throw new HttpResponseException(ApiResponse::error('Treasury account is required for refund.', 422));
                }
                $debitAccountId = $locked->treasuryAccount->account_id;
                $debitDesc = "استرداد نقدي من المورد {$locked->contact?->name_ar} — {$returnNumber}";
            } else {
                $debitAccountId = $locked->contact?->payable_account_id
                    ?: $this->requireSystemAccountId('payable');
                $debitDesc = "تخفيض ذمم المورد {$locked->contact?->name_ar} — {$returnNumber}";
            }

            $journalLines = [];

            // Debit AP (2111) or Treasury = total
            $journalLines[] = [
                'account_id' => $debitAccountId,
                'branch_id' => $locked->branch_id,
                'cost_center_id' => $locked->cost_center_id,
                'description' => $debitDesc,
                'debit' => (string) $locked->total,
                'credit' => '0.0000',
            ];

            // Credit Inventory (1131) = wac_cost_total
            if (bccomp($wacCostTotal, '0.0000', 4) > 0) {
                $journalLines[] = [
                    'account_id' => $sysAccounts['inventory']->id,
                    'branch_id' => $locked->branch_id,
                    'cost_center_id' => $locked->cost_center_id,
                    'description' => "صرف مخزون مرتجع للمورد — {$returnNumber}",
                    'debit' => '0.0000',
                    'credit' => $wacCostTotal,
                ];
            }

            // Credit Input VAT (1140) = tax_total
            if (bccomp((string) $locked->tax_total, '0.0000', 4) > 0) {
                $vatInputAccountId = $this->requireSystemAccountId('vat_input');
                $journalLines[] = [
                    'account_id' => $vatInputAccountId,
                    'branch_id' => $locked->branch_id,
                    'cost_center_id' => $locked->cost_center_id,
                    'description' => "عكس ضريبة المدخلات لمرتجع المشتريات — {$returnNumber}",
                    'debit' => '0.0000',
                    'credit' => (string) $locked->tax_total,
                ];
            }

            // Cost variance balancing line:
            // > 0 (supplier credited MORE than WAC): Credit 4210 Inventory Gain
            // < 0 (supplier credited LESS than WAC): Debit 5120 Inventory Loss
            $varCmp = bccomp($costVariance, '0.0000', 4);
            if ($varCmp > 0) {
                $journalLines[] = [
                    'account_id' => $sysAccounts['gain']->id,
                    'branch_id' => $locked->branch_id,
                    'cost_center_id' => $locked->cost_center_id,
                    'description' => "فارق تكلفة مرتجع مشتريات (ربح) — {$returnNumber}",
                    'debit' => '0.0000',
                    'credit' => $costVariance,
                ];
            } elseif ($varCmp < 0) {
                $journalLines[] = [
                    'account_id' => $sysAccounts['loss']->id,
                    'branch_id' => $locked->branch_id,
                    'cost_center_id' => $locked->cost_center_id,
                    'description' => "فارق تكلفة مرتجع مشتريات (خسارة) — {$returnNumber}",
                    'debit' => substr($costVariance, 1),
                    'credit' => '0.0000',
                ];
            }

            $journal = $this->journalEngine->createAndPost([
                'branch_id' => $locked->branch_id,
                'entry_date' => $returnDateStr,
                'source_type' => 'purchase_return',
                'source_id' => $locked->id,
                'description' => "مرتجع مشتريات رقم {$returnNumber} للمورد {$locked->contact?->name_ar}",
                'reference' => $returnNumber,
                'currency' => $locked->currency,
                'idempotency_key' => "pr-post:{$locked->id}",
                'lines' => $journalLines,
            ], $actor, $request);

            // Finalize PurchaseReturn (activates immutability trigger)
            $locked->update([
                'return_number' => $returnNumber,
                'status' => PurchaseReturn::STATUS_POSTED,
                'wac_cost_total' => $wacCostTotal,
                'cost_variance_amount' => $costVariance,
                'journal_entry_id' => $journal->id,
                'posted_by' => $actor->id,
                'posted_at' => now(),
            ]);

            // Reduce linked PurchaseBill balance_due when payable_credit
            if ($locked->settlement_mode === PurchaseReturn::SETTLEMENT_PAYABLE_CREDIT && $locked->purchase_bill_id !== null) {
                /** @var PurchaseBill $bill */
                $bill = PurchaseBill::query()->whereKey($locked->purchase_bill_id)->lockForUpdate()->firstOrFail();
                $billReturned = bcadd((string) $bill->returned_amount, (string) $locked->total, 4);
                $reduction = bccomp((string) $locked->total, (string) $bill->balance_due, 4) > 0
                    ? (string) $bill->balance_due
                    : (string) $locked->total;
                $newBalanceDue = bcsub((string) $bill->balance_due, $reduction, 4);

                $newStatus = $bill->status;
                if (bccomp($newBalanceDue, '0.0000', 4) === 0) {
                    $newStatus = PurchaseBill::STATUS_PAID;
                } elseif (bccomp((string) $bill->paid_amount, '0.0000', 4) > 0 || bccomp($billReturned, '0.0000', 4) > 0) {
                    $newStatus = PurchaseBill::STATUS_PARTIALLY_PAID;
                }

                $bill->update([
                    'returned_amount' => $billReturned,
                    'balance_due' => $newBalanceDue,
                    'status' => $newStatus,
                ]);

                ChatterEntry::query()->create([
                    'entity_type' => 'purchase_bill',
                    'entity_id' => $bill->id,
                    'author_id' => $actor->id,
                    'entry_type' => 'system_log',
                    'body' => "تم تسجيل مرتجع مشتريات ({$returnNumber}) بمبلغ {$locked->total} {$locked->currency} — المتبقي الجديد: {$newBalanceDue}.",
                    'meta' => ['purchase_return_id' => $locked->id],
                ]);
            }

            ChatterEntry::query()->create([
                'entity_type' => 'purchase_return',
                'entity_id' => $locked->id,
                'author_id' => $actor->id,
                'entry_type' => 'system_log',
                'body' => "تم ترحيل مرتجع المشتريات {$returnNumber} (تكلفة المخزون الخارجة: {$wacCostTotal}، فارق التكلفة: {$costVariance}) وتوليد القيد {$journal->entry_number}.",
                'meta' => ['journal_entry_id' => $journal->id],
            ]);

            $this->auditLogger->record(
                event: 'purchasing.return.posted',
                actor: $actor,
                auditable: $locked,
                newValues: [
                    'return_number' => $returnNumber,
                    'total' => (string) $locked->total,
                    'wac_cost_total' => $wacCostTotal,
                    'cost_variance_amount' => $costVariance,
                    'journal_entry_id' => $journal->id,
                ],
                request: $request,
                tenantId: $tenant->id,
            );

            return $locked->fresh([
                'branch',
                'contact',
                'purchaseBill',
                'costCenter',
                'treasuryAccount',
                'lines.item',
                'lines.batch',
                'journalEntry.lines.account',
            ]);
        });

        $this->metricsService->invalidateCache($tenant->id);

        return $posted;
    }

    /**
     * @param  list<array<string, mixed>>  $rawLines
     * @return array{lines: list<array<string, mixed>>, totals: array<string, string>}
     */
    private function prepareLines(array $rawLines, ?PurchaseBill $bill): array
    {
        if ($rawLines === []) {
            throw new HttpResponseException(ApiResponse::error('At least one return line is required.', 422));
        }

        $itemIds = array_values(array_unique(array_filter(array_map(static fn ($l) => $l['item_id'] ?? null, $rawLines))));
        $items = Item::query()->whereIn('id', $itemIds)->get()->keyBy('id');

        $billLinesById = $bill !== null ? $bill->lines->keyBy('id') : collect();

        $taxIds = array_values(array_unique(array_filter(array_map(static fn ($l) => $l['tax_rate_id'] ?? null, $rawLines))));
        $taxRates = $taxIds !== [] ? TaxRate::query()->whereIn('id', $taxIds)->get()->keyBy('id') : collect();

        $prepared = [];
        $subtotal = '0.0000';
        $taxable = '0.0000';
        $tax = '0.0000';
        $total = '0.0000';

        foreach ($rawLines as $idx => $raw) {
            /** @var PurchaseBillLine|null $billLine */
            $billLine = ! empty($raw['purchase_bill_line_id']) ? $billLinesById->get($raw['purchase_bill_line_id']) : null;
            $itemId = $raw['item_id'] ?? $billLine?->item_id;
            /** @var Item|null $item */
            $item = $items->get($itemId) ?? ($itemId ? Item::query()->find($itemId) : null);

            if ($item === null) {
                throw new HttpResponseException(ApiResponse::error('Return item not found.', 422));
            }

            if ($billLine !== null) {
                $maxRet = bcsub((string) $billLine->quantity, (string) $billLine->returned_quantity, 4);
                $reqQty = $this->calc->roundHalfUp((string) ($raw['quantity'] ?? '0'), 4);
                if (bccomp($reqQty, $maxRet, 4) > 0) {
                    throw new HttpResponseException(ApiResponse::error(
                        "الكمية المرتجعة ({$reqQty}) تتجاوز الكمية القابلة للإرجاع من الفاتورة ({$maxRet}) | Return quantity exceeds bill line remaining returnable quantity.",
                        422
                    ));
                }
            }

            $taxModel = ! empty($raw['tax_rate_id'])
                ? $taxRates->get($raw['tax_rate_id'])
                : ($billLine?->tax_rate_id ? TaxRate::query()->find($billLine->tax_rate_id) : null);

            $rateVal = isset($raw['tax_rate'])
                ? (string) $raw['tax_rate']
                : ($billLine !== null ? (string) $billLine->tax_rate : ($taxModel ? (string) $taxModel->rate : '15.0000'));

            $unitCost = isset($raw['unit_cost'])
                ? (string) $raw['unit_cost']
                : ($billLine !== null
                    ? $this->calc->roundHalfUp(bcdiv((string) $billLine->taxable_amount, (string) $billLine->quantity, 8), 4)
                    : (string) $item->cost_price);

            $calc = $this->calc->calculateLine(
                quantity: (string) ($raw['quantity'] ?? '0'),
                unitPrice: $unitCost,
                discountType: 'none',
                discountValue: '0',
                taxRate: $rateVal,
                taxInclusive: (bool) ($raw['tax_inclusive'] ?? false),
            );

            $subtotal = bcadd($subtotal, $calc['subtotal'], 4);
            $taxable = bcadd($taxable, $calc['taxable_amount'], 4);
            $tax = bcadd($tax, $calc['tax_amount'], 4);
            $total = bcadd($total, $calc['total'], 4);

            $prepared[] = [
                'line_number' => $idx + 1,
                'purchase_bill_line_id' => $billLine?->id,
                'item_id' => $item->id,
                'batch_id' => $raw['batch_id'] ?? $billLine?->batch_id,
                'description' => trim((string) ($raw['description'] ?? $billLine?->description ?? $item->name_ar)),
                'quantity' => $calc['quantity'],
                'unit_cost' => $calc['unit_price'],
                'tax_rate_id' => $taxModel?->id,
                'tax_rate' => $calc['tax_rate'],
                'tax_inclusive' => $calc['tax_inclusive'],
                'taxable_amount' => $calc['taxable_amount'],
                'tax_amount' => $calc['tax_amount'],
                'total' => $calc['total'],
                'wac_unit_cost' => '0.0000',
                'wac_total' => '0.0000',
            ];
        }

        return [
            'lines' => $prepared,
            'totals' => [
                'subtotal' => $subtotal,
                'taxable_amount' => $taxable,
                'tax_total' => $tax,
                'total' => $total,
            ],
        ];
    }

    private function allocateNextReturnNumber(string $year): string
    {
        $prefix = "PR-{$year}-";
        $latest = PurchaseReturn::query()
            ->where('return_number', 'like', $prefix.'%')
            ->orderByDesc('return_number')
            ->value('return_number');

        $next = 1;
        if (is_string($latest) && preg_match('/-(\d+)$/', $latest, $m)) {
            $next = ((int) $m[1]) + 1;
        }

        return sprintf('PR-%s-%04d', $year, $next);
    }

    private function requireSystemAccountId(string $subType): string
    {
        $id = Account::query()
            ->where('sub_type', $subType)
            ->where('is_group', false)
            ->orderBy('code')
            ->value('id');

        if (! is_string($id)) {
            throw new HttpResponseException(ApiResponse::error("Required system account [{$subType}] is missing.", 422));
        }

        return $id;
    }
}
