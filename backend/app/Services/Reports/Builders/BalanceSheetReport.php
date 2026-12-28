<?php

namespace App\Services\Reports\Builders;

use App\Models\Tenant;
use Illuminate\Support\Facades\DB;

class BalanceSheetReport
{
    use ReportQueryHelpers;

    /**
     * @param  list<string>|null  $allowedBranchIds
     * @return array<string, mixed>
     */
    public function build(
        Tenant $tenant,
        string $asOfDate,
        ?string $branchId = null,
        ?array $allowedBranchIds = null
    ): array {
        $query = DB::connection('pgsql')
            ->table('journal_entry_lines as jel')
            ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
            ->join('accounts as acc', 'acc.id', '=', 'jel.account_id')
            ->whereIn('je.status', ['posted', 'reversed'])
            ->where('je.entry_date', '<=', $asOfDate);

        $this->applyJournalBranchFilter($query, $branchId, $allowedBranchIds);

        $rows = $query
            ->selectRaw('acc.id, acc.code, acc.name_ar, acc.name_en, acc.type, acc.sub_type, COALESCE(SUM(jel.base_debit), 0) as total_debit, COALESCE(SUM(jel.base_credit), 0) as total_credit')
            ->groupBy('acc.id', 'acc.code', 'acc.name_ar', 'acc.name_en', 'acc.type', 'acc.sub_type')
            ->orderBy('acc.code')
            ->get();

        $assets = [];
        $liabilities = [];
        $equity = [];

        $totalAssets = '0.0000';
        $totalLiabilities = '0.0000';
        $totalEquity = '0.0000';
        $cumulativeRevenue = '0.0000';
        $cumulativeExpense = '0.0000';

        foreach ($rows as $row) {
            $debit = $this->scale((string) $row->total_debit);
            $credit = $this->scale((string) $row->total_credit);

            if ($row->type === 'asset') {
                $balance = bcsub($debit, $credit, 4);
                if (bccomp($balance, '0.0000', 4) === 0) {
                    continue;
                }
                $totalAssets = bcadd($totalAssets, $balance, 4);
                $assets[] = [
                    'account_id' => (string) $row->id,
                    'code' => (string) $row->code,
                    'name_ar' => (string) $row->name_ar,
                    'name_en' => (string) $row->name_en,
                    'sub_type' => (string) $row->sub_type,
                    'balance' => $balance,
                ];
            } elseif ($row->type === 'liability') {
                $balance = bcsub($credit, $debit, 4);
                if (bccomp($balance, '0.0000', 4) === 0) {
                    continue;
                }
                $totalLiabilities = bcadd($totalLiabilities, $balance, 4);
                $liabilities[] = [
                    'account_id' => (string) $row->id,
                    'code' => (string) $row->code,
                    'name_ar' => (string) $row->name_ar,
                    'name_en' => (string) $row->name_en,
                    'sub_type' => (string) $row->sub_type,
                    'balance' => $balance,
                ];
            } elseif ($row->type === 'equity') {
                $balance = bcsub($credit, $debit, 4);
                if (bccomp($balance, '0.0000', 4) === 0) {
                    continue;
                }
                $totalEquity = bcadd($totalEquity, $balance, 4);
                $equity[] = [
                    'account_id' => (string) $row->id,
                    'code' => (string) $row->code,
                    'name_ar' => (string) $row->name_ar,
                    'name_en' => (string) $row->name_en,
                    'sub_type' => (string) $row->sub_type,
                    'balance' => $balance,
                ];
            } elseif ($row->type === 'revenue') {
                $cumulativeRevenue = bcadd($cumulativeRevenue, bcsub($credit, $debit, 4), 4);
            } elseif ($row->type === 'expense') {
                $cumulativeExpense = bcadd($cumulativeExpense, bcsub($debit, $credit, 4), 4);
            }
        }

        $currentPeriodNetIncome = bcsub($cumulativeRevenue, $cumulativeExpense, 4);
        $totalEquityWithNetIncome = bcadd($totalEquity, $currentPeriodNetIncome, 4);
        $totalLiabilitiesAndEquity = bcadd($totalLiabilities, $totalEquityWithNetIncome, 4);
        $difference = bcsub($totalAssets, $totalLiabilitiesAndEquity, 4);

        return [
            'report_type' => 'balance_sheet',
            'currency' => $tenant->currency ?: 'SAR',
            'as_of_date' => $asOfDate,
            'branch_id' => $branchId ?: null,
            'assets' => $assets,
            'total_assets' => $totalAssets,
            'liabilities' => $liabilities,
            'total_liabilities' => $totalLiabilities,
            'equity' => $equity,
            'total_equity' => $totalEquity,
            'current_period_net_income' => $currentPeriodNetIncome,
            'total_equity_with_net_income' => $totalEquityWithNetIncome,
            'total_liabilities_and_equity' => $totalLiabilitiesAndEquity,
            'difference' => $difference,
            'is_balanced' => bccomp($totalAssets, $totalLiabilitiesAndEquity, 4) === 0,
        ];
    }
}
