<?php

namespace App\Services\Reports\Builders;

use App\Models\Invoice;
use App\Models\PosOrder;
use App\Models\Tenant;
use Illuminate\Support\Facades\DB;

class VatReturnReport
{
    use ReportQueryHelpers;

    /**
     * Saudi ZATCA VAT Return Report computed via pure PostgreSQL SUM()/GROUP BY aggregations
     * across Invoices, POS Orders, Expenses, Purchase Bills, and Purchase Returns.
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

        // 1. Posted Invoices & Credit Notes (SQL GROUP BY)
        $invoiceQuery = DB::connection('pgsql')
            ->table('invoice_lines as il')
            ->join('invoices as inv', 'inv.id', '=', 'il.invoice_id')
            ->leftJoin('tax_rates as tr', 'tr.id', '=', 'il.tax_rate_id')
            ->where('inv.status', '!=', Invoice::STATUS_DRAFT)
            ->whereBetween('inv.issue_date', [$fromDate, $toDate]);

        $this->applyColumnBranchFilter($invoiceQuery, 'inv.branch_id', $branchId, $allowedBranchIds);

        $invoiceGroups = $invoiceQuery
            ->selectRaw("inv.document_type, il.tax_rate, COALESCE(tr.category, '') AS tax_category, COALESCE(SUM(il.taxable_amount), 0) AS sum_taxable, COALESCE(SUM(il.tax_amount), 0) AS sum_vat")
            ->groupBy('inv.document_type', 'il.tax_rate', 'tr.category')
            ->get();

        // 2. Completed POS Sales & Refunds (SQL GROUP BY with indexable timestamp bounds)
        $posQuery = DB::connection('pgsql')
            ->table('pos_order_lines as pol')
            ->join('pos_orders as po', 'po.id', '=', 'pol.pos_order_id')
            ->leftJoin('tax_rates as tr', 'tr.id', '=', 'pol.tax_rate_id')
            ->whereIn('po.status', [PosOrder::STATUS_COMPLETED, PosOrder::STATUS_REFUNDED])
            ->whereRaw('COALESCE(po.offline_created_at, po.created_at) >= ? AND COALESCE(po.offline_created_at, po.created_at) < ?', [$fromTs, $toTsExclusive]);

        $this->applyColumnBranchFilter($posQuery, 'po.branch_id', $branchId, $allowedBranchIds);

        $posGroups = $posQuery
            ->selectRaw("po.order_kind, pol.tax_rate, COALESCE(tr.category, '') AS tax_category, COALESCE(SUM(pol.taxable_amount), 0) AS sum_taxable, COALESCE(SUM(pol.tax_amount), 0) AS sum_vat")
            ->groupBy('po.order_kind', 'pol.tax_rate', 'tr.category')
            ->get();

        $standardSalesTaxable = '0.0000';
        $standardSalesVat = '0.0000';
        $standardSalesByRate = [];
        $zeroRatedSalesTaxable = '0.0000';
        $exemptSalesTaxable = '0.0000';
        $adjustmentsTaxable = '0.0000';
        $adjustmentsVat = '0.0000';

        $accumulateSalesGroup = function (bool $isAdj, object $row) use (
            &$standardSalesTaxable,
            &$standardSalesVat,
            &$standardSalesByRate,
            &$zeroRatedSalesTaxable,
            &$exemptSalesTaxable,
            &$adjustmentsTaxable,
            &$adjustmentsVat
        ): void {
            $rate = $this->scale((string) $row->tax_rate);
            $taxable = $this->scale((string) $row->sum_taxable);
            $vat = $this->scale((string) $row->sum_vat);
            $category = (string) $row->tax_category;

            if ($isAdj) {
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

        foreach ($invoiceGroups as $row) {
            $accumulateSalesGroup((string) $row->document_type === Invoice::DOC_CREDIT_NOTE, $row);
        }
        foreach ($posGroups as $row) {
            $accumulateSalesGroup((string) $row->order_kind === PosOrder::KIND_REFUND, $row);
        }

        $totalSalesTaxable = bcsub(
            bcadd(bcadd($standardSalesTaxable, $zeroRatedSalesTaxable, 4), $exemptSalesTaxable, 4),
            $adjustmentsTaxable,
            4
        );
        $totalOutputVat = bcsub($standardSalesVat, $adjustmentsVat, 4);

        // 3. Posted Expenses & Supplier Bills (SQL GROUP BY)
        $expenseQuery = DB::connection('pgsql')
            ->table('expense_lines as el')
            ->join('expenses as ex', 'ex.id', '=', 'el.expense_id')
            ->leftJoin('tax_rates as tr', 'tr.id', '=', 'el.tax_rate_id')
            ->where('ex.status', '!=', 'draft')
            ->whereBetween('ex.expense_date', [$fromDate, $toDate]);

        $this->applyColumnBranchFilter($expenseQuery, 'ex.branch_id', $branchId, $allowedBranchIds);

        $expenseGroups = $expenseQuery
            ->selectRaw("CASE WHEN el.tax_rate > 0 THEN 'standard' WHEN COALESCE(tr.category, '') = 'exempt' THEN 'exempt' ELSE 'zero' END AS vat_bucket, COALESCE(SUM(el.taxable_amount), 0) AS sum_taxable, COALESCE(SUM(el.tax_amount), 0) AS sum_vat")
            ->groupByRaw("CASE WHEN el.tax_rate > 0 THEN 'standard' WHEN COALESCE(tr.category, '') = 'exempt' THEN 'exempt' ELSE 'zero' END")
            ->get();

        // 4. Posted Inventory Purchase Bills (SQL GROUP BY)
        $purchaseBillQuery = DB::connection('pgsql')
            ->table('purchase_bill_lines as pbl')
            ->join('purchase_bills as pb', 'pb.id', '=', 'pbl.purchase_bill_id')
            ->leftJoin('tax_rates as tr', 'tr.id', '=', 'pbl.tax_rate_id')
            ->whereIn('pb.status', ['posted', 'partially_paid', 'paid'])
            ->whereBetween('pb.bill_date', [$fromDate, $toDate]);

        $this->applyColumnBranchFilter($purchaseBillQuery, 'pb.branch_id', $branchId, $allowedBranchIds);

        $purchaseBillGroups = $purchaseBillQuery
            ->selectRaw("CASE WHEN pbl.tax_rate > 0 THEN 'standard' WHEN COALESCE(tr.category, '') = 'exempt' THEN 'exempt' ELSE 'zero' END AS vat_bucket, COALESCE(SUM(pbl.taxable_amount), 0) AS sum_taxable, COALESCE(SUM(pbl.tax_amount), 0) AS sum_vat")
            ->groupByRaw("CASE WHEN pbl.tax_rate > 0 THEN 'standard' WHEN COALESCE(tr.category, '') = 'exempt' THEN 'exempt' ELSE 'zero' END")
            ->get();

        $standardPurchasesTaxable = '0.0000';
        $standardPurchasesVat = '0.0000';
        $zeroRatedPurchasesTaxable = '0.0000';
        $exemptPurchasesTaxable = '0.0000';

        $accumulatePurchaseGroup = function (object $row) use (
            &$standardPurchasesTaxable,
            &$standardPurchasesVat,
            &$zeroRatedPurchasesTaxable,
            &$exemptPurchasesTaxable
        ): void {
            $taxable = $this->scale((string) $row->sum_taxable);
            $vat = $this->scale((string) $row->sum_vat);

            if ((string) $row->vat_bucket === 'standard') {
                $standardPurchasesTaxable = bcadd($standardPurchasesTaxable, $taxable, 4);
                $standardPurchasesVat = bcadd($standardPurchasesVat, $vat, 4);
            } elseif ((string) $row->vat_bucket === 'exempt') {
                $exemptPurchasesTaxable = bcadd($exemptPurchasesTaxable, $taxable, 4);
            } else {
                $zeroRatedPurchasesTaxable = bcadd($zeroRatedPurchasesTaxable, $taxable, 4);
            }
        };

        foreach ($expenseGroups as $row) {
            $accumulatePurchaseGroup($row);
        }
        foreach ($purchaseBillGroups as $row) {
            $accumulatePurchaseGroup($row);
        }

        // 5. Posted Purchase Returns (SQL GROUP BY — reverses Input VAT)
        $purchaseReturnQuery = DB::connection('pgsql')
            ->table('purchase_return_lines as prl')
            ->join('purchase_returns as pr', 'pr.id', '=', 'prl.purchase_return_id')
            ->leftJoin('tax_rates as tr', 'tr.id', '=', 'prl.tax_rate_id')
            ->where('pr.status', 'posted')
            ->whereBetween('pr.return_date', [$fromDate, $toDate]);

        $this->applyColumnBranchFilter($purchaseReturnQuery, 'pr.branch_id', $branchId, $allowedBranchIds);

        $purchaseReturnGroups = $purchaseReturnQuery
            ->selectRaw("CASE WHEN prl.tax_rate > 0 THEN 'standard' WHEN COALESCE(tr.category, '') = 'exempt' THEN 'exempt' ELSE 'zero' END AS vat_bucket, COALESCE(SUM(prl.taxable_amount), 0) AS sum_taxable, COALESCE(SUM(prl.tax_amount), 0) AS sum_vat")
            ->groupByRaw("CASE WHEN prl.tax_rate > 0 THEN 'standard' WHEN COALESCE(tr.category, '') = 'exempt' THEN 'exempt' ELSE 'zero' END")
            ->get();

        $purchaseReturnsTaxable = '0.0000';
        $purchaseReturnsVat = '0.0000';

        foreach ($purchaseReturnGroups as $row) {
            $taxable = $this->scale((string) $row->sum_taxable);
            $vat = $this->scale((string) $row->sum_vat);

            $purchaseReturnsTaxable = bcadd($purchaseReturnsTaxable, $taxable, 4);
            $purchaseReturnsVat = bcadd($purchaseReturnsVat, $vat, 4);

            if ((string) $row->vat_bucket === 'standard') {
                $standardPurchasesTaxable = bcsub($standardPurchasesTaxable, $taxable, 4);
                $standardPurchasesVat = bcsub($standardPurchasesVat, $vat, 4);
            } elseif ((string) $row->vat_bucket === 'exempt') {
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
    }
}
