<?php

namespace App\Services\Operations;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Models\Account;
use App\Models\ChatterEntry;
use App\Models\Contact;
use App\Models\Expense;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\PurchaseBill;
use App\Models\Tenant;
use App\Models\TreasuryAccount;
use App\Models\User;
use App\Services\Accounting\AccountingMetricsService;
use App\Services\Accounting\JournalEngineService;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PaymentService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly LineCalculationService $calc,
        private readonly JournalEngineService $journalEngine,
        private readonly AccountingMetricsService $metricsService,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * Record a customer receipt (`inbound`) or supplier payment (`outbound`),
     * preventing overpayment against balance_due, enforcing idempotency, and auto-posting balanced journal entry.
     *
     * @param  array<string, mixed>  $payload
     */
    public function recordPayment(array $payload, User $actor, ?Request $request = null): Payment
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $idempotencyKey = isset($payload['idempotency_key']) && trim((string) $payload['idempotency_key']) !== ''
            ? trim((string) $payload['idempotency_key'])
            : null;

        if ($idempotencyKey !== null) {
            $existing = Payment::query()
                ->where('idempotency_key', $idempotencyKey)
                ->with(['contact', 'treasuryAccount', 'invoice', 'expense', 'purchaseBill', 'journalEntry'])
                ->first();

            if ($existing !== null) {
                return $existing;
            }
        }

        $direction = (string) $payload['direction'];
        $amount = $this->calc->roundHalfUp((string) $payload['amount'], 4);
        if (bccomp($amount, '0.0000', 4) <= 0) {
            throw new HttpResponseException(ApiResponse::error('Payment amount must be greater than zero.', 422));
        }

        $payment = DB::connection('pgsql')->transaction(function () use ($payload, $actor, $tenant, $direction, $amount, $idempotencyKey, $request): Payment {
            /** @var TreasuryAccount $treasury */
            $treasury = TreasuryAccount::query()->findOrFail($payload['treasury_account_id']);
            $paymentDate = (string) $payload['payment_date'];
            $year = substr($paymentDate, 0, 4);

            /** @var Invoice|null $invoice */
            $invoice = null;
            /** @var Expense|null $expense */
            $expense = null;
            /** @var PurchaseBill|null $purchaseBill */
            $purchaseBill = null;
            /** @var Contact $contact */
            $contact = null;

            if ($direction === Payment::DIRECTION_INBOUND) {
                if (! empty($payload['invoice_id'])) {
                    $invoice = Invoice::query()->whereKey($payload['invoice_id'])->lockForUpdate()->firstOrFail();
                    if (! in_array($invoice->status, [Invoice::STATUS_POSTED, Invoice::STATUS_PARTIALLY_PAID], true)) {
                        throw new HttpResponseException(ApiResponse::error(
                            'لا يمكن تحصيل دفعة إلا على فاتورة مرحّلة غير مسددة بالكامل | Payments can only be applied to posted unpaid invoices.',
                            422
                        ));
                    }
                    if (bccomp($amount, (string) $invoice->balance_due, 4) > 0) {
                        throw new HttpResponseException(ApiResponse::error(
                            "مبلغ التحصيل ({$amount}) يتجاوز الرصيد المتبقي على الفاتورة ({$invoice->balance_due}) | Payment exceeds invoice balance due ({$invoice->balance_due}).",
                            422,
                            ['amount' => ['Payment amount exceeds remaining invoice balance due.']]
                        ));
                    }
                    $contact = Contact::query()->findOrFail($invoice->contact_id);
                } else {
                    $contact = Contact::query()->findOrFail($payload['contact_id']);
                }
            } else {
                if (! empty($payload['purchase_bill_id'])) {
                    $purchaseBill = PurchaseBill::query()->whereKey($payload['purchase_bill_id'])->lockForUpdate()->firstOrFail();
                    if (! in_array($purchaseBill->status, [PurchaseBill::STATUS_POSTED, PurchaseBill::STATUS_PARTIALLY_PAID], true)) {
                        throw new HttpResponseException(ApiResponse::error(
                            'لا يمكن تسجيل سداد إلا على فاتورة مشتريات مرحّلة غير مسددة بالكامل | Payments can only be applied to posted unpaid purchase bills.',
                            422
                        ));
                    }
                    if (bccomp($amount, (string) $purchaseBill->balance_due, 4) > 0) {
                        throw new HttpResponseException(ApiResponse::error(
                            "مبلغ السداد ({$amount}) يتجاوز المتبقي على فاتورة المشتريات ({$purchaseBill->balance_due}) | Payment exceeds purchase bill balance due ({$purchaseBill->balance_due}).",
                            422,
                            ['amount' => ['Payment amount exceeds remaining purchase bill balance due.']]
                        ));
                    }
                    $contact = Contact::query()->findOrFail($purchaseBill->contact_id);
                } elseif (! empty($payload['expense_id'])) {
                    $expense = Expense::query()->whereKey($payload['expense_id'])->lockForUpdate()->firstOrFail();
                    if (! in_array($expense->status, [Expense::STATUS_POSTED, Expense::STATUS_PARTIALLY_PAID], true)) {
                        throw new HttpResponseException(ApiResponse::error(
                            'لا يمكن تسجيل سداد إلا على مصروف/فاتورة مورد مرحّلة غير مسددة | Payments can only be applied to posted unpaid bills.',
                            422
                        ));
                    }
                    if (bccomp($amount, (string) $expense->balance_due, 4) > 0) {
                        throw new HttpResponseException(ApiResponse::error(
                            "مبلغ السداد ({$amount}) يتجاوز المتبقي للمورد ({$expense->balance_due}) | Payment exceeds bill balance due ({$expense->balance_due}).",
                            422,
                            ['amount' => ['Payment amount exceeds remaining expense balance due.']]
                        ));
                    }
                    $contact = Contact::query()->findOrFail($expense->contact_id ?: $payload['contact_id']);
                } else {
                    $contact = Contact::query()->findOrFail($payload['contact_id']);
                }
            }

            $prefixType = $direction === Payment::DIRECTION_INBOUND ? 'REC' : 'PAY';
            DB::connection('pgsql')->select('SELECT pg_advisory_xact_lock(?)', [crc32("pay-seq:{$tenant->id}:{$prefixType}")]);
            $paymentNumber = $this->allocateNextPaymentNumber($prefixType, $year);

            if ($direction === Payment::DIRECTION_INBOUND) {
                $arAccountId = $contact->receivable_account_id ?: $this->requireSystemAccountId('receivable');
                $journalLines = [
                    [
                        'account_id' => $treasury->account_id,
                        'branch_id' => $treasury->branch_id,
                        'description' => "سند قبض {$paymentNumber} من {$contact->name_ar}",
                        'debit' => $amount,
                        'credit' => '0.0000',
                    ],
                    [
                        'account_id' => $arAccountId,
                        'branch_id' => $treasury->branch_id,
                        'description' => "تحصيل ذمم العميل {$contact->name_ar} — {$paymentNumber}",
                        'debit' => '0.0000',
                        'credit' => $amount,
                    ],
                ];
            } else {
                $apAccountId = $contact->payable_account_id ?: $this->requireSystemAccountId('payable');
                $journalLines = [
                    [
                        'account_id' => $apAccountId,
                        'branch_id' => $treasury->branch_id,
                        'description' => "سداد ذمم المورد {$contact->name_ar} — {$paymentNumber}",
                        'debit' => $amount,
                        'credit' => '0.0000',
                    ],
                    [
                        'account_id' => $treasury->account_id,
                        'branch_id' => $treasury->branch_id,
                        'description' => "سند صرف {$paymentNumber} إلى {$contact->name_ar}",
                        'debit' => '0.0000',
                        'credit' => $amount,
                    ],
                ];
            }

            $journal = $this->journalEngine->createAndPost([
                'branch_id' => $payload['branch_id'] ?? $treasury->branch_id,
                'entry_date' => $paymentDate,
                'source_type' => 'payment',
                'description' => ($direction === Payment::DIRECTION_INBOUND
                    ? "سند قبض رقم {$paymentNumber} من العميل {$contact->name_ar}"
                    : "سند صرف رقم {$paymentNumber} للمورد {$contact->name_ar}"),
                'reference' => $payload['reference'] ?? $paymentNumber,
                'currency' => $treasury->currency,
                'lines' => $journalLines,
            ], $actor, $request);

            /** @var Payment $created */
            $created = Payment::query()->create([
                'branch_id' => $payload['branch_id'] ?? $treasury->branch_id,
                'payment_number' => $paymentNumber,
                'direction' => $direction,
                'contact_id' => $contact->id,
                'treasury_account_id' => $treasury->id,
                'payment_method' => (string) ($payload['payment_method'] ?? 'bank_transfer'),
                'payment_date' => $paymentDate,
                'amount' => $amount,
                'currency' => $treasury->currency,
                'exchange_rate' => '1.000000',
                'reference' => $payload['reference'] ?? null,
                'notes' => $payload['notes'] ?? null,
                'invoice_id' => $invoice?->id,
                'expense_id' => $expense?->id,
                'purchase_bill_id' => $purchaseBill?->id,
                'journal_entry_id' => $journal->id,
                'idempotency_key' => $idempotencyKey,
                'created_by' => $actor->id,
            ]);

            // Settle target invoice or expense
            if ($invoice !== null) {
                $newPaid = bcadd((string) $invoice->paid_amount, $amount, 4);
                $newDue = bcsub((string) $invoice->balance_due, $amount, 4);
                $newStatus = bccomp($newDue, '0.0000', 4) === 0
                    ? Invoice::STATUS_PAID
                    : Invoice::STATUS_PARTIALLY_PAID;

                $invoice->update([
                    'paid_amount' => $newPaid,
                    'balance_due' => $newDue,
                    'status' => $newStatus,
                ]);

                ChatterEntry::query()->create([
                    'entity_type' => 'invoice',
                    'entity_id' => $invoice->id,
                    'author_id' => $actor->id,
                    'entry_type' => 'system_log',
                    'body' => "تم تسجيل دفعة تحصيل ({$paymentNumber}) بمبلغ {$amount} {$treasury->currency} — المتبقي: {$newDue}.",
                    'meta' => ['payment_id' => $created->id],
                ]);
            }

            if ($expense !== null) {
                $newPaid = bcadd((string) $expense->paid_amount, $amount, 4);
                $newDue = bcsub((string) $expense->balance_due, $amount, 4);
                $newStatus = bccomp($newDue, '0.0000', 4) === 0
                    ? Expense::STATUS_PAID
                    : Expense::STATUS_PARTIALLY_PAID;

                $expense->update([
                    'paid_amount' => $newPaid,
                    'balance_due' => $newDue,
                    'status' => $newStatus,
                ]);

                ChatterEntry::query()->create([
                    'entity_type' => 'expense',
                    'entity_id' => $expense->id,
                    'author_id' => $actor->id,
                    'entry_type' => 'system_log',
                    'body' => "تم تسجيل سند صرف ({$paymentNumber}) بمبلغ {$amount} {$treasury->currency} — المتبقي: {$newDue}.",
                    'meta' => ['payment_id' => $created->id],
                ]);
            }

            if ($purchaseBill !== null) {
                $newPaid = bcadd((string) $purchaseBill->paid_amount, $amount, 4);
                $newDue = bcsub((string) $purchaseBill->balance_due, $amount, 4);
                $newStatus = bccomp($newDue, '0.0000', 4) === 0
                    ? PurchaseBill::STATUS_PAID
                    : PurchaseBill::STATUS_PARTIALLY_PAID;

                $purchaseBill->update([
                    'paid_amount' => $newPaid,
                    'balance_due' => $newDue,
                    'status' => $newStatus,
                ]);

                ChatterEntry::query()->create([
                    'entity_type' => 'purchase_bill',
                    'entity_id' => $purchaseBill->id,
                    'author_id' => $actor->id,
                    'entry_type' => 'system_log',
                    'body' => "تم تسجيل سند صرف ({$paymentNumber}) بمبلغ {$amount} {$treasury->currency} — المتبقي: {$newDue}.",
                    'meta' => ['payment_id' => $created->id],
                ]);
            }

            $this->auditLogger->record(
                event: $direction === Payment::DIRECTION_INBOUND ? 'operations.receipt.created' : 'operations.payment.created',
                actor: $actor,
                auditable: $created,
                newValues: [
                    'payment_number' => $paymentNumber,
                    'amount' => $amount,
                    'invoice_id' => $invoice?->id,
                    'expense_id' => $expense?->id,
                    'journal_entry_id' => $journal->id,
                ],
                request: $request,
                tenantId: $tenant->id,
            );

            return $created->load([
                'contact:id,code,name_ar,name_en',
                'treasuryAccount:id,name_ar,name_en,type',
                'invoice:id,invoice_number,status,paid_amount,balance_due',
                'expense:id,expense_number,status,paid_amount,balance_due',
                'journalEntry:id,entry_number,status',
            ]);
        });

        $this->metricsService->invalidateCache($tenant->id);

        return $payment;
    }

    private function allocateNextPaymentNumber(string $prefixType, string $year): string
    {
        $prefix = "{$prefixType}-{$year}-";
        $latest = Payment::query()
            ->where('payment_number', 'like', $prefix.'%')
            ->orderByDesc('payment_number')
            ->value('payment_number');

        $next = 1;
        if (is_string($latest) && preg_match('/^[A-Z]+-\d{4}-(\d+)$/', $latest, $m)) {
            $next = ((int) $m[1]) + 1;
        }

        return sprintf('%s-%s-%04d', $prefixType, $year, $next);
    }

    private function requireSystemAccountId(string $subType): string
    {
        $id = Account::query()
            ->where('sub_type', $subType)
            ->where('is_group', false)
            ->orderBy('code')
            ->value('id');

        if ($id === null) {
            throw new HttpResponseException(ApiResponse::error("Required system account [{$subType}] not found.", 422));
        }

        return $id;
    }
}
