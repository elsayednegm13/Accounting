<?php

namespace App\Services\Accounting;

use App\Models\Account;
use App\Models\AccountingPeriod;
use App\Models\CompanyPartner;
use App\Models\Tenant;
use App\Models\TreasuryAccount;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class AccountingMetricsService
{
    public const CACHE_TTL_SECONDS = 180;

    public function cacheKey(string $tenantId): string
    {
        return "tenant:{$tenantId}:accounting:metrics";
    }

    public function reportCacheVersionKey(string $tenantId): string
    {
        return "tenant:{$tenantId}:reports:version";
    }

    public function getReportCacheVersion(string $tenantId): int
    {
        return (int) Cache::get($this->reportCacheVersionKey($tenantId), 1);
    }

    public function invalidateCache(string $tenantId): void
    {
        Cache::forget($this->cacheKey($tenantId));

        $nextVersion = $this->getReportCacheVersion($tenantId) + 1;
        Cache::put($this->reportCacheVersionKey($tenantId), $nextVersion, 86400);
    }

    /**
     * Compute real-time Startup/Founder liquidity, Burn Rate, Runway, Treasury balances,
     * Partner Current Account balances, and Period status (cached in Redis per tenant).
     *
     * @param  list<string>|null  $allowedBranchIds
     * @return array<string, mixed>
     */
    public function getDashboardMetrics(Tenant $tenant, ?string $branchId = null, ?array $allowedBranchIds = null): array
    {
        $hasBranchScope = ($branchId !== null && $branchId !== '') || $allowedBranchIds !== null;
        $cacheKey = $hasBranchScope
            ? $this->cacheKey($tenant->id).':v'.$this->getReportCacheVersion($tenant->id).':'.md5(json_encode([$branchId, $allowedBranchIds]) ?: '')
            : $this->cacheKey($tenant->id);

        return Cache::remember($cacheKey, self::CACHE_TTL_SECONDS, function () use ($tenant, $branchId, $allowedBranchIds): array {
            $accountTotals = $this->getPostedAccountTotalsMap($branchId, $allowedBranchIds);

            // 1. Treasury accounts & total liquidity (cash + bank + mada_wallet)
            $treasuryQuery = TreasuryAccount::query()
                ->with(['account:id,code,name_ar,name_en,normal_balance', 'branch:id,code,name_ar,name_en'])
                ->where('is_active', true)
                ->orderByDesc('is_default')
                ->orderBy('name_ar');

            if ($branchId !== null && $branchId !== '') {
                $treasuryQuery->where('branch_id', $branchId);
            } elseif ($allowedBranchIds !== null) {
                if ($allowedBranchIds === []) {
                    $treasuryQuery->whereRaw('1 = 0');
                } else {
                    $treasuryQuery->whereIn('branch_id', $allowedBranchIds);
                }
            }

            $treasuries = $treasuryQuery->get();

            $totalLiquidity = '0.0000';
            $treasuryList = [];
            $seenLiquidityAccountIds = [];

            foreach ($treasuries as $treasury) {
                $balance = $this->computeAccountNetBalance(
                    $treasury->account_id,
                    'debit',
                    $accountTotals
                );
                $seenLiquidityAccountIds[$treasury->account_id] = true;
                $totalLiquidity = bcadd($totalLiquidity, $balance, 4);

                $treasuryList[] = [
                    'id' => $treasury->id,
                    'account_id' => $treasury->account_id,
                    'account_code' => $treasury->account?->code,
                    'type' => $treasury->type,
                    'name_ar' => $treasury->name_ar,
                    'name_en' => $treasury->name_en,
                    'bank_name' => $treasury->bank_name,
                    'currency' => $treasury->currency,
                    'is_default' => $treasury->is_default,
                    'balance' => $balance,
                ];
            }

            // Also include any active liquid COA accounts (cash/bank/pos_clearing) not bound to a treasury record
            $extraLiquidIds = Account::query()
                ->whereIn('sub_type', ['cash', 'bank', 'pos_clearing'])
                ->where('is_group', false)
                ->where('is_active', true)
                ->pluck('id')
                ->all();

            foreach ($extraLiquidIds as $accId) {
                if (isset($seenLiquidityAccountIds[$accId])) {
                    continue;
                }
                $totalLiquidity = bcadd($totalLiquidity, $this->computeAccountNetBalance($accId, 'debit', $accountTotals), 4);
            }

            // 2. Current month revenue & expenses + 3-month average Burn Rate & Cash Runway
            $monthStart = now()->startOfMonth()->toDateString();
            $monthEnd = now()->endOfMonth()->toDateString();

            $currentMonthTotals = $this->getTypeTotalsBetween($monthStart, $monthEnd, $branchId, $allowedBranchIds);
            $monthRevenue = $currentMonthTotals['revenue'];
            $monthExpense = $currentMonthTotals['expense'];

            $burnStart = now()->subMonths(2)->startOfMonth()->toDateString();
            $monthlyExpensesQuery = DB::connection('pgsql')
                ->table('journal_entry_lines as jel')
                ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
                ->join('accounts as acc', 'acc.id', '=', 'jel.account_id')
                ->whereIn('je.status', ['posted', 'reversed'])
                ->where('acc.type', 'expense')
                ->whereBetween('je.entry_date', [$burnStart, $monthEnd]);
            $this->applyJournalBranchFilter($monthlyExpensesQuery, $branchId, $allowedBranchIds);
            $monthlyExpenses = $monthlyExpensesQuery
                ->selectRaw("to_char(je.entry_date, 'YYYY-MM') as ym, COALESCE(SUM(jel.base_debit - jel.base_credit), 0) as net_expense")
                ->groupBy('ym')
                ->get();

            $burnSum = '0.0000';
            $activeBurnMonths = 0;
            foreach ($monthlyExpenses as $row) {
                $val = bcadd((string) $row->net_expense, '0', 4);
                if (bccomp($val, '0.0000', 4) > 0) {
                    $burnSum = bcadd($burnSum, $val, 4);
                    $activeBurnMonths++;
                }
            }

            $burnRate = $activeBurnMonths > 0
                ? bcdiv($burnSum, (string) $activeBurnMonths, 4)
                : '0.0000';

            $runwayMonths = null;
            if (bccomp($burnRate, '0.0000', 4) > 0) {
                $runwayMonths = bccomp($totalLiquidity, '0.0000', 4) > 0
                    ? bcdiv($totalLiquidity, $burnRate, 2)
                    : '0.00';
            }

            // 3. Partners Current Accounts (positive = credit owed to partner, negative = partner drew more)
            $partners = CompanyPartner::query()
                ->with('currentAccount:id,code,name_ar,name_en')
                ->where('is_active', true)
                ->orderBy('name_ar')
                ->get();

            $partnersTotalNet = '0.0000';
            $partnersList = [];
            foreach ($partners as $partner) {
                $balance = $this->computeAccountNetBalance($partner->current_account_id, 'credit', $accountTotals);
                $partnersTotalNet = bcadd($partnersTotalNet, $balance, 4);
                $partnersList[] = [
                    'id' => $partner->id,
                    'name_ar' => $partner->name_ar,
                    'name_en' => $partner->name_en,
                    'ownership_percentage' => (string) $partner->ownership_percentage,
                    'current_account_id' => $partner->current_account_id,
                    'account_code' => $partner->currentAccount?->code,
                    'net_balance' => $balance,
                ];
            }

            // 4. Ledger Balance Health & Period Counts (scoped to active branch filter when applied)
            $ledgerTotalsQuery = DB::connection('pgsql')
                ->table('journal_entry_lines as jel')
                ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
                ->whereIn('je.status', ['posted', 'reversed']);
            $this->applyJournalBranchFilter($ledgerTotalsQuery, $branchId, $allowedBranchIds);
            $ledgerTotals = $ledgerTotalsQuery
                ->selectRaw('COALESCE(SUM(jel.base_debit), 0) as sum_debit, COALESCE(SUM(jel.base_credit), 0) as sum_credit')
                ->first();

            $ledgerDebit = bcadd((string) ($ledgerTotals->sum_debit ?? '0'), '0', 4);
            $ledgerCredit = bcadd((string) ($ledgerTotals->sum_credit ?? '0'), '0', 4);

            $openPeriods = AccountingPeriod::query()->where('status', AccountingPeriod::STATUS_OPEN)->count();
            $lockedPeriods = AccountingPeriod::query()->where('status', AccountingPeriod::STATUS_LOCKED)->count();

            return [
                'currency' => $tenant->currency ?: 'SAR',
                'total_liquidity' => $totalLiquidity,
                'month_revenue' => $monthRevenue,
                'month_expense' => $monthExpense,
                'burn_rate' => $burnRate,
                'runway_months' => $runwayMonths,
                'partners_net_balance' => $partnersTotalNet,
                'ledger_balanced' => bccomp($ledgerDebit, $ledgerCredit, 4) === 0,
                'ledger_total_debit' => $ledgerDebit,
                'ledger_total_credit' => $ledgerCredit,
                'periods' => [
                    'open' => $openPeriods,
                    'locked' => $lockedPeriods,
                ],
                'treasuries' => $treasuryList,
                'partners' => $partnersList,
            ];
        });
    }

    /**
     * Generate a balanced Trial Balance across all posted/reversed ledger movements.
     *
     * @param  list<string>|null  $allowedBranchIds
     * @return array<string, mixed>
     */
    public function getTrialBalance(
        ?string $fromDate = null,
        ?string $toDate = null,
        ?string $branchId = null,
        ?array $allowedBranchIds = null
    ): array {
        $query = DB::connection('pgsql')
            ->table('journal_entry_lines as jel')
            ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
            ->whereIn('je.status', ['posted', 'reversed']);

        $this->applyJournalBranchFilter($query, $branchId, $allowedBranchIds);

        if ($fromDate !== null && $fromDate !== '') {
            $query->whereDate('je.entry_date', '>=', $fromDate);
        }
        if ($toDate !== null && $toDate !== '') {
            $query->whereDate('je.entry_date', '<=', $toDate);
        }

        $aggregates = $query
            ->selectRaw('jel.account_id, COALESCE(SUM(jel.base_debit), 0) as total_debit, COALESCE(SUM(jel.base_credit), 0) as total_credit')
            ->groupBy('jel.account_id')
            ->get()
            ->keyBy('account_id');

        $accounts = Account::query()
            ->where('is_group', false)
            ->orderBy('code')
            ->get();

        $rows = [];
        $sumPeriodDebit = '0.0000';
        $sumPeriodCredit = '0.0000';
        $sumBalanceDebit = '0.0000';
        $sumBalanceCredit = '0.0000';

        foreach ($accounts as $account) {
            $agg = $aggregates->get($account->id);
            $debit = bcadd((string) ($agg->total_debit ?? '0'), '0', 4);
            $credit = bcadd((string) ($agg->total_credit ?? '0'), '0', 4);

            if (bccomp($debit, '0.0000', 4) === 0 && bccomp($credit, '0.0000', 4) === 0) {
                continue;
            }

            $diff = bcsub($debit, $credit, 4);
            $balDebit = bccomp($diff, '0.0000', 4) > 0 ? $diff : '0.0000';
            $balCredit = bccomp($diff, '0.0000', 4) < 0 ? bcsub('0.0000', $diff, 4) : '0.0000';

            $sumPeriodDebit = bcadd($sumPeriodDebit, $debit, 4);
            $sumPeriodCredit = bcadd($sumPeriodCredit, $credit, 4);
            $sumBalanceDebit = bcadd($sumBalanceDebit, $balDebit, 4);
            $sumBalanceCredit = bcadd($sumBalanceCredit, $balCredit, 4);

            $rows[] = [
                'account_id' => $account->id,
                'code' => $account->code,
                'name_ar' => $account->name_ar,
                'name_en' => $account->name_en,
                'type' => $account->type,
                'total_debit' => $debit,
                'total_credit' => $credit,
                'debit_balance' => $balDebit,
                'credit_balance' => $balCredit,
            ];
        }

        return [
            'from_date' => $fromDate,
            'to_date' => $toDate,
            'rows' => $rows,
            'totals' => [
                'total_debit' => $sumPeriodDebit,
                'total_credit' => $sumPeriodCredit,
                'debit_balance' => $sumBalanceDebit,
                'credit_balance' => $sumBalanceCredit,
            ],
            'is_balanced' => bccomp($sumPeriodDebit, $sumPeriodCredit, 4) === 0
                && bccomp($sumBalanceDebit, $sumBalanceCredit, 4) === 0,
        ];
    }

    /**
     * Detailed Account Ledger with exact bcmath running balance.
     *
     * @param  list<string>|null  $allowedBranchIds
     * @return array<string, mixed>
     */
    public function getAccountLedger(
        Account $account,
        ?string $fromDate = null,
        ?string $toDate = null,
        ?string $branchId = null,
        ?array $allowedBranchIds = null,
        int $limit = 2000
    ): array {
        $openingBalance = '0.0000';

        if ($fromDate !== null && $fromDate !== '') {
            $priorQuery = DB::connection('pgsql')
                ->table('journal_entry_lines as jel')
                ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
                ->where('jel.account_id', $account->id)
                ->whereIn('je.status', ['posted', 'reversed'])
                ->whereDate('je.entry_date', '<', $fromDate);
            $this->applyJournalBranchFilter($priorQuery, $branchId, $allowedBranchIds);
            $prior = $priorQuery
                ->selectRaw('COALESCE(SUM(jel.base_debit), 0) as d, COALESCE(SUM(jel.base_credit), 0) as c')
                ->first();

            $priorDebit = bcadd((string) ($prior->d ?? '0'), '0', 4);
            $priorCredit = bcadd((string) ($prior->c ?? '0'), '0', 4);
            $openingBalance = $account->normal_balance === Account::NORMAL_DEBIT
                ? bcsub($priorDebit, $priorCredit, 4)
                : bcsub($priorCredit, $priorDebit, 4);
        }

        $query = DB::connection('pgsql')
            ->table('journal_entry_lines as jel')
            ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
            ->where('jel.account_id', $account->id)
            ->whereIn('je.status', ['posted', 'reversed']);

        $this->applyJournalBranchFilter($query, $branchId, $allowedBranchIds);

        if ($fromDate !== null && $fromDate !== '') {
            $query->whereDate('je.entry_date', '>=', $fromDate);
        }
        if ($toDate !== null && $toDate !== '') {
            $query->whereDate('je.entry_date', '<=', $toDate);
        }

        $lines = $query
            ->orderBy('je.entry_date')
            ->orderBy('je.posted_at')
            ->orderBy('jel.line_number')
            ->limit(max(1, min(5000, $limit)))
            ->select([
                'jel.id',
                'je.id as journal_entry_id',
                'je.entry_number',
                'je.entry_date',
                'je.source_type',
                'je.status',
                'je.reference',
                'je.description as entry_description',
                'jel.description as line_description',
                'jel.base_debit',
                'jel.base_credit',
            ])
            ->get();

        $running = $openingBalance;
        $totalDebit = '0.0000';
        $totalCredit = '0.0000';
        $movements = [];

        foreach ($lines as $line) {
            $debit = bcadd((string) $line->base_debit, '0', 4);
            $credit = bcadd((string) $line->base_credit, '0', 4);

            $delta = $account->normal_balance === Account::NORMAL_DEBIT
                ? bcsub($debit, $credit, 4)
                : bcsub($credit, $debit, 4);

            $running = bcadd($running, $delta, 4);
            $totalDebit = bcadd($totalDebit, $debit, 4);
            $totalCredit = bcadd($totalCredit, $credit, 4);

            $movements[] = [
                'id' => $line->id,
                'journal_entry_id' => $line->journal_entry_id,
                'entry_number' => $line->entry_number,
                'entry_date' => $line->entry_date,
                'source_type' => $line->source_type,
                'status' => $line->status,
                'reference' => $line->reference,
                'description' => $line->line_description ?: $line->entry_description,
                'debit' => $debit,
                'credit' => $credit,
                'running_balance' => $running,
            ];
        }

        return [
            'account' => [
                'id' => $account->id,
                'code' => $account->code,
                'name_ar' => $account->name_ar,
                'name_en' => $account->name_en,
                'type' => $account->type,
                'normal_balance' => $account->normal_balance,
                'currency' => $account->currency,
            ],
            'from_date' => $fromDate,
            'to_date' => $toDate,
            'opening_balance' => $openingBalance,
            'closing_balance' => $running,
            'total_debit' => $totalDebit,
            'total_credit' => $totalCredit,
            'movements' => $movements,
        ];
    }

    /**
     * Map of account_id => ['debit' => string, 'credit' => string] for posted & reversed entries.
     *
     * @param  list<string>|null  $allowedBranchIds
     * @return array<string, array{debit: string, credit: string}>
     */
    public function getPostedAccountTotalsMap(?string $branchId = null, ?array $allowedBranchIds = null): array
    {
        $query = DB::connection('pgsql')
            ->table('journal_entry_lines as jel')
            ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
            ->whereIn('je.status', ['posted', 'reversed']);

        $this->applyJournalBranchFilter($query, $branchId, $allowedBranchIds);

        $rows = $query
            ->selectRaw('jel.account_id, COALESCE(SUM(jel.base_debit), 0) as total_debit, COALESCE(SUM(jel.base_credit), 0) as total_credit')
            ->groupBy('jel.account_id')
            ->get();

        $map = [];
        foreach ($rows as $row) {
            $map[(string) $row->account_id] = [
                'debit' => bcadd((string) $row->total_debit, '0', 4),
                'credit' => bcadd((string) $row->total_credit, '0', 4),
            ];
        }

        return $map;
    }

    /**
     * @param  array<string, array{debit: string, credit: string}>  $totalsMap
     */
    public function computeAccountNetBalance(string $accountId, string $normalBalance, array $totalsMap): string
    {
        $row = $totalsMap[$accountId] ?? ['debit' => '0.0000', 'credit' => '0.0000'];

        return $normalBalance === Account::NORMAL_DEBIT
            ? bcsub($row['debit'], $row['credit'], 4)
            : bcsub($row['credit'], $row['debit'], 4);
    }

    /**
     * @param  list<string>|null  $allowedBranchIds
     * @return array{revenue: string, expense: string}
     */
    private function getTypeTotalsBetween(string $fromDate, string $toDate, ?string $branchId = null, ?array $allowedBranchIds = null): array
    {
        $query = DB::connection('pgsql')
            ->table('journal_entry_lines as jel')
            ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
            ->join('accounts as acc', 'acc.id', '=', 'jel.account_id')
            ->whereIn('je.status', ['posted', 'reversed'])
            ->whereIn('acc.type', ['revenue', 'expense'])
            ->whereBetween('je.entry_date', [$fromDate, $toDate]);

        $this->applyJournalBranchFilter($query, $branchId, $allowedBranchIds);

        $rows = $query
            ->selectRaw('acc.type, COALESCE(SUM(jel.base_debit), 0) as d, COALESCE(SUM(jel.base_credit), 0) as c')
            ->groupBy('acc.type')
            ->get()
            ->keyBy('type');

        $rev = $rows->get('revenue');
        $exp = $rows->get('expense');

        return [
            'revenue' => $rev ? bcsub(bcadd((string) $rev->c, '0', 4), bcadd((string) $rev->d, '0', 4), 4) : '0.0000',
            'expense' => $exp ? bcsub(bcadd((string) $exp->d, '0', 4), bcadd((string) $exp->c, '0', 4), 4) : '0.0000',
        ];
    }

    /**
     * @param  \Illuminate\Database\Query\Builder  $query
     * @param  list<string>|null  $allowedBranchIds
     */
    private function applyJournalBranchFilter(object $query, ?string $branchId, ?array $allowedBranchIds): void
    {
        if ($branchId !== null && $branchId !== '') {
            $query->whereRaw('COALESCE(jel.branch_id, je.branch_id) = ?', [$branchId]);

            return;
        }

        if ($allowedBranchIds !== null) {
            if ($allowedBranchIds === []) {
                $query->whereRaw('1 = 0');

                return;
            }
            $placeholders = implode(', ', array_fill(0, count($allowedBranchIds), '?'));
            $query->whereRaw("COALESCE(jel.branch_id, je.branch_id) IN ({$placeholders})", $allowedBranchIds);
        }
    }
}
