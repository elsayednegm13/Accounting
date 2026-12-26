<?php

namespace App\Services\Operations;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Models\Account;
use App\Models\ChatterEntry;
use App\Models\CompanyPartner;
use App\Models\Contact;
use App\Models\CostCenter;
use App\Models\Expense;
use App\Models\ExpenseLine;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\TenantFile;
use App\Models\TreasuryAccount;
use App\Models\User;
use App\Services\Accounting\AccountingMetricsService;
use App\Services\Accounting\JournalEngineService;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ExpenseService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly LineCalculationService $calc,
        private readonly JournalEngineService $journalEngine,
        private readonly AccountingMetricsService $metricsService,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $payload
     */
    public function createDraft(array $payload, User $actor): Expense
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $paymentSource = (string) ($payload['payment_source'] ?? Expense::SOURCE_PAYABLE);
        $this->validatePaymentSourceReferences($paymentSource, $payload);

        if (! empty($payload['receipt_file_id']) && ! TenantFile::query()->whereKey($payload['receipt_file_id'])->exists()) {
            throw new HttpResponseException(ApiResponse::error('Receipt file not found in this company.', 422));
        }

        if (! empty($payload['cost_center_id']) && ! CostCenter::query()->whereKey($payload['cost_center_id'])->exists()) {
            throw new HttpResponseException(ApiResponse::error('Cost center not found in this company.', 422));
        }

        $expenseDate = (string) $payload['expense_date'];
        $currency = strtoupper((string) ($payload['currency'] ?? $tenant->currency ?? 'SAR'));
        $exchangeRate = $this->calc->roundHalfUp((string) ($payload['exchange_rate'] ?? '1'), 6);
        $prepared = $this->prepareLines($payload['lines'] ?? []);

        return DB::connection('pgsql')->transaction(function () use (
            $payload,
            $actor,
            $paymentSource,
            $expenseDate,
            $currency,
            $exchangeRate,
            $prepared
        ): Expense {
            $draftNumber = 'DRAFT-EXP-'.substr($expenseDate, 0, 4).'-'.strtoupper(Str::random(6));

            /** @var Expense $expense */
            $expense = Expense::query()->create([
                'branch_id' => $payload['branch_id'] ?? null,
                'cost_center_id' => $payload['cost_center_id'] ?? null,
                'contact_id' => $payload['contact_id'] ?? null,
                'expense_number' => $draftNumber,
                'expense_type' => (string) ($payload['expense_type'] ?? Expense::TYPE_DIRECT),
                'vendor_invoice_number' => $payload['vendor_invoice_number'] ?? null,
                'expense_date' => $expenseDate,
                'due_date' => $payload['due_date'] ?? $expenseDate,
                'status' => Expense::STATUS_DRAFT,
                'payment_source' => $paymentSource,
                'treasury_account_id' => $paymentSource === Expense::SOURCE_TREASURY ? ($payload['treasury_account_id'] ?? null) : null,
                'company_partner_id' => $paymentSource === Expense::SOURCE_PARTNER ? ($payload['company_partner_id'] ?? null) : null,
                'receipt_file_id' => $payload['receipt_file_id'] ?? null,
                'currency' => $currency,
                'exchange_rate' => $exchangeRate,
                'subtotal' => $prepared['totals']['subtotal'],
                'tax_total' => $prepared['totals']['tax_total'],
                'total' => $prepared['totals']['total'],
                'paid_amount' => '0.0000',
                'balance_due' => $prepared['totals']['total'],
                'notes' => $payload['notes'] ?? null,
                'idempotency_key' => $payload['idempotency_key'] ?? null,
                'created_by' => $actor->id,
            ]);

            foreach ($prepared['lines'] as $lineData) {
                ExpenseLine::query()->create(array_merge($lineData, ['expense_id' => $expense->id]));
            }

            return $expense->load(['contact', 'treasuryAccount', 'partner', 'lines.account:id,code,name_ar,name_en']);
        });
    }

    /**
     * Post an expense/supplier bill and generate automated balanced journal entry:
     * - Debit Expense Accounts + Debit Input VAT (1140)
     * - Credit Accounts Payable (2111) OR Treasury Account (paid) OR Partner Current Account (paid)
     */
    public function post(Expense $expense, User $actor, ?Request $request = null): Expense
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $posted = DB::connection('pgsql')->transaction(function () use ($expense, $actor, $tenant, $request): Expense {
            /** @var Expense $locked */
            $locked = Expense::query()
                ->whereKey($expense->id)
                ->with(['contact', 'treasuryAccount', 'partner', 'lines.account'])
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->status !== Expense::STATUS_DRAFT) {
                throw new HttpResponseException(ApiResponse::error('Expense is already posted.', 422));
            }

            if ($locked->lines->isEmpty() || bccomp((string) $locked->total, '0.0000', 4) <= 0) {
                throw new HttpResponseException(ApiResponse::error('Expense must have at least one line with total > 0.', 422));
            }

            DB::connection('pgsql')->select('SELECT pg_advisory_xact_lock(?)', [crc32("exp-seq:{$tenant->id}")]);
            $expDateStr = $locked->expense_date->format('Y-m-d');
            $year = substr($expDateStr, 0, 4);
            $expNumber = $this->allocateNextExpenseNumber($year);

            // Credit account depends on payment_source (payable | treasury | partner)
            if ($locked->payment_source === Expense::SOURCE_TREASURY) {
                if ($locked->treasuryAccount === null) {
                    throw new HttpResponseException(ApiResponse::error('Treasury account is required for treasury-paid expense.', 422));
                }
                $creditAccountId = $locked->treasuryAccount->account_id;
                $creditLabel = "مدفوع من {$locked->treasuryAccount->name_ar} — {$expNumber}";
                $isImmediatelyPaid = true;
            } elseif ($locked->payment_source === Expense::SOURCE_PARTNER) {
                if ($locked->partner === null) {
                    throw new HttpResponseException(ApiResponse::error('Partner is required for partner-pocket expense.', 422));
                }
                $creditAccountId = $locked->partner->current_account_id;
                $creditLabel = "مدفوع من جيب الشريك {$locked->partner->name_ar} (جاري الشريك) — {$expNumber}";
                $isImmediatelyPaid = true;
            } else {
                $creditAccountId = $locked->contact?->payable_account_id
                    ?: $this->requireSystemAccountId('payable');
                $creditLabel = "ذمم الموردين — {$expNumber}";
                $isImmediatelyPaid = false;
            }

            $journalLines = [];
            foreach ($locked->lines as $line) {
                if (bccomp((string) $line->taxable_amount, '0.0000', 4) > 0) {
                    $journalLines[] = [
                        'account_id' => $line->account_id,
                        'branch_id' => $locked->branch_id,
                        'cost_center_id' => $locked->cost_center_id,
                        'description' => "{$line->description} — {$expNumber}",
                        'debit' => (string) $line->taxable_amount,
                        'credit' => '0.0000',
                    ];
                }
            }

            if (bccomp((string) $locked->tax_total, '0.0000', 4) > 0) {
                $vatInputAccountId = $this->requireSystemAccountId('vat_input');
                $journalLines[] = [
                    'account_id' => $vatInputAccountId,
                    'branch_id' => $locked->branch_id,
                    'cost_center_id' => $locked->cost_center_id,
                    'description' => "ضريبة القيمة المضافة مدخلات — {$expNumber}",
                    'debit' => (string) $locked->tax_total,
                    'credit' => '0.0000',
                ];
            }

            $journalLines[] = [
                'account_id' => $creditAccountId,
                'branch_id' => $locked->branch_id,
                'cost_center_id' => $locked->cost_center_id,
                'description' => $creditLabel,
                'debit' => '0.0000',
                'credit' => (string) $locked->total,
            ];

            $journal = $this->journalEngine->createAndPost([
                'branch_id' => $locked->branch_id,
                'entry_date' => $expDateStr,
                'source_type' => 'expense',
                'source_id' => $locked->id,
                'description' => "مصروف/فاتورة مورد رقم {$expNumber}".($locked->contact ? " — {$locked->contact->name_ar}" : ''),
                'reference' => $locked->vendor_invoice_number ?: $expNumber,
                'currency' => $locked->currency,
                'exchange_rate' => (string) $locked->exchange_rate,
                'lines' => $journalLines,
            ], $actor, $request);

            $locked->update([
                'expense_number' => $expNumber,
                'status' => $isImmediatelyPaid ? Expense::STATUS_PAID : Expense::STATUS_POSTED,
                'paid_amount' => $isImmediatelyPaid ? (string) $locked->total : '0.0000',
                'balance_due' => $isImmediatelyPaid ? '0.0000' : (string) $locked->total,
                'journal_entry_id' => $journal->id,
                'posted_at' => now(),
                'posted_by' => $actor->id,
            ]);

            ChatterEntry::query()->create([
                'entity_type' => 'expense',
                'entity_id' => $locked->id,
                'author_id' => $actor->id,
                'entry_type' => 'system_log',
                'body' => "تم ترحيل المصروف {$expNumber} ({$locked->payment_source}) وتوليد القيد المحاسبي {$journal->entry_number}.",
                'meta' => ['journal_entry_id' => $journal->id],
            ]);

            $this->auditLogger->record(
                event: 'operations.expense.posted',
                actor: $actor,
                auditable: $locked,
                newValues: [
                    'expense_number' => $expNumber,
                    'payment_source' => $locked->payment_source,
                    'total' => (string) $locked->total,
                    'journal_entry_id' => $journal->id,
                ],
                request: $request,
                tenantId: $tenant->id,
            );

            return $locked->fresh([
                'contact',
                'treasuryAccount',
                'partner',
                'receiptFile',
                'lines.account:id,code,name_ar,name_en',
                'journalEntry:id,entry_number,status,total_debit,total_credit',
            ]);
        });

        $this->metricsService->invalidateCache($tenant->id);

        return $posted;
    }

    public function deleteDraft(Expense $expense): void
    {
        if ($expense->status !== Expense::STATUS_DRAFT) {
            throw new HttpResponseException(ApiResponse::error('Posted expenses cannot be deleted.', 422));
        }
        $expense->delete();
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function validatePaymentSourceReferences(string $source, array $payload): void
    {
        if ($source === Expense::SOURCE_TREASURY) {
            if (empty($payload['treasury_account_id']) || ! TreasuryAccount::query()->whereKey($payload['treasury_account_id'])->exists()) {
                throw new HttpResponseException(ApiResponse::error('Valid treasury_account_id is required when payment_source is treasury.', 422));
            }
        } elseif ($source === Expense::SOURCE_PARTNER) {
            if (empty($payload['company_partner_id']) || ! CompanyPartner::query()->whereKey($payload['company_partner_id'])->exists()) {
                throw new HttpResponseException(ApiResponse::error('Valid company_partner_id is required when payment_source is partner.', 422));
            }
        } elseif ($source === Expense::SOURCE_PAYABLE && ! empty($payload['contact_id'])) {
            if (! Contact::query()->whereKey($payload['contact_id'])->exists()) {
                throw new HttpResponseException(ApiResponse::error('Selected supplier contact not found.', 422));
            }
        }
    }

    /**
     * @param  list<array<string, mixed>>  $rawLines
     * @return array{lines: list<array<string, mixed>>, totals: array<string, string>}
     */
    private function prepareLines(array $rawLines): array
    {
        if (count($rawLines) < 1) {
            throw new HttpResponseException(ApiResponse::error('At least one expense line is required.', 422));
        }

        $taxRatesById = TaxRate::query()->get()->keyBy('id');
        $accountsById = Account::query()->where('is_group', false)->get()->keyBy('id');

        $prepared = [];
        $subtotal = '0.0000';
        $taxTotal = '0.0000';
        $total = '0.0000';

        foreach ($rawLines as $idx => $raw) {
            $accId = (string) ($raw['account_id'] ?? '');
            if (! $accountsById->has($accId)) {
                throw new HttpResponseException(ApiResponse::error('Line '.($idx + 1).': valid non-group expense account is required.', 422));
            }

            /** @var TaxRate|null $taxModel */
            $taxModel = ! empty($raw['tax_rate_id']) ? $taxRatesById->get($raw['tax_rate_id']) : null;
            $rateVal = isset($raw['tax_rate']) ? (string) $raw['tax_rate'] : ($taxModel ? (string) $taxModel->rate : '0');

            $calc = $this->calc->calculateLine(
                quantity: (string) ($raw['quantity'] ?? '1'),
                unitPrice: (string) ($raw['unit_price'] ?? '0'),
                discountType: 'none',
                discountValue: '0',
                taxRate: $rateVal,
                taxInclusive: (bool) ($raw['tax_inclusive'] ?? false),
            );

            $subtotal = bcadd($subtotal, $calc['taxable_amount'], 4);
            $taxTotal = bcadd($taxTotal, $calc['tax_amount'], 4);
            $total = bcadd($total, $calc['total'], 4);

            $prepared[] = [
                'line_number' => $idx + 1,
                'account_id' => $accId,
                'description' => trim((string) ($raw['description'] ?? 'Expense item')),
                'quantity' => $calc['quantity'],
                'unit_price' => $calc['unit_price'],
                'tax_rate_id' => $taxModel?->id,
                'tax_rate' => $calc['tax_rate'],
                'tax_inclusive' => $calc['tax_inclusive'],
                'taxable_amount' => $calc['taxable_amount'],
                'tax_amount' => $calc['tax_amount'],
                'total' => $calc['total'],
            ];
        }

        return [
            'lines' => $prepared,
            'totals' => [
                'subtotal' => $subtotal,
                'tax_total' => $taxTotal,
                'total' => $total,
            ],
        ];
    }

    private function allocateNextExpenseNumber(string $year): string
    {
        $prefix = "EXP-{$year}-";
        $latest = Expense::query()
            ->where('expense_number', 'like', $prefix.'%')
            ->orderByDesc('expense_number')
            ->value('expense_number');

        $next = 1;
        if (is_string($latest) && preg_match('/^EXP-\d{4}-(\d+)$/', $latest, $m)) {
            $next = ((int) $m[1]) + 1;
        }

        return sprintf('EXP-%s-%04d', $year, $next);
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
