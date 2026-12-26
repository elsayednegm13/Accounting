<?php

namespace App\Services\Accounting;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Models\Account;
use App\Models\AccountingPeriod;
use App\Models\ChatterEntry;
use App\Models\CostCenter;
use App\Models\JournalEntry;
use App\Models\JournalEntryLine;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class JournalEngineService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AccountingMetricsService $metricsService,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function resolveOpenPeriodForDate(string $entryDate): AccountingPeriod
    {
        /** @var AccountingPeriod|null $period */
        $period = AccountingPeriod::query()
            ->with('fiscalYear')
            ->whereDate('start_date', '<=', $entryDate)
            ->whereDate('end_date', '>=', $entryDate)
            ->first();

        if ($period === null) {
            throw new HttpResponseException(ApiResponse::error(
                "لا توجد فترة محاسبية مفتوحة تغطي التاريخ {$entryDate} | No accounting period covers date {$entryDate}.",
                422,
                ['entry_date' => ['No accounting period covers the selected date.']]
            ));
        }

        if ($period->status !== AccountingPeriod::STATUS_OPEN || $period->fiscalYear?->status !== 'open') {
            throw new HttpResponseException(ApiResponse::error(
                "الفترة المحاسبية ({$period->name_ar}) مقفلة ولا يُسمح بالترحيل فيها | Accounting period ({$period->name_en}) is locked.",
                422,
                ['entry_date' => ['Accounting period is locked.']]
            ));
        }

        return $period;
    }

    /**
     * Validate and normalize lines using bcmath (scale 4) with zero floating-point math.
     *
     * @param  list<array<string, mixed>>  $rawLines
     * @return array{
     *   lines: list<array<string, mixed>>,
     *   total_debit: string,
     *   total_credit: string
     * }
     */
    public function validateAndNormalizeLines(array $rawLines, string $currency, string $exchangeRate): array
    {
        if (count($rawLines) < 2) {
            throw new HttpResponseException(ApiResponse::error(
                'يجب أن يحتوي القيد المحاسبي على سطرين على الأقل | Journal entry must contain at least 2 lines.',
                422,
                ['lines' => ['At least 2 journal lines are required.']]
            ));
        }

        $accountIds = array_values(array_unique(array_map(
            static fn (array $l): string => (string) ($l['account_id'] ?? ''),
            $rawLines
        )));

        $accounts = Account::query()
            ->whereIn('id', $accountIds)
            ->get()
            ->keyBy('id');

        $costCenterIds = array_values(array_unique(array_filter(array_map(
            static fn (array $l): ?string => ! empty($l['cost_center_id']) ? (string) $l['cost_center_id'] : null,
            $rawLines
        ))));
        $validCostCenters = $costCenterIds !== []
            ? CostCenter::query()->whereIn('id', $costCenterIds)->pluck('id')->all()
            : [];
        $validCostCenterMap = array_flip($validCostCenters);

        $normalized = [];
        $totalDebit = '0.0000';
        $totalCredit = '0.0000';
        $rate = $this->normalizeDecimal($exchangeRate, 6);

        if (bccomp($rate, '0.000000', 6) <= 0) {
            throw new HttpResponseException(ApiResponse::error('Exchange rate must be greater than zero.', 422));
        }

        foreach ($rawLines as $idx => $line) {
            $accId = (string) ($line['account_id'] ?? '');
            /** @var Account|null $account */
            $account = $accounts->get($accId);

            if ($account === null) {
                throw new HttpResponseException(ApiResponse::error(
                    'أحد الحسابات المختارة غير موجود في هذه الشركة | One or more selected accounts do not exist.',
                    422,
                    ['lines' => ["Line ".($idx + 1).': account not found.']]
                ));
            }

            if ($account->is_group) {
                throw new HttpResponseException(ApiResponse::error(
                    "لا يُسمح بالترحيل على حساب رئيسي ({$account->code} - {$account->name_ar}) | Cannot post to group account ({$account->code}).",
                    422,
                    ['lines' => ["Line ".($idx + 1).': cannot post to group account.']]
                ));
            }

            if (! $account->is_active) {
                throw new HttpResponseException(ApiResponse::error(
                    "الحساب ({$account->code}) غير نشط | Account ({$account->code}) is inactive.",
                    422
                ));
            }

            $debit = $this->normalizeDecimal((string) ($line['debit'] ?? '0'), 4);
            $credit = $this->normalizeDecimal((string) ($line['credit'] ?? '0'), 4);

            if (bccomp($debit, '0.0000', 4) < 0 || bccomp($credit, '0.0000', 4) < 0) {
                throw new HttpResponseException(ApiResponse::error('Debit and credit amounts must be non-negative.', 422));
            }

            $hasDebit = bccomp($debit, '0.0000', 4) > 0;
            $hasCredit = bccomp($credit, '0.0000', 4) > 0;

            if (($hasDebit && $hasCredit) || (! $hasDebit && ! $hasCredit)) {
                throw new HttpResponseException(ApiResponse::error(
                    'كل سطر يجب أن يحتوي إما مبلغ مدين أو دائن فقط (أكبر من صفر) | Each line must have either debit > 0 or credit > 0 exclusively.',
                    422,
                    ['lines' => ['Line '.($idx + 1).': specify exclusively debit or credit > 0.']]
                ));
            }

            $baseDebit = $hasDebit ? bcmul($debit, $rate, 4) : '0.0000';
            $baseCredit = $hasCredit ? bcmul($credit, $rate, 4) : '0.0000';

            $totalDebit = bcadd($totalDebit, $baseDebit, 4);
            $totalCredit = bcadd($totalCredit, $baseCredit, 4);

            $lineCostCenterId = ! empty($line['cost_center_id']) ? (string) $line['cost_center_id'] : null;
            if ($lineCostCenterId !== null && ! isset($validCostCenterMap[$lineCostCenterId])) {
                throw new HttpResponseException(ApiResponse::error(
                    'مركز التكلفة المحدد غير موجود في هذه الشركة | Selected cost center does not exist in this company.',
                    422,
                    ['lines' => ['Line '.($idx + 1).': cost center not found.']]
                ));
            }

            $normalized[] = [
                'line_number' => $idx + 1,
                'account_id' => $account->id,
                'branch_id' => $line['branch_id'] ?? null,
                'cost_center_id' => $lineCostCenterId,
                'description' => isset($line['description']) ? trim((string) $line['description']) : null,
                'debit' => $debit,
                'credit' => $credit,
                'currency' => $currency,
                'exchange_rate' => $rate,
                'base_debit' => $baseDebit,
                'base_credit' => $baseCredit,
                'meta' => is_array($line['meta'] ?? null) ? $line['meta'] : [],
            ];
        }

        if (bccomp($totalDebit, '0.0000', 4) <= 0 || bccomp($totalDebit, $totalCredit, 4) !== 0) {
            throw new HttpResponseException(ApiResponse::error(
                "القيد غير متوازن (المدين {$totalDebit} ≠ الدائن {$totalCredit}) | Journal entry is not balanced (Debit {$totalDebit} != Credit {$totalCredit}).",
                422,
                ['lines' => ['Total debit must equal total credit and be greater than zero.']]
            ));
        }

        return [
            'lines' => $normalized,
            'total_debit' => $totalDebit,
            'total_credit' => $totalCredit,
        ];
    }

    /**
     * Create a balanced draft journal entry (validated against open period & active non-group accounts).
     *
     * @param  array<string, mixed>  $payload
     */
    public function createDraft(array $payload, User $actor): JournalEntry
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $entryDate = (string) $payload['entry_date'];
        $period = $this->resolveOpenPeriodForDate($entryDate);
        $currency = strtoupper((string) ($payload['currency'] ?? $tenant->currency ?? 'SAR'));
        $exchangeRate = (string) ($payload['exchange_rate'] ?? '1.000000');
        $validated = $this->validateAndNormalizeLines($payload['lines'] ?? [], $currency, $exchangeRate);

        return DB::connection('pgsql')->transaction(function () use (
            $payload,
            $actor,
            $period,
            $entryDate,
            $currency,
            $exchangeRate,
            $validated
        ): JournalEntry {
            $year = substr($entryDate, 0, 4);
            $draftNumber = 'DRAFT-'.$year.'-'.strtoupper(Str::random(6));

            /** @var JournalEntry $entry */
            $entry = JournalEntry::query()->create([
                'branch_id' => $payload['branch_id'] ?? null,
                'entry_number' => $draftNumber,
                'entry_date' => $entryDate,
                'period_id' => $period->id,
                'source_type' => (string) ($payload['source_type'] ?? 'manual'),
                'source_id' => $payload['source_id'] ?? null,
                'status' => JournalEntry::STATUS_DRAFT,
                'description' => trim((string) $payload['description']),
                'reference' => isset($payload['reference']) && trim((string) $payload['reference']) !== ''
                    ? trim((string) $payload['reference'])
                    : null,
                'currency' => $currency,
                'exchange_rate' => $this->normalizeDecimal($exchangeRate, 6),
                'total_debit' => $validated['total_debit'],
                'total_credit' => $validated['total_credit'],
                'idempotency_key' => $payload['idempotency_key'] ?? null,
                'reversed_entry_id' => $payload['reversed_entry_id'] ?? null,
                'created_by' => $actor->id,
            ]);

            foreach ($validated['lines'] as $lineData) {
                JournalEntryLine::query()->create(array_merge($lineData, [
                    'journal_entry_id' => $entry->id,
                ]));
            }

            return $entry->load(['lines.account:id,code,name_ar,name_en,type', 'period']);
        });
    }

    /**
     * Update an existing draft journal entry (strictly forbidden for posted/reversed entries).
     *
     * @param  array<string, mixed>  $payload
     */
    public function updateDraft(JournalEntry $entry, array $payload, User $actor): JournalEntry
    {
        if ($entry->status !== JournalEntry::STATUS_DRAFT) {
            throw new HttpResponseException(ApiResponse::error(
                'لا يُسمح بتعديل قيد مرحّل أو معكوس | Posted or reversed journal entries are immutable.',
                422
            ));
        }

        $entryDate = (string) ($payload['entry_date'] ?? $entry->entry_date->format('Y-m-d'));
        $period = $this->resolveOpenPeriodForDate($entryDate);
        $currency = strtoupper((string) ($payload['currency'] ?? $entry->currency));
        $exchangeRate = (string) ($payload['exchange_rate'] ?? $entry->exchange_rate);

        $linesInput = $payload['lines'] ?? null;
        $validatedLines = is_array($linesInput)
            ? $this->validateAndNormalizeLines($linesInput, $currency, $exchangeRate)
            : null;

        return DB::connection('pgsql')->transaction(function () use (
            $entry,
            $payload,
            $period,
            $entryDate,
            $currency,
            $exchangeRate,
            $validatedLines
        ): JournalEntry {
            $update = [
                'branch_id' => array_key_exists('branch_id', $payload) ? $payload['branch_id'] : $entry->branch_id,
                'entry_date' => $entryDate,
                'period_id' => $period->id,
                'description' => array_key_exists('description', $payload) ? trim((string) $payload['description']) : $entry->description,
                'reference' => array_key_exists('reference', $payload) ? ($payload['reference'] ?: null) : $entry->reference,
                'currency' => $currency,
                'exchange_rate' => $this->normalizeDecimal($exchangeRate, 6),
            ];

            if ($validatedLines !== null) {
                $entry->lines()->delete();
                foreach ($validatedLines['lines'] as $lineData) {
                    JournalEntryLine::query()->create(array_merge($lineData, [
                        'journal_entry_id' => $entry->id,
                    ]));
                }
                $update['total_debit'] = $validatedLines['total_debit'];
                $update['total_credit'] = $validatedLines['total_credit'];
            }

            $entry->update($update);

            return $entry->fresh(['lines.account:id,code,name_ar,name_en,type', 'period']);
        });
    }

    public function deleteDraft(JournalEntry $entry): void
    {
        if ($entry->status !== JournalEntry::STATUS_DRAFT) {
            throw new HttpResponseException(ApiResponse::error(
                'لا يُسمح بحذف قيد مرحّل أو معكوس | Posted or reversed journal entries cannot be deleted.',
                422
            ));
        }

        $entry->delete();
    }

    /**
     * Atomically post a draft journal entry: allocates sequential `JE-{YEAR}-{0001}`,
     * verifies period lock & balance (enforced again by PostgreSQL Trigger), writes Audit + Chatter,
     * and invalidates Redis accounting metrics cache.
     */
    public function post(JournalEntry $entry, User $actor, ?Request $request = null): JournalEntry
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $posted = DB::connection('pgsql')->transaction(function () use ($entry, $actor, $tenant, $request): JournalEntry {
            /** @var JournalEntry $locked */
            $locked = JournalEntry::query()->whereKey($entry->id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== JournalEntry::STATUS_DRAFT) {
                throw new HttpResponseException(ApiResponse::error(
                    'القيد مرحّل بالفعل أو معكوس | Journal entry is already posted or reversed.',
                    422
                ));
            }

            $entryDateStr = $locked->entry_date->format('Y-m-d');
            $period = $this->resolveOpenPeriodForDate($entryDateStr);

            $lines = $locked->lines()->with('account')->get();
            if ($lines->count() < 2) {
                throw new HttpResponseException(ApiResponse::error('Journal entry requires at least 2 lines.', 422));
            }

            $sumDebit = '0.0000';
            $sumCredit = '0.0000';
            foreach ($lines as $line) {
                if ($line->account === null || $line->account->is_group) {
                    throw new HttpResponseException(ApiResponse::error('Cannot post to a group account.', 422));
                }
                $sumDebit = bcadd($sumDebit, (string) $line->base_debit, 4);
                $sumCredit = bcadd($sumCredit, (string) $line->base_credit, 4);
            }

            if (bccomp($sumDebit, '0.0000', 4) <= 0 || bccomp($sumDebit, $sumCredit, 4) !== 0) {
                throw new HttpResponseException(ApiResponse::error('Journal entry is not balanced.', 422));
            }

            $year = substr($entryDateStr, 0, 4);
            $sequentialNumber = $this->allocateNextPostedEntryNumber($tenant->id, $year);

            $locked->update([
                'entry_number' => $sequentialNumber,
                'period_id' => $period->id,
                'total_debit' => $sumDebit,
                'total_credit' => $sumCredit,
                'status' => JournalEntry::STATUS_POSTED,
                'posted_at' => now(),
                'posted_by' => $actor->id,
            ]);

            ChatterEntry::query()->create([
                'entity_type' => 'journal_entry',
                'entity_id' => $locked->id,
                'author_id' => $actor->id,
                'entry_type' => 'system_log',
                'body' => "تم ترحيل القيد المحاسبي {$sequentialNumber} بمبلغ {$sumDebit} {$locked->currency} | Journal entry posted.",
                'meta' => [
                    'entry_number' => $sequentialNumber,
                    'total_debit' => $sumDebit,
                ],
            ]);

            $this->auditLogger->record(
                event: 'accounting.journal.posted',
                actor: $actor,
                auditable: $locked,
                newValues: [
                    'entry_number' => $sequentialNumber,
                    'entry_date' => $entryDateStr,
                    'source_type' => $locked->source_type,
                    'total_debit' => $sumDebit,
                    'total_credit' => $sumCredit,
                ],
                request: $request,
                tenantId: $tenant->id,
            );

            return $locked->fresh(['lines.account:id,code,name_ar,name_en,type', 'period', 'postedBy:id,name,email']);
        });

        $this->metricsService->invalidateCache($tenant->id);

        return $posted;
    }

    /**
     * Create and immediately post a journal entry atomically with optional idempotency_key protection.
     *
     * @param  array<string, mixed>  $payload
     */
    public function createAndPost(array $payload, User $actor, ?Request $request = null): JournalEntry
    {
        $idempotencyKey = isset($payload['idempotency_key']) && trim((string) $payload['idempotency_key']) !== ''
            ? trim((string) $payload['idempotency_key'])
            : null;

        if ($idempotencyKey !== null) {
            /** @var JournalEntry|null $existing */
            $existing = JournalEntry::query()
                ->where('idempotency_key', $idempotencyKey)
                ->with(['lines.account:id,code,name_ar,name_en,type', 'period'])
                ->first();

            if ($existing !== null) {
                return $existing;
            }
        }

        return DB::connection('pgsql')->transaction(function () use ($payload, $actor, $request, $idempotencyKey): JournalEntry {
            if ($idempotencyKey !== null) {
                $existing = JournalEntry::query()
                    ->where('idempotency_key', $idempotencyKey)
                    ->with(['lines.account:id,code,name_ar,name_en,type', 'period'])
                    ->first();

                if ($existing !== null) {
                    return $existing;
                }
            }

            $draft = $this->createDraft($payload, $actor);

            return $this->post($draft, $actor, $request);
        });
    }

    /**
     * Reverse a posted journal entry by generating and posting an exact mirror entry (Debit <-> Credit).
     */
    public function reverse(
        JournalEntry $entry,
        string $reversalDate,
        string $reason,
        User $actor,
        ?Request $request = null
    ): JournalEntry {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $result = DB::connection('pgsql')->transaction(function () use ($entry, $reversalDate, $reason, $actor, $tenant, $request): JournalEntry {
            /** @var JournalEntry $original */
            $original = JournalEntry::query()
                ->whereKey($entry->id)
                ->with('lines')
                ->lockForUpdate()
                ->firstOrFail();

            if ($original->status !== JournalEntry::STATUS_POSTED) {
                throw new HttpResponseException(ApiResponse::error(
                    'يمكن عكس القيود المرحّلة فقط | Only posted journal entries can be reversed.',
                    422
                ));
            }

            // Ensure reversal date falls in an open period
            $this->resolveOpenPeriodForDate($reversalDate);

            $mirrorLines = [];
            foreach ($original->lines as $line) {
                $mirrorLines[] = [
                    'account_id' => $line->account_id,
                    'branch_id' => $line->branch_id,
                    'description' => $line->description ? "عكس | Reversal: {$line->description}" : null,
                    'debit' => (string) $line->credit,
                    'credit' => (string) $line->debit,
                    'meta' => ['reverses_line_id' => $line->id],
                ];
            }

            $reversalDraft = $this->createDraft([
                'branch_id' => $original->branch_id,
                'entry_date' => $reversalDate,
                'source_type' => 'reversal',
                'source_id' => $original->id,
                'description' => "قيد عكسي للقيد {$original->entry_number} — {$reason} | Reversal of {$original->entry_number}: {$reason}",
                'reference' => $original->entry_number,
                'currency' => $original->currency,
                'exchange_rate' => (string) $original->exchange_rate,
                'reversed_entry_id' => $original->id,
                'lines' => $mirrorLines,
            ], $actor);

            $reversalPosted = $this->post($reversalDraft, $actor, $request);

            // Transition original entry posted -> reversed (explicitly permitted by PostgreSQL trigger)
            $original->update([
                'status' => JournalEntry::STATUS_REVERSED,
                'reversal_entry_id' => $reversalPosted->id,
            ]);

            ChatterEntry::query()->create([
                'entity_type' => 'journal_entry',
                'entity_id' => $original->id,
                'author_id' => $actor->id,
                'entry_type' => 'system_log',
                'body' => "تم عكس القيد عبر القيد العكسي {$reversalPosted->entry_number}. السبب: {$reason} | Reversed by {$reversalPosted->entry_number}.",
                'meta' => ['reversal_entry_id' => $reversalPosted->id, 'reason' => $reason],
            ]);

            $this->auditLogger->record(
                event: 'accounting.journal.reversed',
                actor: $actor,
                auditable: $original,
                oldValues: ['status' => JournalEntry::STATUS_POSTED],
                newValues: [
                    'status' => JournalEntry::STATUS_REVERSED,
                    'reversal_entry_id' => $reversalPosted->id,
                    'reversal_entry_number' => $reversalPosted->entry_number,
                    'reason' => $reason,
                ],
                request: $request,
                tenantId: $tenant->id,
            );

            return $reversalPosted;
        });

        $this->metricsService->invalidateCache($tenant->id);

        return $result;
    }

    private function allocateNextPostedEntryNumber(string $tenantId, string $year): string
    {
        $lockKey = crc32("je-seq:{$tenantId}:{$year}");
        DB::connection('pgsql')->select('SELECT pg_advisory_xact_lock(?)', [$lockKey]);

        $prefix = "JE-{$year}-";
        $latest = JournalEntry::query()
            ->where('entry_number', 'like', $prefix.'%')
            ->orderByDesc('entry_number')
            ->value('entry_number');

        $nextSeq = 1;
        if (is_string($latest) && preg_match('/^JE-\d{4}-(\d+)$/', $latest, $m)) {
            $nextSeq = ((int) $m[1]) + 1;
        }

        return sprintf('JE-%s-%04d', $year, $nextSeq);
    }

    private function normalizeDecimal(string $value, int $scale): string
    {
        $trimmed = trim($value);
        if ($trimmed === '' || ! preg_match('/^-?\d+(?:\.\d+)?$/', $trimmed)) {
            throw new HttpResponseException(ApiResponse::error("Invalid decimal amount [{$value}].", 422));
        }

        return bcadd($trimmed, '0', $scale);
    }
}
