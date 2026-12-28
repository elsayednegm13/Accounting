<?php

namespace App\Services\Reports\Builders;

use App\Models\Branch;
use App\Models\Invoice;
use App\Models\PosOrder;
use App\Models\PosSession;
use App\Models\Tenant;
use Illuminate\Support\Facades\DB;

class BranchPosReport
{
    use ReportQueryHelpers;

    /**
     * Branch Performance comparison + POS Shift Z-Report summary using indexable date/timestamp ranges.
     *
     * @param  list<string>|null  $allowedBranchIds
     * @return array<string, mixed>
     */
    public function build(
        Tenant $tenant,
        string $fromDate,
        string $toDate,
        ?string $branchId = null,
        ?array $allowedBranchIds = null
    ): array {
        [$fromTs, $toTsExclusive] = $this->timestampRangeBounds($fromDate, $toDate);

        $branchQuery = Branch::query()->orderByDesc('is_main')->orderBy('code');
        $this->applyColumnBranchFilter($branchQuery, 'id', $branchId, $allowedBranchIds);
        $branches = $branchQuery->get();

        // Invoice net revenue per branch
        $invQuery = DB::connection('pgsql')
            ->table('invoices')
            ->where('status', '!=', Invoice::STATUS_DRAFT)
            ->whereBetween('issue_date', [$fromDate, $toDate]);
        $this->applyColumnBranchFilter($invQuery, 'branch_id', $branchId, $allowedBranchIds);

        $invAgg = $invQuery
            ->selectRaw("branch_id, COALESCE(SUM(CASE WHEN document_type = 'credit_note' THEN -taxable_amount ELSE taxable_amount END), 0) as net_sales, COALESCE(SUM(CASE WHEN document_type = 'credit_note' THEN -total ELSE total END), 0) as gross_total")
            ->groupBy('branch_id')
            ->get()
            ->keyBy('branch_id');

        // POS net sales per branch (indexable timestamp range)
        $posQuery = DB::connection('pgsql')
            ->table('pos_orders')
            ->whereIn('status', [PosOrder::STATUS_COMPLETED, PosOrder::STATUS_REFUNDED])
            ->whereRaw('COALESCE(offline_created_at, created_at) >= ? AND COALESCE(offline_created_at, created_at) < ?', [$fromTs, $toTsExclusive]);
        $this->applyColumnBranchFilter($posQuery, 'branch_id', $branchId, $allowedBranchIds);

        $posAgg = $posQuery
            ->selectRaw("branch_id, COALESCE(SUM(CASE WHEN order_kind = 'refund' THEN -taxable_amount ELSE taxable_amount END), 0) as net_sales, COALESCE(SUM(CASE WHEN order_kind = 'refund' THEN -total ELSE total END), 0) as gross_total, COUNT(*) as orders_count")
            ->groupBy('branch_id')
            ->get()
            ->keyBy('branch_id');

        // Expenses per branch
        $expQuery = DB::connection('pgsql')
            ->table('expenses')
            ->where('status', '!=', 'draft')
            ->whereBetween('expense_date', [$fromDate, $toDate]);
        $this->applyColumnBranchFilter($expQuery, 'branch_id', $branchId, $allowedBranchIds);

        $expAgg = $expQuery
            ->selectRaw('branch_id, COALESCE(SUM(subtotal), 0) as net_expenses, COALESCE(SUM(total), 0) as gross_expenses')
            ->groupBy('branch_id')
            ->get()
            ->keyBy('branch_id');

        $branchRows = [];
        foreach ($branches as $branch) {
            $invRow = $invAgg->get($branch->id);
            $posRow = $posAgg->get($branch->id);
            $expRow = $expAgg->get($branch->id);

            $invoiceRevenue = $this->scale((string) ($invRow->net_sales ?? '0'));
            $posRevenue = $this->scale((string) ($posRow->net_sales ?? '0'));
            $totalRevenue = bcadd($invoiceRevenue, $posRevenue, 4);
            $expensesTotal = $this->scale((string) ($expRow->net_expenses ?? '0'));
            $netContribution = bcsub($totalRevenue, $expensesTotal, 4);

            $branchRows[] = [
                'branch_id' => $branch->id,
                'code' => $branch->code,
                'name_ar' => $branch->name_ar,
                'name_en' => $branch->name_en,
                'is_main' => $branch->is_main,
                'invoice_revenue' => $invoiceRevenue,
                'pos_revenue' => $posRevenue,
                'total_revenue' => $totalRevenue,
                'expenses_total' => $expensesTotal,
                'net_contribution' => $netContribution,
                'pos_orders_count' => (int) ($posRow->orders_count ?? 0),
            ];
        }

        $sessionsQuery = PosSession::query()
            ->with(['branch:id,code,name_ar,name_en', 'register:id,code,name_ar,name_en', 'opener:id,name', 'closer:id,name'])
            ->where('opened_at', '>=', $fromTs)
            ->where('opened_at', '<', $toTsExclusive)
            ->orderByDesc('opened_at');

        $this->applyColumnBranchFilter($sessionsQuery, 'branch_id', $branchId, $allowedBranchIds);

        $sessions = $sessionsQuery->get();

        $shiftRows = [];
        $shiftTotals = [
            'gross_sales' => '0.0000',
            'total_refunds' => '0.0000',
            'net_sales' => '0.0000',
            'total_tax' => '0.0000',
            'cash_sales' => '0.0000',
            'mada_sales' => '0.0000',
            'card_sales' => '0.0000',
            'cash_difference' => '0.0000',
            'orders_count' => 0,
            'refunds_count' => 0,
        ];

        foreach ($sessions as $session) {
            $gross = $this->scale((string) $session->gross_sales);
            $refunds = $this->scale((string) $session->total_refunds);
            $net = $this->scale((string) $session->net_sales);
            $tax = $this->scale((string) $session->total_tax);
            $cash = $this->scale((string) $session->cash_sales_total);
            $mada = $this->scale((string) $session->mada_sales_total);
            $card = $this->scale((string) $session->card_sales_total);
            $diff = $this->scale((string) $session->cash_difference);

            $shiftTotals['gross_sales'] = bcadd($shiftTotals['gross_sales'], $gross, 4);
            $shiftTotals['total_refunds'] = bcadd($shiftTotals['total_refunds'], $refunds, 4);
            $shiftTotals['net_sales'] = bcadd($shiftTotals['net_sales'], $net, 4);
            $shiftTotals['total_tax'] = bcadd($shiftTotals['total_tax'], $tax, 4);
            $shiftTotals['cash_sales'] = bcadd($shiftTotals['cash_sales'], $cash, 4);
            $shiftTotals['mada_sales'] = bcadd($shiftTotals['mada_sales'], $mada, 4);
            $shiftTotals['card_sales'] = bcadd($shiftTotals['card_sales'], $card, 4);
            $shiftTotals['cash_difference'] = bcadd($shiftTotals['cash_difference'], $diff, 4);
            $shiftTotals['orders_count'] += (int) $session->orders_count;
            $shiftTotals['refunds_count'] += (int) $session->refunds_count;

            $shiftRows[] = [
                'session_id' => $session->id,
                'session_number' => $session->session_number,
                'status' => $session->status,
                'branch_name_ar' => $session->branch?->name_ar,
                'branch_name_en' => $session->branch?->name_en,
                'register_name_ar' => $session->register?->name_ar,
                'register_name_en' => $session->register?->name_en,
                'opened_by_name' => $session->opener?->name,
                'opened_at' => $session->opened_at?->toIso8601String(),
                'closed_at' => $session->closed_at?->toIso8601String(),
                'gross_sales' => $gross,
                'total_refunds' => $refunds,
                'net_sales' => $net,
                'total_tax' => $tax,
                'cash_sales' => $cash,
                'mada_sales' => $mada,
                'card_sales' => $card,
                'cash_difference' => $diff,
                'orders_count' => (int) $session->orders_count,
                'refunds_count' => (int) $session->refunds_count,
            ];
        }

        return [
            'report_type' => 'branches_pos',
            'currency' => $tenant->currency ?: 'SAR',
            'from_date' => $fromDate,
            'to_date' => $toDate,
            'branch_id' => $branchId ?: null,
            'branches' => $branchRows,
            'pos_shifts' => $shiftRows,
            'pos_totals' => $shiftTotals,
        ];
    }
}
