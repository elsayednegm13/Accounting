<?php

namespace App\Services\Reports\Builders;

use App\Models\Tenant;
use Illuminate\Support\Facades\DB;

class IncomeStatementReport
{
    use ReportQueryHelpers;

    /**
     * @param  list<string>|null  $allowedBranchIds
     * @return array<string, mixed>
     */
    public function build(
        Tenant $tenant,
        string $fromDate,
        string $toDate,
        ?string $branchId = null,
        ?string $costCenterId = null,
        ?array $allowedBranchIds = null
    ): array {
        $query = DB::connection('pgsql')
            ->table('journal_entry_lines as jel')
            ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
            ->join('accounts as acc', 'acc.id', '=', 'jel.account_id')
            ->whereIn('je.status', ['posted', 'reversed'])
            ->whereIn('acc.type', ['revenue', 'expense'])
            ->whereBetween('je.entry_date', [$fromDate, $toDate]);

        $this->applyJournalBranchFilter($query, $branchId, $allowedBranchIds);

        if ($costCenterId !== null && $costCenterId !== '') {
            $query->where('jel.cost_center_id', $costCenterId);
        }

        $rows = $query
            ->selectRaw('acc.id, acc.code, acc.name_ar, acc.name_en, acc.type, acc.sub_type, COALESCE(SUM(jel.base_debit), 0) as total_debit, COALESCE(SUM(jel.base_credit), 0) as total_credit')
            ->groupBy('acc.id', 'acc.code', 'acc.name_ar', 'acc.name_en', 'acc.type', 'acc.sub_type')
            ->orderBy('acc.code')
            ->get();

        $revenues = [];
        $cogsLines = [];
        $operatingExpenses = [];

        $totalRevenue = '0.0000';
        $totalCogs = '0.0000';
        $totalOperatingExpenses = '0.0000';

        foreach ($rows as $row) {
            $debit = $this->scale((string) $row->total_debit);
            $credit = $this->scale((string) $row->total_credit);

            if ($row->type === 'revenue') {
                $amount = bcsub($credit, $debit, 4);
                if (bccomp($amount, '0.0000', 4) === 0) {
                    continue;
                }
                $totalRevenue = bcadd($totalRevenue, $amount, 4);
                $revenues[] = [
                    'account_id' => (string) $row->id,
                    'code' => (string) $row->code,
                    'name_ar' => (string) $row->name_ar,
                    'name_en' => (string) $row->name_en,
                    'sub_type' => (string) $row->sub_type,
                    'amount' => $amount,
                ];
            } elseif ($row->sub_type === 'cogs') {
                $amount = bcsub($debit, $credit, 4);
                if (bccomp($amount, '0.0000', 4) === 0) {
                    continue;
                }
                $totalCogs = bcadd($totalCogs, $amount, 4);
                $cogsLines[] = [
                    'account_id' => (string) $row->id,
                    'code' => (string) $row->code,
                    'name_ar' => (string) $row->name_ar,
                    'name_en' => (string) $row->name_en,
                    'sub_type' => (string) $row->sub_type,
                    'amount' => $amount,
                ];
            } else {
                $amount = bcsub($debit, $credit, 4);
                if (bccomp($amount, '0.0000', 4) === 0) {
                    continue;
                }
                $totalOperatingExpenses = bcadd($totalOperatingExpenses, $amount, 4);
                $operatingExpenses[] = [
                    'account_id' => (string) $row->id,
                    'code' => (string) $row->code,
                    'name_ar' => (string) $row->name_ar,
                    'name_en' => (string) $row->name_en,
                    'sub_type' => (string) $row->sub_type,
                    'amount' => $amount,
                ];
            }
        }

        $grossProfit = bcsub($totalRevenue, $totalCogs, 4);
        $netIncome = bcsub($grossProfit, $totalOperatingExpenses, 4);

        return [
            'report_type' => 'income_statement',
            'currency' => $tenant->currency ?: 'SAR',
            'from_date' => $fromDate,
            'to_date' => $toDate,
            'branch_id' => $branchId ?: null,
            'cost_center_id' => $costCenterId ?: null,
            'revenues' => $revenues,
            'total_revenue' => $totalRevenue,
            'cogs_lines' => $cogsLines,
            'total_cogs' => $totalCogs,
            'gross_profit' => $grossProfit,
            'operating_expenses' => $operatingExpenses,
            'total_operating_expenses' => $totalOperatingExpenses,
            'net_income' => $netIncome,
        ];
    }
}
