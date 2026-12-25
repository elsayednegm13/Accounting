<?php

namespace App\Services\Accounting;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Models\Account;
use App\Models\JournalEntry;
use App\Models\Tenant;
use App\Models\TreasuryAccount;
use App\Models\User;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class TreasuryService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly JournalEngineService $journalEngine,
        private readonly AccountingMetricsService $metricsService,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * Create a new treasury/bank/mada account, auto-provisioning a child COA account under 1110 if omitted,
     * and optionally posting an opening balance journal entry.
     *
     * @param  array<string, mixed>  $data
     * @return array{treasury: TreasuryAccount, opening_journal: ?JournalEntry}
     */
    public function createAccount(array $data, User $actor, ?Request $request = null): array
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        $currency = strtoupper((string) ($data['currency'] ?? $tenant->currency ?? 'SAR'));
        $openingBalance = bcadd((string) ($data['opening_balance'] ?? '0'), '0', 4);

        if (bccomp($openingBalance, '0.0000', 4) < 0) {
            throw new HttpResponseException(ApiResponse::error('Opening balance cannot be negative.', 422));
        }

        $result = DB::connection('pgsql')->transaction(function () use ($data, $actor, $tenant, $currency, $openingBalance, $request): array {
            $accountId = $data['account_id'] ?? null;

            if (empty($accountId)) {
                $account = $this->createChildLiquidityAccount(
                    type: (string) $data['type'],
                    nameAr: trim((string) $data['name_ar']),
                    nameEn: trim((string) $data['name_en']),
                    currency: $currency,
                );
                $accountId = $account->id;
            } else {
                $targetAccount = Account::query()->whereKey($accountId)->first();
                if ($targetAccount === null || $targetAccount->is_group) {
                    throw new HttpResponseException(ApiResponse::error('Selected ledger account is invalid or a group account.', 422));
                }
            }

            if (! empty($data['is_default'])) {
                TreasuryAccount::query()->where('is_default', true)->update(['is_default' => false]);
            }

            /** @var TreasuryAccount $treasury */
            $treasury = TreasuryAccount::query()->create([
                'branch_id' => $data['branch_id'] ?? null,
                'account_id' => $accountId,
                'type' => (string) $data['type'],
                'name_ar' => trim((string) $data['name_ar']),
                'name_en' => trim((string) $data['name_en']),
                'bank_name' => $data['bank_name'] ?? null,
                'iban' => $data['iban'] ?? null,
                'account_number' => $data['account_number'] ?? null,
                'currency' => $currency,
                'opening_balance' => $openingBalance,
                'is_default' => (bool) ($data['is_default'] ?? false),
                'is_active' => (bool) ($data['is_active'] ?? true),
            ]);

            $openingJournal = null;
            if (bccomp($openingBalance, '0.0000', 4) > 0) {
                $openingDate = (string) ($data['opening_date'] ?? now()->toDateString());
                $openingJournal = $this->recordOpeningBalance($treasury, $openingBalance, $openingDate, $actor, $request);
            }

            $this->auditLogger->record(
                event: 'accounting.treasury.created',
                actor: $actor,
                auditable: $treasury,
                newValues: $treasury->toArray(),
                request: $request,
                tenantId: $tenant->id,
            );

            return [
                'treasury' => $treasury->load(['account:id,code,name_ar,name_en', 'branch:id,code,name_ar,name_en']),
                'opening_journal' => $openingJournal,
            ];
        });

        $this->metricsService->invalidateCache($tenant->id);

        return $result;
    }

    public function recordOpeningBalance(
        TreasuryAccount $treasury,
        string $amount,
        string $date,
        User $actor,
        ?Request $request = null
    ): JournalEntry {
        $normalized = bcadd($amount, '0', 4);
        if (bccomp($normalized, '0.0000', 4) <= 0) {
            throw new HttpResponseException(ApiResponse::error('Opening balance must be greater than zero.', 422));
        }

        $capitalAccount = Account::query()
            ->where('sub_type', 'capital')
            ->where('is_group', false)
            ->first();

        if ($capitalAccount === null) {
            throw new HttpResponseException(ApiResponse::error('Capital account (3101) not found in Chart of Accounts.', 422));
        }

        return $this->journalEngine->createAndPost([
            'branch_id' => $treasury->branch_id,
            'entry_date' => $date,
            'source_type' => 'opening',
            'source_id' => $treasury->id,
            'description' => "رصيد افتتاحي لحساب {$treasury->name_ar} | Opening balance for {$treasury->name_en}",
            'currency' => $treasury->currency,
            'lines' => [
                [
                    'account_id' => $treasury->account_id,
                    'branch_id' => $treasury->branch_id,
                    'description' => "رصيد افتتاحي — {$treasury->name_ar}",
                    'debit' => $normalized,
                    'credit' => '0.0000',
                ],
                [
                    'account_id' => $capitalAccount->id,
                    'branch_id' => $treasury->branch_id,
                    'description' => 'مقابل رصيد افتتاحي — رأس المال',
                    'debit' => '0.0000',
                    'credit' => $normalized,
                ],
            ],
        ], $actor, $request);
    }

    public function transfer(
        TreasuryAccount $from,
        TreasuryAccount $to,
        string $amount,
        string $date,
        string $description,
        User $actor,
        ?string $idempotencyKey = null,
        ?Request $request = null
    ): JournalEntry {
        if ($from->id === $to->id || $from->account_id === $to->account_id) {
            throw new HttpResponseException(ApiResponse::error(
                'لا يمكن التحويل إلى نفس الخزينة/الحساب | Source and destination treasury accounts must be different.',
                422
            ));
        }

        $normalized = bcadd($amount, '0', 4);
        if (bccomp($normalized, '0.0000', 4) <= 0) {
            throw new HttpResponseException(ApiResponse::error('Transfer amount must be greater than zero.', 422));
        }

        return $this->journalEngine->createAndPost([
            'branch_id' => $from->branch_id ?? $to->branch_id,
            'entry_date' => $date,
            'source_type' => 'treasury_transfer',
            'source_id' => $from->id,
            'description' => trim($description) !== ''
                ? trim($description)
                : "تحويل داخلي من {$from->name_ar} إلى {$to->name_ar} | Internal transfer",
            'currency' => $from->currency,
            'idempotency_key' => $idempotencyKey,
            'lines' => [
                [
                    'account_id' => $to->account_id,
                    'branch_id' => $to->branch_id,
                    'description' => "تحويل وارد إلى {$to->name_ar}",
                    'debit' => $normalized,
                    'credit' => '0.0000',
                ],
                [
                    'account_id' => $from->account_id,
                    'branch_id' => $from->branch_id,
                    'description' => "تحويل صادر من {$from->name_ar}",
                    'debit' => '0.0000',
                    'credit' => $normalized,
                ],
            ],
        ], $actor, $request);
    }

    private function createChildLiquidityAccount(string $type, string $nameAr, string $nameEn, string $currency): Account
    {
        $parent = Account::query()->where('code', '1110')->first();
        $prefix = match ($type) {
            'bank' => '1112',
            'mada_wallet' => '1113',
            default => '1111',
        };
        $subType = match ($type) {
            'bank' => 'bank',
            'mada_wallet' => 'pos_clearing',
            default => 'cash',
        };

        $seq = 1;
        do {
            $code = sprintf('%s%02d', $prefix, $seq);
            $seq++;
        } while (Account::query()->where('code', $code)->exists());

        return Account::query()->create([
            'parent_id' => $parent?->id,
            'code' => $code,
            'name_ar' => $nameAr,
            'name_en' => $nameEn,
            'type' => 'asset',
            'sub_type' => $subType,
            'normal_balance' => Account::NORMAL_DEBIT,
            'is_group' => false,
            'is_system' => false,
            'is_active' => true,
            'currency' => $currency,
        ]);
    }
}
