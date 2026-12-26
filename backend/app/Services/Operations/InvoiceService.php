<?php

namespace App\Services\Operations;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Models\Account;
use App\Models\ChatterEntry;
use App\Models\Contact;
use App\Models\CostCenter;
use App\Models\Invoice;
use App\Models\InvoiceLine;
use App\Models\Item;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\AccountingMetricsService;
use App\Services\Accounting\JournalEngineService;
use Carbon\CarbonImmutable;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class InvoiceService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly LineCalculationService $calc,
        private readonly ZatcaQrService $zatcaQr,
        private readonly InventoryService $inventoryService,
        private readonly JournalEngineService $journalEngine,
        private readonly AccountingMetricsService $metricsService,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $payload
     */
    public function createDraft(array $payload, User $actor): Invoice
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var Contact $contact */
        $contact = Contact::query()->findOrFail($payload['contact_id']);

        if (! empty($payload['cost_center_id']) && ! CostCenter::query()->whereKey($payload['cost_center_id'])->exists()) {
            throw new HttpResponseException(ApiResponse::error('Selected cost center not found.', 422));
        }

        $documentType = (string) ($payload['document_type'] ?? Invoice::DOC_INVOICE);
        $invoiceType = (string) ($payload['invoice_type'] ?? Invoice::TYPE_B2B);
        $issueDate = (string) $payload['issue_date'];
        $dueDate = $payload['due_date'] ?? CarbonImmutable::parse($issueDate)
            ->addDays(max(0, (int) $contact->payment_terms_days))
            ->toDateString();
        $currency = strtoupper((string) ($payload['currency'] ?? $tenant->currency ?? 'SAR'));
        $exchangeRate = $this->calc->roundHalfUp((string) ($payload['exchange_rate'] ?? '1'), 6);

        $prepared = $this->prepareLines($payload['lines'] ?? []);

        return DB::connection('pgsql')->transaction(function () use (
            $payload,
            $actor,
            $contact,
            $documentType,
            $invoiceType,
            $issueDate,
            $dueDate,
            $currency,
            $exchangeRate,
            $prepared
        ): Invoice {
            $prefix = $documentType === Invoice::DOC_CREDIT_NOTE ? 'DRAFT-CN' : 'DRAFT-INV';
            $draftNumber = $prefix.'-'.substr($issueDate, 0, 4).'-'.strtoupper(Str::random(6));

            /** @var Invoice $invoice */
            $invoice = Invoice::query()->create([
                'branch_id' => $payload['branch_id'] ?? null,
                'cost_center_id' => $payload['cost_center_id'] ?? null,
                'contact_id' => $contact->id,
                'document_type' => $documentType,
                'invoice_type' => $invoiceType,
                'invoice_number' => $draftNumber,
                'original_invoice_id' => $payload['original_invoice_id'] ?? null,
                'quote_id' => $payload['quote_id'] ?? null,
                'issue_date' => $issueDate,
                'due_date' => $dueDate,
                'hijri_date' => $payload['hijri_date'] ?? null,
                'status' => Invoice::STATUS_DRAFT,
                'currency' => $currency,
                'exchange_rate' => $exchangeRate,
                'subtotal' => $prepared['totals']['subtotal'],
                'discount_total' => $prepared['totals']['discount_total'],
                'taxable_amount' => $prepared['totals']['taxable_amount'],
                'tax_total' => $prepared['totals']['tax_total'],
                'total' => $prepared['totals']['total'],
                'paid_amount' => '0.0000',
                'balance_due' => $prepared['totals']['total'],
                'reason' => $payload['reason'] ?? null,
                'notes_ar' => $payload['notes_ar'] ?? null,
                'notes_en' => $payload['notes_en'] ?? null,
                'idempotency_key' => $payload['idempotency_key'] ?? null,
                'created_by' => $actor->id,
            ]);

            foreach ($prepared['lines'] as $lineData) {
                InvoiceLine::query()->create(array_merge($lineData, ['invoice_id' => $invoice->id]));
            }

            return $invoice->load(['contact', 'lines.item:id,sku,name_ar,name_en,track_inventory']);
        });
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    public function updateDraft(Invoice $invoice, array $payload): Invoice
    {
        if ($invoice->status !== Invoice::STATUS_DRAFT) {
            throw new HttpResponseException(ApiResponse::error(
                'لا يُسمح بتعديل فاتورة مرحّلة؛ استخدم الإشعار الدائن للتصحيح | Posted invoices are immutable; issue a credit note.',
                422
            ));
        }

        return DB::connection('pgsql')->transaction(function () use ($invoice, $payload): Invoice {
            $update = [
                'contact_id' => $payload['contact_id'] ?? $invoice->contact_id,
                'branch_id' => array_key_exists('branch_id', $payload) ? $payload['branch_id'] : $invoice->branch_id,
                'cost_center_id' => array_key_exists('cost_center_id', $payload) ? $payload['cost_center_id'] : $invoice->cost_center_id,
                'invoice_type' => $payload['invoice_type'] ?? $invoice->invoice_type,
                'issue_date' => $payload['issue_date'] ?? $invoice->issue_date->format('Y-m-d'),
                'due_date' => array_key_exists('due_date', $payload) ? $payload['due_date'] : $invoice->due_date?->format('Y-m-d'),
                'notes_ar' => array_key_exists('notes_ar', $payload) ? $payload['notes_ar'] : $invoice->notes_ar,
                'notes_en' => array_key_exists('notes_en', $payload) ? $payload['notes_en'] : $invoice->notes_en,
                'reason' => array_key_exists('reason', $payload) ? $payload['reason'] : $invoice->reason,
            ];

            if (is_array($payload['lines'] ?? null)) {
                $prepared = $this->prepareLines($payload['lines']);
                $invoice->lines()->delete();
                foreach ($prepared['lines'] as $lineData) {
                    InvoiceLine::query()->create(array_merge($lineData, ['invoice_id' => $invoice->id]));
                }
                $update = array_merge($update, $prepared['totals'], [
                    'balance_due' => $prepared['totals']['total'],
                ]);
            }

            $invoice->update($update);

            return $invoice->fresh(['contact', 'lines.item:id,sku,name_ar,name_en']);
        });
    }

    public function deleteDraft(Invoice $invoice): void
    {
        if ($invoice->status !== Invoice::STATUS_DRAFT) {
            throw new HttpResponseException(ApiResponse::error(
                'لا يُسمح بحذف فاتورة مرحّلة | Posted invoices cannot be deleted.',
                422
            ));
        }

        $invoice->delete();
    }

    /**
     * Atomically post an invoice or credit note:
     * 1) Assigns gap-free sequential number (INV/CN), ZATCA UUID, sequential ICV, PIH hash chain, and TLV QR.
     * 2) Posts automated balanced double-entry journal (AR, Revenue/Returns, VAT Output, optional Inventory/COGS).
     * 3) Updates optional stock movements and original invoice balance (for credit notes).
     */
    public function post(Invoice $invoice, User $actor, ?Request $request = null): Invoice
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $posted = DB::connection('pgsql')->transaction(function () use ($invoice, $actor, $tenant, $request): Invoice {
            /** @var Invoice $locked */
            $locked = Invoice::query()
                ->whereKey($invoice->id)
                ->with(['contact', 'lines.item'])
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->status !== Invoice::STATUS_DRAFT) {
                throw new HttpResponseException(ApiResponse::error('Invoice is already posted.', 422));
            }

            if ($locked->lines->isEmpty() || bccomp((string) $locked->total, '0.0000', 4) <= 0) {
                throw new HttpResponseException(ApiResponse::error('Invoice must have at least one line with total > 0.', 422));
            }

            // B2B Standard Tax Invoice requires identified customer details
            if ($locked->invoice_type === Invoice::TYPE_B2B) {
                if ($locked->contact === null || trim((string) $locked->contact->name_ar) === '') {
                    throw new HttpResponseException(ApiResponse::error(
                        'الفاتورة الضريبية القياسية (B2B) تتطلب بيانات عميل مكتملة | Standard B2B invoice requires customer details.',
                        422
                    ));
                }
            }

            $isCreditNote = $locked->document_type === Invoice::DOC_CREDIT_NOTE;
            /** @var Invoice|null $originalInvoice */
            $originalInvoice = null;

            if ($isCreditNote) {
                if (empty($locked->original_invoice_id)) {
                    throw new HttpResponseException(ApiResponse::error('Credit note must reference an original posted invoice.', 422));
                }

                $originalInvoice = Invoice::query()->whereKey($locked->original_invoice_id)->lockForUpdate()->firstOrFail();
                if ($originalInvoice->status === Invoice::STATUS_DRAFT || $originalInvoice->document_type !== Invoice::DOC_INVOICE) {
                    throw new HttpResponseException(ApiResponse::error('Credit notes can only be issued against posted invoices.', 422));
                }

                $priorCredited = (string) Invoice::query()
                    ->where('original_invoice_id', $originalInvoice->id)
                    ->where('document_type', Invoice::DOC_CREDIT_NOTE)
                    ->where('status', '!=', Invoice::STATUS_DRAFT)
                    ->sum('total');

                $afterCreditTotal = bcadd(bcadd($priorCredited, '0', 4), (string) $locked->total, 4);
                if (bccomp($afterCreditTotal, (string) $originalInvoice->total, 4) > 0) {
                    throw new HttpResponseException(ApiResponse::error(
                        'لا يمكن أن يتجاوز إجمالي الإشعارات الدائنة قيمة الفاتورة الأصلية | Total credit notes cannot exceed original invoice total.',
                        422
                    ));
                }
            }

            // Advisory lock per tenant for strictly gap-free sequential ICV & invoice numbering
            DB::connection('pgsql')->select('SELECT pg_advisory_xact_lock(?)', [crc32("zatca-inv:{$tenant->id}")]);

            $issueDateStr = $locked->issue_date->format('Y-m-d');
            $year = substr($issueDateStr, 0, 4);
            $docNumber = $this->allocateNextInvoiceNumber($isCreditNote ? 'CN' : 'INV', $year);

            // ZATCA Phase 1 & 2 chain metadata
            $lastPosted = Invoice::query()
                ->whereNotNull('zatca_icv')
                ->orderByDesc('zatca_icv')
                ->first(['zatca_icv', 'zatca_hash']);

            $nextIcv = $lastPosted !== null ? ((int) $lastPosted->zatca_icv + 1) : 1;
            $pih = $lastPosted?->zatca_hash ?: $this->zatcaQr->genesisPreviousInvoiceHash();
            $zatcaUuid = Str::uuid()->toString();
            $issueTime = now()->utc();
            $timestampIso = $issueTime->format('Y-m-d\TH:i:s\Z');

            $sellerName = (string) (data_get($tenant->settings, 'name_ar') ?: $tenant->name);
            $sellerVat = (string) (data_get($tenant->settings, 'vat_number') ?: '300000000000003');
            $totalTwoDec = $this->calc->roundHalfUp((string) $locked->total, 2);
            $vatTwoDec = $this->calc->roundHalfUp((string) $locked->tax_total, 2);

            $qrTlv = $this->zatcaQr->encodeTlv(
                sellerName: $sellerName,
                vatNumber: $sellerVat,
                timestampIso: $timestampIso,
                totalWithVat: $totalTwoDec,
                vatTotal: $vatTwoDec,
            );

            $zatcaHash = $this->zatcaQr->computeInvoiceHash([
                'tenant_id' => $tenant->id,
                'uuid' => $zatcaUuid,
                'icv' => $nextIcv,
                'pih' => $pih,
                'invoice_number' => $docNumber,
                'document_type' => $locked->document_type,
                'invoice_type' => $locked->invoice_type,
                'timestamp' => $timestampIso,
                'total' => (string) $locked->total,
                'tax_total' => (string) $locked->tax_total,
            ]);

            // Build hidden automated double-entry journal lines
            $journalLines = $this->buildInvoiceJournalAndInventory(
                tenant: $tenant,
                invoice: $locked,
                docNumber: $docNumber,
                isCreditNote: $isCreditNote,
                actor: $actor,
            );

            $journal = $this->journalEngine->createAndPost([
                'branch_id' => $locked->branch_id,
                'entry_date' => $issueDateStr,
                'source_type' => $isCreditNote ? 'credit_note' : 'invoice',
                'source_id' => $locked->id,
                'description' => ($isCreditNote
                    ? "إشعار دائن رقم {$docNumber} للعميل {$locked->contact->name_ar}"
                    : "فاتورة مبيعات ضريبية رقم {$docNumber} للعميل {$locked->contact->name_ar}"),
                'reference' => $docNumber,
                'currency' => $locked->currency,
                'exchange_rate' => (string) $locked->exchange_rate,
                'lines' => $journalLines,
            ], $actor, $request);

            $locked->update([
                'invoice_number' => $docNumber,
                'issue_time' => $issueTime,
                'status' => $isCreditNote ? Invoice::STATUS_CREDITED : Invoice::STATUS_POSTED,
                'paid_amount' => '0.0000',
                'balance_due' => $isCreditNote ? '0.0000' : (string) $locked->total,
                'zatca_uuid' => $zatcaUuid,
                'zatca_icv' => $nextIcv,
                'zatca_pih' => $pih,
                'zatca_hash' => $zatcaHash,
                'zatca_qr_tlv' => $qrTlv,
                'journal_entry_id' => $journal->id,
                'posted_at' => $issueTime,
                'posted_by' => $actor->id,
            ]);

            // Update original invoice balance & status when posting a credit note
            if ($isCreditNote && $originalInvoice !== null) {
                $newBalance = bcsub((string) $originalInvoice->balance_due, (string) $locked->total, 4);
                if (bccomp($newBalance, '0.0000', 4) < 0) {
                    $newBalance = '0.0000';
                }

                $totalCreditedNow = (string) Invoice::query()
                    ->where('original_invoice_id', $originalInvoice->id)
                    ->where('document_type', Invoice::DOC_CREDIT_NOTE)
                    ->where('status', '!=', Invoice::STATUS_DRAFT)
                    ->sum('total');

                $newStatus = $originalInvoice->status;
                if (bccomp(bcadd($totalCreditedNow, '0', 4), (string) $originalInvoice->total, 4) >= 0) {
                    $newStatus = Invoice::STATUS_CREDITED;
                } elseif (bccomp($newBalance, '0.0000', 4) === 0) {
                    $newStatus = Invoice::STATUS_PAID;
                }

                $originalInvoice->update([
                    'balance_due' => $newBalance,
                    'status' => $newStatus,
                ]);

                ChatterEntry::query()->create([
                    'entity_type' => 'invoice',
                    'entity_id' => $originalInvoice->id,
                    'author_id' => $actor->id,
                    'entry_type' => 'system_log',
                    'body' => "تم إصدار وترحيل إشعار دائن رقم {$docNumber} بمبلغ {$locked->total} {$locked->currency} | Credit note posted.",
                    'meta' => ['credit_note_id' => $locked->id, 'credit_note_number' => $docNumber],
                ]);
            }

            ChatterEntry::query()->create([
                'entity_type' => 'invoice',
                'entity_id' => $locked->id,
                'author_id' => $actor->id,
                'entry_type' => 'system_log',
                'body' => "تم ترحيل المستند الضريبي {$docNumber} (ZATCA ICV #{$nextIcv}) وتوليد القيد المحاسبي {$journal->entry_number}.",
                'meta' => ['zatca_icv' => $nextIcv, 'journal_entry_id' => $journal->id],
            ]);

            $this->auditLogger->record(
                event: $isCreditNote ? 'operations.credit_note.posted' : 'operations.invoice.posted',
                actor: $actor,
                auditable: $locked,
                newValues: [
                    'invoice_number' => $docNumber,
                    'zatca_icv' => $nextIcv,
                    'total' => (string) $locked->total,
                    'journal_entry_id' => $journal->id,
                ],
                request: $request,
                tenantId: $tenant->id,
            );

            return $locked->fresh([
                'contact',
                'lines.item:id,sku,name_ar,name_en,current_stock',
                'journalEntry:id,entry_number,status,total_debit,total_credit',
                'originalInvoice:id,invoice_number,total,balance_due,status',
                'payments',
            ]);
        });

        $this->metricsService->invalidateCache($tenant->id);

        return $posted;
    }

    /**
     * Issue a Credit Note referencing a posted invoice (optionally posting it immediately).
     *
     * @param  array<string, mixed>  $payload
     */
    public function createCreditNote(Invoice $original, array $payload, User $actor, ?Request $request = null): Invoice
    {
        if ($original->status === Invoice::STATUS_DRAFT || $original->document_type !== Invoice::DOC_INVOICE) {
            throw new HttpResponseException(ApiResponse::error(
                'لا يمكن إصدار إشعار دائن إلا لفاتورة مرحّلة | Credit notes can only be issued for posted invoices.',
                422
            ));
        }

        $original->load('lines');
        $linesInput = is_array($payload['lines'] ?? null) && count($payload['lines']) > 0
            ? $payload['lines']
            : $original->lines->map(static fn (InvoiceLine $l): array => [
                'item_id' => $l->item_id,
                'description' => $l->description,
                'quantity' => (string) $l->quantity,
                'unit_price' => (string) $l->unit_price,
                'discount_type' => $l->discount_type,
                'discount_value' => (string) $l->discount_value,
                'tax_rate_id' => $l->tax_rate_id,
                'tax_rate' => (string) $l->tax_rate,
                'tax_inclusive' => $l->tax_inclusive,
                'revenue_account_id' => $l->revenue_account_id,
            ])->all();

        $draft = $this->createDraft([
            'branch_id' => $original->branch_id,
            'contact_id' => $original->contact_id,
            'document_type' => Invoice::DOC_CREDIT_NOTE,
            'invoice_type' => $original->invoice_type,
            'original_invoice_id' => $original->id,
            'cost_center_id' => $payload['cost_center_id'] ?? $original->cost_center_id,
            'issue_date' => (string) ($payload['issue_date'] ?? now()->toDateString()),
            'due_date' => (string) ($payload['issue_date'] ?? now()->toDateString()),
            'currency' => $original->currency,
            'exchange_rate' => (string) $original->exchange_rate,
            'reason' => trim((string) ($payload['reason'] ?? 'مرتجع مبيعات / تسوية فاتورة')),
            'notes_ar' => $payload['notes_ar'] ?? null,
            'notes_en' => $payload['notes_en'] ?? null,
            'lines' => $linesInput,
        ], $actor);

        if (! empty($payload['post_immediately'])) {
            return $this->post($draft, $actor, $request);
        }

        return $draft;
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function buildInvoiceJournalAndInventory(
        Tenant $tenant,
        Invoice $invoice,
        string $docNumber,
        bool $isCreditNote,
        User $actor
    ): array {
        $arAccountId = $invoice->contact?->receivable_account_id
            ?: $this->requireSystemAccountId('receivable');
        $defaultRevenueAccountId = $this->requireSystemAccountId('sales_revenue');
        $salesReturnsAccountId = $this->requireSystemAccountId('sales_returns');
        $vatOutputAccountId = $this->requireSystemAccountId('vat_output');
        $defaultCogsAccountId = $this->findSystemAccountId('cogs');
        $defaultInventoryAccountId = $this->findSystemAccountId('inventory');

        $inventoryEnabled = $tenant->hasFeature('inventory');
        $journalLines = [];

        if (! $isCreditNote) {
            // Debit Accounts Receivable = Grand Total
            $journalLines[] = [
                'account_id' => $arAccountId,
                'branch_id' => $invoice->branch_id,
                'cost_center_id' => $invoice->cost_center_id,
                'description' => "ذمم العميل — {$docNumber}",
                'debit' => (string) $invoice->total,
                'credit' => '0.0000',
            ];

            // Group taxable revenue by account_id
            $revenueByAccount = [];
            foreach ($invoice->lines as $line) {
                $revAccId = $line->revenue_account_id ?: ($line->item?->revenue_account_id ?: $defaultRevenueAccountId);
                $revenueByAccount[$revAccId] = bcadd($revenueByAccount[$revAccId] ?? '0.0000', (string) $line->taxable_amount, 4);
            }

            foreach ($revenueByAccount as $accId => $amt) {
                if (bccomp($amt, '0.0000', 4) > 0) {
                    $journalLines[] = [
                        'account_id' => $accId,
                        'branch_id' => $invoice->branch_id,
                        'cost_center_id' => $invoice->cost_center_id,
                        'description' => "إيراد مبيعات — {$docNumber}",
                        'debit' => '0.0000',
                        'credit' => $amt,
                    ];
                }
            }

            if (bccomp((string) $invoice->tax_total, '0.0000', 4) > 0) {
                $journalLines[] = [
                    'account_id' => $vatOutputAccountId,
                    'branch_id' => $invoice->branch_id,
                    'cost_center_id' => $invoice->cost_center_id,
                    'description' => "ضريبة القيمة المضافة مخرجات — {$docNumber}",
                    'debit' => '0.0000',
                    'credit' => (string) $invoice->tax_total,
                ];
            }
        } else {
            // Credit Note: Debit Sales Returns + Debit VAT Output / Credit AR
            if (bccomp((string) $invoice->taxable_amount, '0.0000', 4) > 0) {
                $journalLines[] = [
                    'account_id' => $salesReturnsAccountId,
                    'branch_id' => $invoice->branch_id,
                    'cost_center_id' => $invoice->cost_center_id,
                    'description' => "مردودات ومسموحات مبيعات — {$docNumber}",
                    'debit' => (string) $invoice->taxable_amount,
                    'credit' => '0.0000',
                ];
            }

            if (bccomp((string) $invoice->tax_total, '0.0000', 4) > 0) {
                $journalLines[] = [
                    'account_id' => $vatOutputAccountId,
                    'branch_id' => $invoice->branch_id,
                    'cost_center_id' => $invoice->cost_center_id,
                    'description' => "تسوية ضريبة القيمة المضافة (إشعار دائن) — {$docNumber}",
                    'debit' => (string) $invoice->tax_total,
                    'credit' => '0.0000',
                ];
            }

            $journalLines[] = [
                'account_id' => $arAccountId,
                'branch_id' => $invoice->branch_id,
                'cost_center_id' => $invoice->cost_center_id,
                'description' => "تخفيض ذمم العميل (إشعار دائن) — {$docNumber}",
                'debit' => '0.0000',
                'credit' => (string) $invoice->total,
            ];
        }

        // Optional Inventory & COGS movements (when `inventory` feature is enabled & item tracks inventory)
        if ($inventoryEnabled) {
            foreach ($invoice->lines as $line) {
                $item = $line->item;
                if ($item === null || ! $item->track_inventory || $item->type !== Item::TYPE_PRODUCT) {
                    continue;
                }

                $qty = (string) $line->quantity;
                $unitCost = bccomp((string) $line->cost_unit_price, '0.0000', 4) > 0
                    ? (string) $line->cost_unit_price
                    : (string) $item->cost_price;

                $movement = $this->inventoryService->recordMovement(
                    item: $item,
                    movementType: $isCreditNote ? 'credit_note_return' : 'sale',
                    quantityDelta: $isCreditNote ? $qty : '-'.$qty,
                    unitCost: $unitCost,
                    branchId: $invoice->branch_id,
                    referenceType: $invoice->document_type,
                    referenceId: $invoice->id,
                    notes: $docNumber,
                    actor: $actor,
                );

                if (bccomp((string) $movement->total_cost, '0.0000', 4) > 0) {
                    $cogsAccId = $item->cogs_account_id ?: $defaultCogsAccountId;
                    $invAccId = $item->inventory_account_id ?: $defaultInventoryAccountId;

                    if ($cogsAccId !== null && $invAccId !== null) {
                        if (! $isCreditNote) {
                            $journalLines[] = [
                                'account_id' => $cogsAccId,
                                'branch_id' => $invoice->branch_id,
                                'description' => "تكلفة بضاعة مباعة ({$item->sku}) — {$docNumber}",
                                'debit' => (string) $movement->total_cost,
                                'credit' => '0.0000',
                            ];
                            $journalLines[] = [
                                'account_id' => $invAccId,
                                'branch_id' => $invoice->branch_id,
                                'description' => "صرف مخزني ({$item->sku}) — {$docNumber}",
                                'debit' => '0.0000',
                                'credit' => (string) $movement->total_cost,
                            ];
                        } else {
                            $journalLines[] = [
                                'account_id' => $invAccId,
                                'branch_id' => $invoice->branch_id,
                                'description' => "إرجاع مخزني ({$item->sku}) — {$docNumber}",
                                'debit' => (string) $movement->total_cost,
                                'credit' => '0.0000',
                            ];
                            $journalLines[] = [
                                'account_id' => $cogsAccId,
                                'branch_id' => $invoice->branch_id,
                                'description' => "عكس تكلفة بضاعة مباعة ({$item->sku}) — {$docNumber}",
                                'debit' => '0.0000',
                                'credit' => (string) $movement->total_cost,
                            ];
                        }
                    }
                }
            }
        }

        return $journalLines;
    }

    /**
     * @param  list<array<string, mixed>>  $rawLines
     * @return array{lines: list<array<string, mixed>>, totals: array<string, string>}
     */
    private function prepareLines(array $rawLines): array
    {
        if (count($rawLines) < 1) {
            throw new HttpResponseException(ApiResponse::error('At least one invoice line is required.', 422));
        }

        $taxRatesById = TaxRate::query()->get()->keyBy('id');
        $itemsById = Item::query()->get()->keyBy('id');

        $prepared = [];
        $subtotal = '0.0000';
        $discount = '0.0000';
        $taxable = '0.0000';
        $tax = '0.0000';
        $total = '0.0000';

        foreach ($rawLines as $idx => $raw) {
            /** @var Item|null $item */
            $item = ! empty($raw['item_id']) ? $itemsById->get($raw['item_id']) : null;
            /** @var TaxRate|null $taxRateModel */
            $taxRateModel = ! empty($raw['tax_rate_id'])
                ? $taxRatesById->get($raw['tax_rate_id'])
                : ($item?->tax_rate_id ? $taxRatesById->get($item->tax_rate_id) : null);

            $rateVal = isset($raw['tax_rate'])
                ? (string) $raw['tax_rate']
                : ($taxRateModel ? (string) $taxRateModel->rate : '0');

            $calc = $this->calc->calculateLine(
                quantity: (string) ($raw['quantity'] ?? '1'),
                unitPrice: (string) ($raw['unit_price'] ?? ($item?->sale_price ?? '0')),
                discountType: (string) ($raw['discount_type'] ?? 'none'),
                discountValue: (string) ($raw['discount_value'] ?? '0'),
                taxRate: $rateVal,
                taxInclusive: (bool) ($raw['tax_inclusive'] ?? $item?->tax_inclusive ?? false),
            );

            $subtotal = bcadd($subtotal, $calc['subtotal'], 4);
            $discount = bcadd($discount, $calc['discount_amount'], 4);
            $taxable = bcadd($taxable, $calc['taxable_amount'], 4);
            $tax = bcadd($tax, $calc['tax_amount'], 4);
            $total = bcadd($total, $calc['total'], 4);

            $prepared[] = array_merge($calc, [
                'line_number' => $idx + 1,
                'item_id' => $item?->id,
                'description' => trim((string) ($raw['description'] ?? ($item?->name_ar ?? 'Item'))),
                'tax_rate_id' => $taxRateModel?->id,
                'revenue_account_id' => $raw['revenue_account_id'] ?? $item?->revenue_account_id,
                'cost_unit_price' => $item ? (string) $item->cost_price : '0.0000',
            ]);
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

    private function allocateNextInvoiceNumber(string $prefixType, string $year): string
    {
        $prefix = "{$prefixType}-{$year}-";
        $latest = Invoice::query()
            ->where('invoice_number', 'like', $prefix.'%')
            ->orderByDesc('invoice_number')
            ->value('invoice_number');

        $next = 1;
        if (is_string($latest) && preg_match('/^[A-Z]+-\d{4}-(\d+)$/', $latest, $m)) {
            $next = ((int) $m[1]) + 1;
        }

        return sprintf('%s-%s-%04d', $prefixType, $year, $next);
    }

    private function requireSystemAccountId(string $subType): string
    {
        $id = $this->findSystemAccountId($subType);
        if ($id === null) {
            throw new HttpResponseException(ApiResponse::error("Required system account [{$subType}] is missing in Chart of Accounts.", 422));
        }

        return $id;
    }

    private function findSystemAccountId(string $subType): ?string
    {
        return Account::query()
            ->where('sub_type', $subType)
            ->where('is_group', false)
            ->orderBy('code')
            ->value('id');
    }
}
