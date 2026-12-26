<?php

namespace App\Services\Purchasing;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Models\Account;
use App\Models\Branch;
use App\Models\ChatterEntry;
use App\Models\CompanyPartner;
use App\Models\Contact;
use App\Models\CostCenter;
use App\Models\Item;
use App\Models\PurchaseBill;
use App\Models\PurchaseBillLine;
use App\Models\PurchaseOrder;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\TreasuryAccount;
use App\Models\User;
use App\Services\Accounting\AccountingBootstrapService;
use App\Services\Accounting\AccountingMetricsService;
use App\Services\Accounting\JournalEngineService;
use App\Services\Operations\InventoryService;
use App\Services\Operations\LineCalculationService;
use Carbon\CarbonImmutable;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PurchaseBillService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly LineCalculationService $calc,
        private readonly InventoryService $inventoryService,
        private readonly AccountingBootstrapService $accountingBootstrap,
        private readonly JournalEngineService $journalEngine,
        private readonly AccountingMetricsService $metricsService,
        private readonly PurchaseOrderService $purchaseOrderService,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $payload
     */
    public function createDraft(array $payload, User $actor): PurchaseBill
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $idempotencyKey = isset($payload['idempotency_key']) && trim((string) $payload['idempotency_key']) !== ''
            ? trim((string) $payload['idempotency_key'])
            : null;

        if ($idempotencyKey !== null) {
            $existing = PurchaseBill::query()
                ->where('idempotency_key', $idempotencyKey)
                ->with(['branch', 'contact', 'costCenter', 'purchaseOrder', 'lines.item', 'lines.batch', 'journalEntry'])
                ->first();
            if ($existing !== null) {
                return $existing;
            }
        }

        $branchId = $this->inventoryService->resolveBranchId($payload['branch_id'] ?? null);
        if (! Branch::query()->whereKey($branchId)->exists()) {
            throw new HttpResponseException(ApiResponse::error('Selected branch not found.', 422));
        }

        /** @var Contact|null $supplier */
        $supplier = Contact::query()->whereKey($payload['contact_id'])->first();
        if ($supplier === null) {
            throw new HttpResponseException(ApiResponse::error('Selected supplier not found.', 422));
        }

        $paymentSource = (string) ($payload['payment_source'] ?? PurchaseBill::SOURCE_PAYABLE);
        $this->validatePaymentSourceReferences($paymentSource, $payload);

        if (! empty($payload['cost_center_id']) && ! CostCenter::query()->whereKey($payload['cost_center_id'])->exists()) {
            throw new HttpResponseException(ApiResponse::error('Selected cost center not found.', 422));
        }

        if (! empty($payload['purchase_order_id']) && ! PurchaseOrder::query()->whereKey($payload['purchase_order_id'])->exists()) {
            throw new HttpResponseException(ApiResponse::error('Selected purchase order not found.', 422));
        }

        $billDate = isset($payload['bill_date']) ? (string) $payload['bill_date'] : now()->toDateString();
        $dueDate = ! empty($payload['due_date'])
            ? (string) $payload['due_date']
            : CarbonImmutable::parse($billDate)->addDays(max(0, (int) $supplier->payment_terms_days))->toDateString();
        $currency = strtoupper((string) ($payload['currency'] ?? $tenant->currency ?? 'SAR'));
        $prepared = $this->prepareLines($payload['lines'] ?? []);

        return DB::connection('pgsql')->transaction(function () use (
            $branchId,
            $supplier,
            $paymentSource,
            $payload,
            $billDate,
            $dueDate,
            $currency,
            $prepared,
            $idempotencyKey,
            $actor
        ): PurchaseBill {
            $draftNumber = 'DRAFT-PB-'.substr($billDate, 0, 4).'-'.strtoupper(Str::random(6));

            /** @var PurchaseBill $bill */
            $bill = PurchaseBill::query()->create([
                'branch_id' => $branchId,
                'contact_id' => $supplier->id,
                'purchase_order_id' => $payload['purchase_order_id'] ?? null,
                'cost_center_id' => $payload['cost_center_id'] ?? null,
                'bill_number' => $draftNumber,
                'supplier_invoice_number' => $payload['supplier_invoice_number'] ?? null,
                'status' => PurchaseBill::STATUS_DRAFT,
                'payment_source' => $paymentSource,
                'treasury_account_id' => $paymentSource === PurchaseBill::SOURCE_TREASURY ? ($payload['treasury_account_id'] ?? null) : null,
                'partner_id' => $paymentSource === PurchaseBill::SOURCE_PARTNER ? ($payload['partner_id'] ?? null) : null,
                'bill_date' => $billDate,
                'due_date' => $dueDate,
                'currency' => $currency,
                'subtotal' => $prepared['totals']['subtotal'],
                'discount_total' => $prepared['totals']['discount_total'],
                'taxable_amount' => $prepared['totals']['taxable_amount'],
                'tax_total' => $prepared['totals']['tax_total'],
                'total' => $prepared['totals']['total'],
                'paid_amount' => '0.0000',
                'returned_amount' => '0.0000',
                'balance_due' => $prepared['totals']['total'],
                'idempotency_key' => $idempotencyKey,
                'notes' => $payload['notes'] ?? null,
                'created_by' => $actor->id,
            ]);

            foreach ($prepared['lines'] as $lineData) {
                PurchaseBillLine::query()->create(array_merge($lineData, [
                    'purchase_bill_id' => $bill->id,
                ]));
            }

            return $bill->load(['branch', 'contact', 'costCenter', 'purchaseOrder', 'treasuryAccount', 'partner', 'lines.item:id,sku,name_ar,name_en,track_batch_expiry']);
        });
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    public function updateDraft(PurchaseBill $bill, array $payload): PurchaseBill
    {
        if ($bill->status !== PurchaseBill::STATUS_DRAFT) {
            throw new HttpResponseException(ApiResponse::error(
                'لا يُسمح بتعديل فاتورة مشتريات مرحّلة؛ استخدم مرتجع المشتريات للتصحيح | Posted purchase bills are immutable.',
                422
            ));
        }

        $paymentSource = (string) ($payload['payment_source'] ?? $bill->payment_source);
        $this->validatePaymentSourceReferences($paymentSource, array_merge([
            'treasury_account_id' => $bill->treasury_account_id,
            'partner_id' => $bill->partner_id,
        ], $payload));

        if (! empty($payload['cost_center_id']) && ! CostCenter::query()->whereKey($payload['cost_center_id'])->exists()) {
            throw new HttpResponseException(ApiResponse::error('Selected cost center not found.', 422));
        }

        return DB::connection('pgsql')->transaction(function () use ($bill, $payload, $paymentSource): PurchaseBill {
            $update = [
                'branch_id' => $payload['branch_id'] ?? $bill->branch_id,
                'contact_id' => $payload['contact_id'] ?? $bill->contact_id,
                'cost_center_id' => array_key_exists('cost_center_id', $payload) ? $payload['cost_center_id'] : $bill->cost_center_id,
                'supplier_invoice_number' => array_key_exists('supplier_invoice_number', $payload)
                    ? $payload['supplier_invoice_number']
                    : $bill->supplier_invoice_number,
                'payment_source' => $paymentSource,
                'treasury_account_id' => $paymentSource === PurchaseBill::SOURCE_TREASURY
                    ? ($payload['treasury_account_id'] ?? $bill->treasury_account_id)
                    : null,
                'partner_id' => $paymentSource === PurchaseBill::SOURCE_PARTNER
                    ? ($payload['partner_id'] ?? $bill->partner_id)
                    : null,
                'bill_date' => $payload['bill_date'] ?? $bill->bill_date->format('Y-m-d'),
                'due_date' => array_key_exists('due_date', $payload) ? $payload['due_date'] : $bill->due_date?->format('Y-m-d'),
                'notes' => array_key_exists('notes', $payload) ? $payload['notes'] : $bill->notes,
            ];

            if (is_array($payload['lines'] ?? null)) {
                $prepared = $this->prepareLines($payload['lines']);
                $bill->lines()->delete();
                foreach ($prepared['lines'] as $lineData) {
                    PurchaseBillLine::query()->create(array_merge($lineData, ['purchase_bill_id' => $bill->id]));
                }
                $update = array_merge($update, $prepared['totals'], [
                    'balance_due' => $prepared['totals']['total'],
                ]);
            }

            $bill->update($update);

            return $bill->fresh(['branch', 'contact', 'costCenter', 'purchaseOrder', 'treasuryAccount', 'partner', 'lines.item']);
        });
    }

    public function cancelDraft(PurchaseBill $bill, User $actor): PurchaseBill
    {
        if ($bill->status !== PurchaseBill::STATUS_DRAFT) {
            throw new HttpResponseException(ApiResponse::error(
                'لا يُسمح بإلغاء فاتورة مشتريات بعد الترحيل | Posted purchase bills cannot be cancelled.',
                422
            ));
        }

        $bill->update(['status' => PurchaseBill::STATUS_CANCELLED]);

        ChatterEntry::query()->create([
            'entity_type' => 'purchase_bill',
            'entity_id' => $bill->id,
            'author_id' => $actor->id,
            'entry_type' => 'system_log',
            'body' => "تم إلغاء مسودة فاتورة المشتريات {$bill->bill_number}.",
        ]);

        return $bill->fresh(['branch', 'contact', 'lines.item']);
    }

    /**
     * Atomically post a PurchaseBill:
     * 1) Validates batch_number & expiry_date for all track_batch_expiry items.
     * 2) Receives stock into target branch, updating exact 4-decimal WAC and creating/incrementing item_batches.
     * 3) Posts balanced GL journal: Dr Inventory (1131) + Dr Input VAT (1140) / Cr AP (2111) OR Treasury OR Partner Current.
     * 4) Syncs linked PurchaseOrder received quantities & status.
     */
    public function post(PurchaseBill $bill, User $actor, ?Request $request = null): PurchaseBill
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $posted = DB::connection('pgsql')->transaction(function () use ($bill, $tenant, $actor, $request): PurchaseBill {
            /** @var PurchaseBill $locked */
            $locked = PurchaseBill::query()
                ->whereKey($bill->id)
                ->with(['branch', 'contact', 'treasuryAccount', 'partner', 'purchaseOrder', 'lines.item'])
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->status !== PurchaseBill::STATUS_DRAFT) {
                throw new HttpResponseException(ApiResponse::error(
                    'فاتورة المشتريات مرحّلة أو ملغاة بالفعل | Purchase bill is already posted or cancelled.',
                    422
                ));
            }

            if ($locked->lines->isEmpty() || bccomp((string) $locked->total, '0.0000', 4) <= 0) {
                throw new HttpResponseException(ApiResponse::error('Purchase bill must have at least one line with total > 0.', 422));
            }

            // Pre-validate batch & expiry requirements for every tracked-expiry item
            foreach ($locked->lines as $line) {
                $item = $line->item;
                if ($item === null) {
                    throw new HttpResponseException(ApiResponse::error('Line item not found.', 422));
                }
                if ($item->track_batch_expiry && (empty($line->batch_number) || $line->expiry_date === null)) {
                    throw new HttpResponseException(ApiResponse::error(
                        "الصنف ({$item->name_ar}) يتطلب إدخال رقم التشغيلة وتاريخ الانتهاء قبل الترحيل | Item ({$item->name_en}) requires batch_number and expiry_date before posting.",
                        422,
                        ['lines' => ["Line {$line->line_number}: batch_number and expiry_date are required."]]
                    ));
                }
            }

            DB::connection('pgsql')->select('SELECT pg_advisory_xact_lock(?)', [crc32("pb-seq:{$tenant->id}")]);
            $billDateStr = $locked->bill_date->format('Y-m-d');
            $billNumber = $this->allocateNextBillNumber(substr($billDateStr, 0, 4));

            // 1. Receive stock per line (net unit cost = taxable_amount / quantity) & store batch_id
            foreach ($locked->lines as $line) {
                /** @var Item $item */
                $item = $line->item;
                if ($item->type === Item::TYPE_PRODUCT) {
                    if (! $item->track_inventory) {
                        $item->update(['track_inventory' => true]);
                    }
                    $netUnitCost = $this->calc->roundHalfUp(
                        bcdiv((string) $line->taxable_amount, (string) $line->quantity, 8),
                        4
                    );

                    $batchData = ($item->track_batch_expiry || ! empty($line->batch_number))
                        ? [
                            'batch_number' => $line->batch_number,
                            'manufacture_date' => $line->manufacture_date?->format('Y-m-d'),
                            'expiry_date' => $line->expiry_date?->format('Y-m-d'),
                            'allow_missing_expiry' => ! $item->track_batch_expiry && $line->expiry_date === null,
                        ]
                        : null;

                    $movement = $this->inventoryService->receiveStock(
                        item: $item,
                        quantity: (string) $line->quantity,
                        unitCost: $netUnitCost,
                        branchId: $locked->branch_id,
                        movementType: 'purchase',
                        batchData: $batchData,
                        referenceType: 'purchase_bill',
                        referenceId: $locked->id,
                        notes: "فاتورة مشتريات {$billNumber}",
                        actor: $actor,
                        request: $request,
                    );

                    if ($movement->batch_id !== null) {
                        $line->update(['batch_id' => $movement->batch_id]);
                    }
                }
            }

            // 2. Build balanced GL journal: Dr Inventory (1131) + Dr Input VAT (1140) / Cr AP or Treasury or Partner
            $sysAccounts = $this->accountingBootstrap->ensureInventorySystemAccounts($tenant);
            $inventoryAccountId = $sysAccounts['inventory']->id;

            if ($locked->payment_source === PurchaseBill::SOURCE_TREASURY) {
                if ($locked->treasuryAccount === null) {
                    throw new HttpResponseException(ApiResponse::error('Treasury account is required.', 422));
                }
                $creditAccountId = $locked->treasuryAccount->account_id;
                $creditDesc = "سداد فاتورة مشتريات {$billNumber} من {$locked->treasuryAccount->name_ar}";
                $isImmediatelyPaid = true;
            } elseif ($locked->payment_source === PurchaseBill::SOURCE_PARTNER) {
                if ($locked->partner === null) {
                    throw new HttpResponseException(ApiResponse::error('Company partner is required.', 422));
                }
                $creditAccountId = $locked->partner->current_account_id;
                $creditDesc = "فاتورة مشتريات {$billNumber} مدفوعة عبر جاري الشريك {$locked->partner->name_ar}";
                $isImmediatelyPaid = true;
            } else {
                $creditAccountId = $locked->contact?->payable_account_id
                    ?: $this->requireSystemAccountId('payable');
                $creditDesc = "ذمم المورد {$locked->contact?->name_ar} — {$billNumber}";
                $isImmediatelyPaid = false;
            }

            $journalLines = [];
            if (bccomp((string) $locked->taxable_amount, '0.0000', 4) > 0) {
                $journalLines[] = [
                    'account_id' => $inventoryAccountId,
                    'branch_id' => $locked->branch_id,
                    'cost_center_id' => $locked->cost_center_id,
                    'description' => "استلام مخزون بضاعة — فاتورة مشتريات {$billNumber}",
                    'debit' => (string) $locked->taxable_amount,
                    'credit' => '0.0000',
                ];
            }

            if (bccomp((string) $locked->tax_total, '0.0000', 4) > 0) {
                $vatInputAccountId = $this->requireSystemAccountId('vat_input');
                $journalLines[] = [
                    'account_id' => $vatInputAccountId,
                    'branch_id' => $locked->branch_id,
                    'cost_center_id' => $locked->cost_center_id,
                    'description' => "ضريبة القيمة المضافة مدخلات — {$billNumber}",
                    'debit' => (string) $locked->tax_total,
                    'credit' => '0.0000',
                ];
            }

            $journalLines[] = [
                'account_id' => $creditAccountId,
                'branch_id' => $locked->branch_id,
                'cost_center_id' => $locked->cost_center_id,
                'description' => $creditDesc,
                'debit' => '0.0000',
                'credit' => (string) $locked->total,
            ];

            $journal = $this->journalEngine->createAndPost([
                'branch_id' => $locked->branch_id,
                'entry_date' => $billDateStr,
                'source_type' => 'purchase_bill',
                'source_id' => $locked->id,
                'description' => "فاتورة مشتريات مخزنية {$billNumber} — {$locked->contact?->name_ar}",
                'reference' => $locked->supplier_invoice_number ?: $billNumber,
                'currency' => $locked->currency,
                'idempotency_key' => "pb-post:{$locked->id}",
                'lines' => $journalLines,
            ], $actor, $request);

            // 3. Finalize PurchaseBill (activates immutability trigger on financial fields)
            $locked->update([
                'bill_number' => $billNumber,
                'status' => $isImmediatelyPaid ? PurchaseBill::STATUS_PAID : PurchaseBill::STATUS_POSTED,
                'paid_amount' => $isImmediatelyPaid ? (string) $locked->total : '0.0000',
                'balance_due' => $isImmediatelyPaid ? '0.0000' : (string) $locked->total,
                'journal_entry_id' => $journal->id,
                'posted_by' => $actor->id,
                'posted_at' => now(),
            ]);

            // 4. Sync linked PurchaseOrder received quantities & status
            if ($locked->purchaseOrder !== null) {
                $this->purchaseOrderService->syncReceiptProgress($locked->purchaseOrder);
            }

            ChatterEntry::query()->create([
                'entity_type' => 'purchase_bill',
                'entity_id' => $locked->id,
                'author_id' => $actor->id,
                'entry_type' => 'system_log',
                'body' => "تم ترحيل فاتورة المشتريات {$billNumber} واستلام المخزون وتوليد القيد المحاسبي {$journal->entry_number}.",
                'meta' => ['journal_entry_id' => $journal->id],
            ]);

            $this->auditLogger->record(
                event: 'purchasing.bill.posted',
                actor: $actor,
                auditable: $locked,
                newValues: [
                    'bill_number' => $billNumber,
                    'total' => (string) $locked->total,
                    'journal_entry_id' => $journal->id,
                ],
                request: $request,
                tenantId: $tenant->id,
            );

            return $locked->fresh([
                'branch',
                'contact',
                'costCenter',
                'purchaseOrder',
                'treasuryAccount',
                'partner',
                'lines.item',
                'lines.batch',
                'journalEntry.lines.account',
                'payments',
                'returns',
            ]);
        });

        $this->metricsService->invalidateCache($tenant->id);

        return $posted;
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function validatePaymentSourceReferences(string $paymentSource, array $payload): void
    {
        if ($paymentSource === PurchaseBill::SOURCE_TREASURY) {
            if (empty($payload['treasury_account_id']) || ! TreasuryAccount::query()->whereKey($payload['treasury_account_id'])->exists()) {
                throw new HttpResponseException(ApiResponse::error(
                    'يجب اختيار الخزينة أو البنك عند السداد الفوري | Valid treasury_account_id is required.',
                    422
                ));
            }
        } elseif ($paymentSource === PurchaseBill::SOURCE_PARTNER) {
            if (empty($payload['partner_id']) || ! CompanyPartner::query()->whereKey($payload['partner_id'])->exists()) {
                throw new HttpResponseException(ApiResponse::error(
                    'يجب اختيار الشريك عند السداد من جاري الشريك | Valid partner_id is required.',
                    422
                ));
            }
        }
    }

    /**
     * @param  list<array<string, mixed>>  $rawLines
     * @return array{lines: list<array<string, mixed>>, totals: array<string, string>}
     */
    private function prepareLines(array $rawLines): array
    {
        if ($rawLines === []) {
            throw new HttpResponseException(ApiResponse::error('At least one purchase line is required.', 422));
        }

        $itemIds = array_values(array_unique(array_filter(array_map(static fn ($l) => $l['item_id'] ?? null, $rawLines))));
        $items = Item::query()->whereIn('id', $itemIds)->get()->keyBy('id');

        $taxIds = array_values(array_unique(array_filter(array_map(static fn ($l) => $l['tax_rate_id'] ?? null, $rawLines))));
        $taxRates = $taxIds !== [] ? TaxRate::query()->whereIn('id', $taxIds)->get()->keyBy('id') : collect();

        $prepared = [];
        $subtotal = '0.0000';
        $discount = '0.0000';
        $taxable = '0.0000';
        $tax = '0.0000';
        $total = '0.0000';

        foreach ($rawLines as $idx => $raw) {
            /** @var Item|null $item */
            $item = $items->get($raw['item_id'] ?? '');
            if ($item === null) {
                throw new HttpResponseException(ApiResponse::error('Selected item not found in catalog.', 422));
            }
            if ($item->item_structure === Item::STRUCTURE_VARIABLE_PARENT || $item->item_structure === Item::STRUCTURE_COMPOSITE) {
                throw new HttpResponseException(ApiResponse::error(
                    'يُشترى المخزون على المنتجات البسيطة أو المتغيرات فقط وليس المنتج الأب أو الباقة المجمّعة | Stock must be purchased on simple or variant items.',
                    422
                ));
            }

            $taxModel = ! empty($raw['tax_rate_id']) ? $taxRates->get($raw['tax_rate_id']) : null;
            $rateVal = isset($raw['tax_rate'])
                ? (string) $raw['tax_rate']
                : ($taxModel ? (string) $taxModel->rate : '15.0000');

            $calc = $this->calc->calculateLine(
                quantity: (string) ($raw['quantity'] ?? '0'),
                unitPrice: (string) ($raw['unit_cost'] ?? $item->cost_price ?? '0'),
                discountType: (string) ($raw['discount_type'] ?? 'none'),
                discountValue: (string) ($raw['discount_value'] ?? '0'),
                taxRate: $rateVal,
                taxInclusive: (bool) ($raw['tax_inclusive'] ?? false),
            );

            $subtotal = bcadd($subtotal, $calc['subtotal'], 4);
            $discount = bcadd($discount, $calc['discount_amount'], 4);
            $taxable = bcadd($taxable, $calc['taxable_amount'], 4);
            $tax = bcadd($tax, $calc['tax_amount'], 4);
            $total = bcadd($total, $calc['total'], 4);

            $prepared[] = [
                'line_number' => $idx + 1,
                'purchase_order_line_id' => $raw['purchase_order_line_id'] ?? null,
                'item_id' => $item->id,
                'description' => trim((string) ($raw['description'] ?? $item->name_ar)),
                'quantity' => $calc['quantity'],
                'returned_quantity' => '0.0000',
                'unit_cost' => $calc['unit_price'],
                'discount_type' => $calc['discount_type'],
                'discount_value' => $calc['discount_value'],
                'tax_rate_id' => $taxModel?->id,
                'tax_rate' => $calc['tax_rate'],
                'tax_inclusive' => $calc['tax_inclusive'],
                'subtotal' => $calc['subtotal'],
                'discount_amount' => $calc['discount_amount'],
                'taxable_amount' => $calc['taxable_amount'],
                'tax_amount' => $calc['tax_amount'],
                'total' => $calc['total'],
                'batch_number' => ! empty($raw['batch_number']) ? trim((string) $raw['batch_number']) : null,
                'manufacture_date' => ! empty($raw['manufacture_date']) ? (string) $raw['manufacture_date'] : null,
                'expiry_date' => ! empty($raw['expiry_date']) ? (string) $raw['expiry_date'] : null,
            ];
        }

        return [
            'lines' => $prepared,
            'totals' => [
                'subtotal' => $subtotal,
                'discount_total' => $discount,
                'taxable_amount' => $taxable,
                'tax_total' => $tax,
                'total' => $total,
            ],
        ];
    }

    private function allocateNextBillNumber(string $year): string
    {
        $prefix = "PB-{$year}-";
        $latest = PurchaseBill::query()
            ->where('bill_number', 'like', $prefix.'%')
            ->orderByDesc('bill_number')
            ->value('bill_number');

        $next = 1;
        if (is_string($latest) && preg_match('/-(\d+)$/', $latest, $m)) {
            $next = ((int) $m[1]) + 1;
        }

        return sprintf('PB-%s-%04d', $year, $next);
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
