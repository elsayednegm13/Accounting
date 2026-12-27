<?php

namespace App\Services\Reports;

use App\Core\Tenancy\TenantContext;
use App\Models\Account;
use App\Models\Branch;
use App\Models\Invoice;
use App\Models\PosOrder;
use App\Models\PosSession;
use App\Models\Tenant;
use App\Services\Accounting\AccountingMetricsService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class FinancialReportService
{
    public const CACHE_TTL_SECONDS = 180;

    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AccountingMetricsService $metricsService,
    ) {}

    /**
     * Income Statement (Profit & Loss) over a date range with bcmath 4-decimal precision.
     *
     * @param  list<string>|null  $allowedBranchIds
     * @return array<string, mixed>
     */
    public function getIncomeStatement(string $fromDate, string $toDate, ?string $branchId = null, ?string $costCenterId = null, ?array $allowedBranchIds = null): array
    {
        return $this->rememberReport('income_statement', [$fromDate, $toDate, $branchId, $costCenterId, $allowedBranchIds], function () use ($fromDate, $toDate, $branchId, $costCenterId, $allowedBranchIds): array {
            /** @var Tenant $tenant */
            $tenant = $this->tenantContext->tenant();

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
        });
    }

    /**
     * Balance Sheet (Statement of Financial Position) as of a date.
     *
     * @param  list<string>|null  $allowedBranchIds
     * @return array<string, mixed>
     */
    public function getBalanceSheet(string $asOfDate, ?string $branchId = null, ?array $allowedBranchIds = null): array
    {
        return $this->rememberReport('balance_sheet', [$asOfDate, $branchId, $allowedBranchIds], function () use ($asOfDate, $branchId, $allowedBranchIds): array {
            /** @var Tenant $tenant */
            $tenant = $this->tenantContext->tenant();

            $query = DB::connection('pgsql')
                ->table('journal_entry_lines as jel')
                ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
                ->join('accounts as acc', 'acc.id', '=', 'jel.account_id')
                ->whereIn('je.status', ['posted', 'reversed'])
                ->whereDate('je.entry_date', '<=', $asOfDate);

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
        });
    }

    /**
     * Direct-method Cash Flow Statement across Cash, Bank, and POS Clearing accounts.
     *
     * @param  list<string>|null  $allowedBranchIds
     * @return array<string, mixed>
     */
    public function getCashFlowStatement(string $fromDate, string $toDate, ?string $branchId = null, ?array $allowedBranchIds = null): array
    {
        return $this->rememberReport('cash_flow', [$fromDate, $toDate, $branchId, $allowedBranchIds], function () use ($fromDate, $toDate, $branchId, $allowedBranchIds): array {
            /** @var Tenant $tenant */
            $tenant = $this->tenantContext->tenant();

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

            $openingQuery = DB::connection('pgsql')
                ->table('journal_entry_lines as jel')
                ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
                ->whereIn('je.status', ['posted', 'reversed'])
                ->whereIn('jel.account_id', $cashAccountIds)
                ->whereDate('je.entry_date', '<', $fromDate);

            $this->applyJournalBranchFilter($openingQuery, $branchId, $allowedBranchIds);

            $openingAgg = $openingQuery
                ->selectRaw('COALESCE(SUM(jel.base_debit), 0) as d, COALESCE(SUM(jel.base_credit), 0) as c')
                ->first();

            $openingCashBalance = bcsub(
                $this->scale((string) ($openingAgg->d ?? '0')),
                $this->scale((string) ($openingAgg->c ?? '0')),
                4
            );

            $closingQuery = DB::connection('pgsql')
                ->table('journal_entry_lines as jel')
                ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
                ->whereIn('je.status', ['posted', 'reversed'])
                ->whereIn('jel.account_id', $cashAccountIds)
                ->whereDate('je.entry_date', '<=', $toDate);

            $this->applyJournalBranchFilter($closingQuery, $branchId, $allowedBranchIds);

            $closingAgg = $closingQuery
                ->selectRaw('COALESCE(SUM(jel.base_debit), 0) as d, COALESCE(SUM(jel.base_credit), 0) as c')
                ->first();

            $closingCashBalance = bcsub(
                $this->scale((string) ($closingAgg->d ?? '0')),
                $this->scale((string) ($closingAgg->c ?? '0')),
                4
            );

            $linesQuery = DB::connection('pgsql')
                ->table('journal_entry_lines as jel')
                ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
                ->whereIn('je.status', ['posted', 'reversed'])
                ->whereIn('jel.account_id', $cashAccountIds)
                ->whereBetween('je.entry_date', [$fromDate, $toDate]);

            $this->applyJournalBranchFilter($linesQuery, $branchId, $allowedBranchIds);

            $cashLines = $linesQuery
                ->select([
                    'je.id as journal_entry_id',
                    'je.source_type',
                    'jel.base_debit',
                    'jel.base_credit',
                ])
                ->get();

            // Inspect counter-accounts for manual / reversal entries to classify financing & investing accurately
            $manualEntryIds = $cashLines
                ->filter(static fn (object $row): bool => in_array((string) $row->source_type, ['manual', 'reversal'], true))
                ->pluck('journal_entry_id')
                ->unique()
                ->values()
                ->all();

            $counterAccountMeta = [];
            if ($manualEntryIds !== []) {
                $counterRows = DB::connection('pgsql')
                    ->table('journal_entry_lines as jel')
                    ->join('accounts as acc', 'acc.id', '=', 'jel.account_id')
                    ->whereIn('jel.journal_entry_id', $manualEntryIds)
                    ->whereNotIn('jel.account_id', $cashAccountIds)
                    ->select(['jel.journal_entry_id', 'acc.type', 'acc.sub_type', 'acc.code'])
                    ->get();

                foreach ($counterRows as $cr) {
                    $counterAccountMeta[(string) $cr->journal_entry_id][] = $cr;
                }
            }

            $sections = [
                'operating' => ['inflows' => '0.0000', 'outflows' => '0.0000', 'net' => '0.0000', 'by_source' => []],
                'investing' => ['inflows' => '0.0000', 'outflows' => '0.0000', 'net' => '0.0000', 'by_source' => []],
                'financing' => ['inflows' => '0.0000', 'outflows' => '0.0000', 'net' => '0.0000', 'by_source' => []],
            ];

            foreach ($cashLines as $line) {
                $debit = $this->scale((string) $line->base_debit);
                $credit = $this->scale((string) $line->base_credit);
                $net = bcsub($debit, $credit, 4);
                $sourceType = (string) $line->source_type;

                $bucket = $this->classifyCashFlowBucket(
                    $sourceType,
                    $counterAccountMeta[(string) $line->journal_entry_id] ?? []
                );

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
        });
    }

    /**
     * Saudi ZATCA VAT Return Report (Output VAT from Invoices + POS Sales minus Credit Notes/Refunds,
     * Input VAT from Posted Expenses/Bills, and Net VAT Due).
     *
     * @param  list<string>|null  $allowedBranchIds
     * @return array<string, mixed>
     */
    public function getVatReturnReport(string $fromDate, string $toDate, ?string $branchId = null, ?array $allowedBranchIds = null): array
    {
        return $this->rememberReport('vat_return', [$fromDate, $toDate, $branchId, $allowedBranchIds], function () use ($fromDate, $toDate, $branchId, $allowedBranchIds): array {
            /** @var Tenant $tenant */
            $tenant = $this->tenantContext->tenant();

            // 1. Posted Invoices & Credit Notes
            $invoiceLinesQuery = DB::connection('pgsql')
                ->table('invoice_lines as il')
                ->join('invoices as inv', 'inv.id', '=', 'il.invoice_id')
                ->leftJoin('tax_rates as tr', 'tr.id', '=', 'il.tax_rate_id')
                ->where('inv.status', '!=', Invoice::STATUS_DRAFT)
                ->whereBetween('inv.issue_date', [$fromDate, $toDate]);

            $this->applyColumnBranchFilter($invoiceLinesQuery, 'inv.branch_id', $branchId, $allowedBranchIds);

            $invoiceLines = $invoiceLinesQuery
                ->select([
                    'inv.document_type',
                    'il.tax_rate',
                    'il.taxable_amount',
                    'il.tax_amount',
                    'tr.category as tax_category',
                ])
                ->get();

            // 2. Completed POS Sales & Refunds
            $posLinesQuery = DB::connection('pgsql')
                ->table('pos_order_lines as pol')
                ->join('pos_orders as po', 'po.id', '=', 'pol.pos_order_id')
                ->leftJoin('tax_rates as tr', 'tr.id', '=', 'pol.tax_rate_id')
                ->whereIn('po.status', [PosOrder::STATUS_COMPLETED, PosOrder::STATUS_REFUNDED])
                ->whereRaw('DATE(COALESCE(po.offline_created_at, po.created_at)) BETWEEN ? AND ?', [$fromDate, $toDate]);

            $this->applyColumnBranchFilter($posLinesQuery, 'po.branch_id', $branchId, $allowedBranchIds);

            $posLines = $posLinesQuery
                ->select([
                    'po.order_kind',
                    'pol.tax_rate',
                    'pol.taxable_amount',
                    'pol.tax_amount',
                    'tr.category as tax_category',
                ])
                ->get();

            $standardSalesTaxable = '0.0000';
            $standardSalesVat = '0.0000';
            $standardSalesByRate = [];
            $zeroRatedSalesTaxable = '0.0000';
            $exemptSalesTaxable = '0.0000';
            $adjustmentsTaxable = '0.0000';
            $adjustmentsVat = '0.0000';

            $processSaleLine = function (bool $isRefundOrCredit, string $rateRaw, string $taxableRaw, string $vatRaw, ?string $category) use (
                &$standardSalesTaxable,
                &$standardSalesVat,
                &$standardSalesByRate,
                &$zeroRatedSalesTaxable,
                &$exemptSalesTaxable,
                &$adjustmentsTaxable,
                &$adjustmentsVat
            ): void {
                $rate = $this->scale($rateRaw);
                $taxable = $this->scale($taxableRaw);
                $vat = $this->scale($vatRaw);

                if ($isRefundOrCredit) {
                    $adjustmentsTaxable = bcadd($adjustmentsTaxable, $taxable, 4);
                    $adjustmentsVat = bcadd($adjustmentsVat, $vat, 4);

                    return;
                }

                if (bccomp($rate, '0.0000', 4) > 0) {
                    $standardSalesTaxable = bcadd($standardSalesTaxable, $taxable, 4);
                    $standardSalesVat = bcadd($standardSalesVat, $vat, 4);

                    $rateKey = rtrim(rtrim($rate, '0'), '.');
                    if (! isset($standardSalesByRate[$rateKey])) {
                        $standardSalesByRate[$rateKey] = [
                            'rate' => $rate,
                            'taxable_amount' => '0.0000',
                            'vat_amount' => '0.0000',
                        ];
                    }
                    $standardSalesByRate[$rateKey]['taxable_amount'] = bcadd($standardSalesByRate[$rateKey]['taxable_amount'], $taxable, 4);
                    $standardSalesByRate[$rateKey]['vat_amount'] = bcadd($standardSalesByRate[$rateKey]['vat_amount'], $vat, 4);
                } elseif ($category === 'exempt') {
                    $exemptSalesTaxable = bcadd($exemptSalesTaxable, $taxable, 4);
                } else {
                    $zeroRatedSalesTaxable = bcadd($zeroRatedSalesTaxable, $taxable, 4);
                }
            };

            foreach ($invoiceLines as $line) {
                $processSaleLine(
                    $line->document_type === Invoice::DOC_CREDIT_NOTE,
                    (string) $line->tax_rate,
                    (string) $line->taxable_amount,
                    (string) $line->tax_amount,
                    $line->tax_category ? (string) $line->tax_category : null,
                );
            }

            foreach ($posLines as $line) {
                $processSaleLine(
                    $line->order_kind === PosOrder::KIND_REFUND,
                    (string) $line->tax_rate,
                    (string) $line->taxable_amount,
                    (string) $line->tax_amount,
                    $line->tax_category ? (string) $line->tax_category : null,
                );
            }

            $totalSalesTaxable = bcsub(
                bcadd(bcadd($standardSalesTaxable, $zeroRatedSalesTaxable, 4), $exemptSalesTaxable, 4),
                $adjustmentsTaxable,
                4
            );
            $totalOutputVat = bcsub($standardSalesVat, $adjustmentsVat, 4);

            // 3. Posted Expenses & Supplier Bills (Input VAT)
            $expenseLinesQuery = DB::connection('pgsql')
                ->table('expense_lines as el')
                ->join('expenses as ex', 'ex.id', '=', 'el.expense_id')
                ->leftJoin('tax_rates as tr', 'tr.id', '=', 'el.tax_rate_id')
                ->where('ex.status', '!=', 'draft')
                ->whereBetween('ex.expense_date', [$fromDate, $toDate]);

            $this->applyColumnBranchFilter($expenseLinesQuery, 'ex.branch_id', $branchId, $allowedBranchIds);

            $expenseLines = $expenseLinesQuery
                ->select([
                    'el.tax_rate',
                    'el.taxable_amount',
                    'el.tax_amount',
                    'tr.category as tax_category',
                ])
                ->get();

            $standardPurchasesTaxable = '0.0000';
            $standardPurchasesVat = '0.0000';
            $zeroRatedPurchasesTaxable = '0.0000';
            $exemptPurchasesTaxable = '0.0000';

            foreach ($expenseLines as $line) {
                $rate = $this->scale((string) $line->tax_rate);
                $taxable = $this->scale((string) $line->taxable_amount);
                $vat = $this->scale((string) $line->tax_amount);

                if (bccomp($rate, '0.0000', 4) > 0) {
                    $standardPurchasesTaxable = bcadd($standardPurchasesTaxable, $taxable, 4);
                    $standardPurchasesVat = bcadd($standardPurchasesVat, $vat, 4);
                } elseif ($line->tax_category === 'exempt') {
                    $exemptPurchasesTaxable = bcadd($exemptPurchasesTaxable, $taxable, 4);
                } else {
                    $zeroRatedPurchasesTaxable = bcadd($zeroRatedPurchasesTaxable, $taxable, 4);
                }
            }

            // 4. Posted Inventory Purchase Bills (Input VAT)
            $purchaseBillLinesQuery = DB::connection('pgsql')
                ->table('purchase_bill_lines as pbl')
                ->join('purchase_bills as pb', 'pb.id', '=', 'pbl.purchase_bill_id')
                ->leftJoin('tax_rates as tr', 'tr.id', '=', 'pbl.tax_rate_id')
                ->whereIn('pb.status', ['posted', 'partially_paid', 'paid'])
                ->whereBetween('pb.bill_date', [$fromDate, $toDate]);

            $this->applyColumnBranchFilter($purchaseBillLinesQuery, 'pb.branch_id', $branchId, $allowedBranchIds);

            foreach ($purchaseBillLinesQuery->select(['pbl.tax_rate', 'pbl.taxable_amount', 'pbl.tax_amount', 'tr.category as tax_category'])->get() as $line) {
                $rate = $this->scale((string) $line->tax_rate);
                $taxable = $this->scale((string) $line->taxable_amount);
                $vat = $this->scale((string) $line->tax_amount);

                if (bccomp($rate, '0.0000', 4) > 0) {
                    $standardPurchasesTaxable = bcadd($standardPurchasesTaxable, $taxable, 4);
                    $standardPurchasesVat = bcadd($standardPurchasesVat, $vat, 4);
                } elseif ($line->tax_category === 'exempt') {
                    $exemptPurchasesTaxable = bcadd($exemptPurchasesTaxable, $taxable, 4);
                } else {
                    $zeroRatedPurchasesTaxable = bcadd($zeroRatedPurchasesTaxable, $taxable, 4);
                }
            }

            // 5. Posted Purchase Returns (Reverses Input VAT)
            $purchaseReturnLinesQuery = DB::connection('pgsql')
                ->table('purchase_return_lines as prl')
                ->join('purchase_returns as pr', 'pr.id', '=', 'prl.purchase_return_id')
                ->leftJoin('tax_rates as tr', 'tr.id', '=', 'prl.tax_rate_id')
                ->where('pr.status', 'posted')
                ->whereBetween('pr.return_date', [$fromDate, $toDate]);

            $this->applyColumnBranchFilter($purchaseReturnLinesQuery, 'pr.branch_id', $branchId, $allowedBranchIds);

            $purchaseReturnsTaxable = '0.0000';
            $purchaseReturnsVat = '0.0000';
            foreach ($purchaseReturnLinesQuery->select(['prl.tax_rate', 'prl.taxable_amount', 'prl.tax_amount', 'tr.category as tax_category'])->get() as $line) {
                $rate = $this->scale((string) $line->tax_rate);
                $taxable = $this->scale((string) $line->taxable_amount);
                $vat = $this->scale((string) $line->tax_amount);

                $purchaseReturnsTaxable = bcadd($purchaseReturnsTaxable, $taxable, 4);
                $purchaseReturnsVat = bcadd($purchaseReturnsVat, $vat, 4);

                if (bccomp($rate, '0.0000', 4) > 0) {
                    $standardPurchasesTaxable = bcsub($standardPurchasesTaxable, $taxable, 4);
                    $standardPurchasesVat = bcsub($standardPurchasesVat, $vat, 4);
                } elseif ($line->tax_category === 'exempt') {
                    $exemptPurchasesTaxable = bcsub($exemptPurchasesTaxable, $taxable, 4);
                } else {
                    $zeroRatedPurchasesTaxable = bcsub($zeroRatedPurchasesTaxable, $taxable, 4);
                }
            }

            $totalPurchasesTaxable = bcadd(
                bcadd($standardPurchasesTaxable, $zeroRatedPurchasesTaxable, 4),
                $exemptPurchasesTaxable,
                4
            );
            $totalInputVat = $standardPurchasesVat;

            $netVatDue = bcsub($totalOutputVat, $totalInputVat, 4);
            $vatCmp = bccomp($netVatDue, '0.0000', 4);
            $vatStatus = $vatCmp > 0 ? 'payable' : ($vatCmp < 0 ? 'refundable' : 'zero');

            return [
                'report_type' => 'vat_return',
                'currency' => $tenant->currency ?: 'SAR',
                'from_date' => $fromDate,
                'to_date' => $toDate,
                'branch_id' => $branchId ?: null,
                'sales' => [
                    'standard_rated' => [
                        'taxable_amount' => $standardSalesTaxable,
                        'vat_amount' => $standardSalesVat,
                        'by_rate' => array_values($standardSalesByRate),
                    ],
                    'credit_notes_and_refunds' => [
                        'taxable_amount' => $adjustmentsTaxable,
                        'vat_amount' => $adjustmentsVat,
                    ],
                    'zero_rated' => [
                        'taxable_amount' => $zeroRatedSalesTaxable,
                        'vat_amount' => '0.0000',
                    ],
                    'exempt' => [
                        'taxable_amount' => $exemptSalesTaxable,
                        'vat_amount' => '0.0000',
                    ],
                    'total_taxable_amount' => $totalSalesTaxable,
                    'total_output_vat' => $totalOutputVat,
                ],
                'purchases' => [
                    'standard_rated' => [
                        'taxable_amount' => $standardPurchasesTaxable,
                        'vat_amount' => $standardPurchasesVat,
                    ],
                    'purchase_returns' => [
                        'taxable_amount' => $purchaseReturnsTaxable,
                        'vat_amount' => $purchaseReturnsVat,
                    ],
                    'zero_rated' => [
                        'taxable_amount' => $zeroRatedPurchasesTaxable,
                        'vat_amount' => '0.0000',
                    ],
                    'exempt' => [
                        'taxable_amount' => $exemptPurchasesTaxable,
                        'vat_amount' => '0.0000',
                    ],
                    'total_taxable_amount' => $totalPurchasesTaxable,
                    'total_input_vat' => $totalInputVat,
                ],
                'summary' => [
                    'total_output_vat' => $totalOutputVat,
                    'total_input_vat' => $totalInputVat,
                    'net_vat_due' => $netVatDue,
                    'status' => $vatStatus,
                ],
            ];
        });
    }

    /**
     * Branch Performance comparison + POS Shift Z-Report summary.
     *
     * @param  list<string>|null  $allowedBranchIds
     * @return array<string, mixed>
     */
    public function getBranchAndPosReport(string $fromDate, string $toDate, ?string $branchId = null, ?array $allowedBranchIds = null): array
    {
        return $this->rememberReport('branches_pos', [$fromDate, $toDate, $branchId, $allowedBranchIds], function () use ($fromDate, $toDate, $branchId, $allowedBranchIds): array {
            /** @var Tenant $tenant */
            $tenant = $this->tenantContext->tenant();

            $branchQuery = Branch::query()->orderByDesc('is_main')->orderBy('code');
            $this->applyColumnBranchFilter($branchQuery, 'id', $branchId, $allowedBranchIds);
            $branches = $branchQuery->get();

            // Invoice net revenue per branch
            $invAgg = DB::connection('pgsql')
                ->table('invoices')
                ->where('status', '!=', Invoice::STATUS_DRAFT)
                ->whereBetween('issue_date', [$fromDate, $toDate])
                ->selectRaw("branch_id, COALESCE(SUM(CASE WHEN document_type = 'credit_note' THEN -taxable_amount ELSE taxable_amount END), 0) as net_sales, COALESCE(SUM(CASE WHEN document_type = 'credit_note' THEN -total ELSE total END), 0) as gross_total")
                ->groupBy('branch_id')
                ->get()
                ->keyBy('branch_id');

            // POS net sales per branch
            $posAgg = DB::connection('pgsql')
                ->table('pos_orders')
                ->whereIn('status', [PosOrder::STATUS_COMPLETED, PosOrder::STATUS_REFUNDED])
                ->whereRaw('DATE(COALESCE(offline_created_at, created_at)) BETWEEN ? AND ?', [$fromDate, $toDate])
                ->selectRaw("branch_id, COALESCE(SUM(CASE WHEN order_kind = 'refund' THEN -taxable_amount ELSE taxable_amount END), 0) as net_sales, COALESCE(SUM(CASE WHEN order_kind = 'refund' THEN -total ELSE total END), 0) as gross_total, COUNT(*) as orders_count")
                ->groupBy('branch_id')
                ->get()
                ->keyBy('branch_id');

            // Expenses per branch
            $expAgg = DB::connection('pgsql')
                ->table('expenses')
                ->where('status', '!=', 'draft')
                ->whereBetween('expense_date', [$fromDate, $toDate])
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
                ->whereRaw('DATE(opened_at) BETWEEN ? AND ?', [$fromDate, $toDate])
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
        });
    }

    /**
     * @param  \Illuminate\Database\Query\Builder|\Illuminate\Database\Eloquent\Builder<\Illuminate\Database\Eloquent\Model>  $query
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

    /**
     * @param  \Illuminate\Database\Query\Builder|\Illuminate\Database\Eloquent\Builder<\Illuminate\Database\Eloquent\Model>  $query
     * @param  list<string>|null  $allowedBranchIds
     */
    private function applyColumnBranchFilter(object $query, string $column, ?string $branchId, ?array $allowedBranchIds): void
    {
        if ($branchId !== null && $branchId !== '') {
            $query->where($column, $branchId);

            return;
        }

        if ($allowedBranchIds !== null) {
            if ($allowedBranchIds === []) {
                $query->whereRaw('1 = 0');

                return;
            }
            $query->whereIn($column, $allowedBranchIds);
        }
    }

    /**
     * @param  list<mixed>  $params
     * @param  callable(): array<string, mixed>  $callback
     * @return array<string, mixed>
     */
    private function rememberReport(string $name, array $params, callable $callback): array
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        $version = $this->metricsService->getReportCacheVersion($tenant->id);
        $hash = md5(json_encode($params) ?: '');
        $key = "tenant:{$tenant->id}:reports:v{$version}:{$name}:{$hash}";

        return Cache::remember($key, self::CACHE_TTL_SECONDS, $callback);
    }

    private function scale(string $value): string
    {
        $clean = trim($value);
        if ($clean === '' || ! is_numeric($clean)) {
            return '0.0000';
        }

        return bcadd($clean, '0', 4);
    }

    /**
     * @param  list<object>  $counterAccounts
     */
    private function classifyCashFlowBucket(string $sourceType, array $counterAccounts): string
    {
        if (in_array($sourceType, ['partner_contribution', 'partner_withdrawal', 'opening'], true)) {
            return 'financing';
        }

        foreach ($counterAccounts as $acc) {
            if ($acc->type === 'equity' || $acc->sub_type === 'partner_current') {
                return 'financing';
            }
            if ($acc->type === 'asset' && str_starts_with((string) $acc->code, '12')) {
                return 'investing';
            }
        }

        return 'operating';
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
