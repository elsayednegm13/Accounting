<?php

namespace App\Services\Reports\Builders;

use App\Models\Account;
use App\Models\Tenant;
use Illuminate\Support\Facades\DB;

class CashFlowReport
{
    use ReportQueryHelpers;

    /**
     * Direct-method Cash Flow Statement aggregated directly in PostgreSQL via GROUP BY.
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
        $cashAccountIds = Account::query()
            ->whereIn('sub_type', ['cash', 'bank', 'pos_clearing'])
            ->where('is_group', false)
            ->pluck('id')
            ->all();

        if ($cashAccountIds === []) {
            return [
                'report_type' => 'cash_flow',
                'currency' => $tenant->currency ?: 'SAR',
                'from_date' => $fromDate,
                'to_date' => $toDate,
                'branch_id' => $branchId ?: null,
                'opening_cash_balance' => '0.0000',
                'operating' => ['inflows' => '0.0000', 'outflows' => '0.0000', 'net' => '0.0000', 'items' => []],
                'investing' => ['inflows' => '0.0000', 'outflows' => '0.0000', 'net' => '0.0000', 'items' => []],
                'financing' => ['inflows' => '0.0000', 'outflows' => '0.0000', 'net' => '0.0000', 'items' => []],
                'net_cash_change' => '0.0000',
                'closing_cash_balance' => '0.0000',
                'is_reconciled' => true,
            ];
        }

        // Compute opening & closing balances in a single SQL pass
        $balancesQuery = DB::connection('pgsql')
            ->table('journal_entry_lines as jel')
            ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
            ->whereIn('je.status', ['posted', 'reversed'])
            ->whereIn('jel.account_id', $cashAccountIds)
            ->where('je.entry_date', '<=', $toDate);

        $this->applyJournalBranchFilter($balancesQuery, $branchId, $allowedBranchIds);

        $balanceAgg = $balancesQuery
            ->selectRaw(
                'COALESCE(SUM(CASE WHEN je.entry_date < ? THEN jel.base_debit ELSE 0 END), 0) AS open_d, '.
                'COALESCE(SUM(CASE WHEN je.entry_date < ? THEN jel.base_credit ELSE 0 END), 0) AS open_c, '.
                'COALESCE(SUM(jel.base_debit), 0) AS close_d, '.
                'COALESCE(SUM(jel.base_credit), 0) AS close_c',
                [$fromDate, $fromDate]
            )
            ->first();

        $openingCashBalance = bcsub(
            $this->scale((string) ($balanceAgg->open_d ?? '0')),
            $this->scale((string) ($balanceAgg->open_c ?? '0')),
            4
        );
        $closingCashBalance = bcsub(
            $this->scale((string) ($balanceAgg->close_d ?? '0')),
            $this->scale((string) ($balanceAgg->close_c ?? '0')),
            4
        );

        // SQL GROUP BY aggregation classifying each cash movement into operating / investing / financing
        $cashPlaceholders = implode(', ', array_fill(0, count($cashAccountIds), '?'));
        $bucketCaseSql = "CASE
            WHEN je.source_type IN ('partner_contribution', 'partner_withdrawal', 'opening') THEN 'financing'
            WHEN je.source_type IN ('manual', 'reversal') AND EXISTS (
                SELECT 1 FROM journal_entry_lines cj
                JOIN accounts ca ON ca.id = cj.account_id
                WHERE cj.journal_entry_id = je.id
                  AND cj.account_id NOT IN ({$cashPlaceholders})
                  AND (ca.type = 'equity' OR ca.sub_type = 'partner_current')
            ) THEN 'financing'
            WHEN je.source_type IN ('manual', 'reversal') AND EXISTS (
                SELECT 1 FROM journal_entry_lines cj
                JOIN accounts ca ON ca.id = cj.account_id
                WHERE cj.journal_entry_id = je.id
                  AND cj.account_id NOT IN ({$cashPlaceholders})
                  AND ca.type = 'asset' AND ca.code LIKE '12%'
            ) THEN 'investing'
            ELSE 'operating'
        END";

        $bucketBindings = array_merge($cashAccountIds, $cashAccountIds);

        $periodQuery = DB::connection('pgsql')
            ->table('journal_entry_lines as jel')
            ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
            ->whereIn('je.status', ['posted', 'reversed'])
            ->whereIn('jel.account_id', $cashAccountIds)
            ->whereBetween('je.entry_date', [$fromDate, $toDate]);

        $this->applyJournalBranchFilter($periodQuery, $branchId, $allowedBranchIds);

        $periodQuery->selectRaw(
            "({$bucketCaseSql}) AS bucket, je.source_type, jel.base_debit, jel.base_credit",
            $bucketBindings
        );

        $groupedRows = DB::connection('pgsql')
            ->query()
            ->fromSub($periodQuery, 'cf')
            ->selectRaw('cf.bucket, cf.source_type, COALESCE(SUM(cf.base_debit), 0) AS total_debit, COALESCE(SUM(cf.base_credit), 0) AS total_credit')
            ->groupBy('cf.bucket', 'cf.source_type')
            ->get();

        $sections = [
            'operating' => ['inflows' => '0.0000', 'outflows' => '0.0000', 'net' => '0.0000', 'by_source' => []],
            'investing' => ['inflows' => '0.0000', 'outflows' => '0.0000', 'net' => '0.0000', 'by_source' => []],
            'financing' => ['inflows' => '0.0000', 'outflows' => '0.0000', 'net' => '0.0000', 'by_source' => []],
        ];

        foreach ($groupedRows as $row) {
            $bucket = in_array((string) $row->bucket, ['operating', 'investing', 'financing'], true)
                ? (string) $row->bucket
                : 'operating';
            $sourceType = (string) $row->source_type;
            $debit = $this->scale((string) $row->total_debit);
            $credit = $this->scale((string) $row->total_credit);
            $net = bcsub($debit, $credit, 4);

            $sections[$bucket]['inflows'] = bcadd($sections[$bucket]['inflows'], $debit, 4);
            $sections[$bucket]['outflows'] = bcadd($sections[$bucket]['outflows'], $credit, 4);
            $sections[$bucket]['net'] = bcadd($sections[$bucket]['net'], $net, 4);

            $prev = $sections[$bucket]['by_source'][$sourceType] ?? '0.0000';
            $sections[$bucket]['by_source'][$sourceType] = bcadd($prev, $net, 4);
        }

        $formatSection = function (array $sec): array {
            $items = [];
            foreach ($sec['by_source'] as $src => $amt) {
                if (bccomp($amt, '0.0000', 4) === 0) {
                    continue;
                }
                $items[] = [
                    'source_type' => $src,
                    'label_ar' => $this->cashFlowSourceLabel($src, 'ar'),
                    'label_en' => $this->cashFlowSourceLabel($src, 'en'),
                    'amount' => $amt,
                ];
            }

            return [
                'inflows' => $sec['inflows'],
                'outflows' => $sec['outflows'],
                'net' => $sec['net'],
                'items' => $items,
            ];
        };

        $operating = $formatSection($sections['operating']);
        $investing = $formatSection($sections['investing']);
        $financing = $formatSection($sections['financing']);

        $netCashChange = bcadd(bcadd($operating['net'], $investing['net'], 4), $financing['net'], 4);
        $expectedClosing = bcadd($openingCashBalance, $netCashChange, 4);

        return [
            'report_type' => 'cash_flow',
            'currency' => $tenant->currency ?: 'SAR',
            'from_date' => $fromDate,
            'to_date' => $toDate,
            'branch_id' => $branchId ?: null,
            'opening_cash_balance' => $openingCashBalance,
            'operating' => $operating,
            'investing' => $investing,
            'financing' => $financing,
            'net_cash_change' => $netCashChange,
            'closing_cash_balance' => $closingCashBalance,
            'is_reconciled' => bccomp($expectedClosing, $closingCashBalance, 4) === 0,
        ];
    }

    private function cashFlowSourceLabel(string $sourceType, string $locale): string
    {
        $map = [
            'payment' => ['ar' => 'سندات القبض والصرف', 'en' => 'Customer Receipts & Supplier Payments'],
            'invoice' => ['ar' => 'مبيعات نقدية وفواتير', 'en' => 'Invoice Cash Settlements'],
            'credit_note' => ['ar' => 'إشعارات دائنة ومرتجعات', 'en' => 'Credit Notes & Returns'],
            'expense' => ['ar' => 'مصروفات تشغيلية مباشرة', 'en' => 'Direct Operating Expenses'],
            'pos_session' => ['ar' => 'مبيعات نقاط البيع (الكاشير)', 'en' => 'POS Shift Collections'],
            'pos_cash_movement' => ['ar' => 'إيداعات وسحوبات درج الكاشير', 'en' => 'POS Drawer Cash In / Out'],
            'purchase_bill' => ['ar' => 'مشتريات مخزنية نقدية', 'en' => 'Cash Inventory Purchases'],
            'purchase_return' => ['ar' => 'استردادات مرتجعات المشتريات', 'en' => 'Purchase Return Refunds'],
            'partner_contribution' => ['ar' => 'إيداعات ومساهمات الشركاء', 'en' => 'Partner Contributions'],
            'partner_withdrawal' => ['ar' => 'مسحوبات الشركاء', 'en' => 'Partner Withdrawals'],
            'opening' => ['ar' => 'أرصدة افتتاحية وتمويل تأسيسي', 'en' => 'Opening Capital & Balances'],
            'treasury_transfer' => ['ar' => 'تحويلات داخلية بين الخزائن والبنوك', 'en' => 'Internal Treasury Transfers'],
            'manual' => ['ar' => 'قيود يومية يدوية', 'en' => 'Manual Journal Entries'],
            'reversal' => ['ar' => 'قيود عكسية', 'en' => 'Reversal Entries'],
        ];

        return $map[$sourceType][$locale] ?? $sourceType;
    }
}
