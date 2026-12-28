<?php

namespace App\Services\Reports;

use App\Core\Tenancy\TenantContext;
use App\Models\Tenant;
use App\Services\Accounting\AccountingMetricsService;
use App\Services\Reports\Builders\BalanceSheetReport;
use App\Services\Reports\Builders\BranchPosReport;
use App\Services\Reports\Builders\CashFlowReport;
use App\Services\Reports\Builders\IncomeStatementReport;
use App\Services\Reports\Builders\VatReturnReport;
use Illuminate\Support\Facades\Cache;

class FinancialReportService
{
    public const CACHE_TTL_SECONDS = 180;

    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AccountingMetricsService $metricsService,
        private readonly IncomeStatementReport $incomeStatementReport,
        private readonly BalanceSheetReport $balanceSheetReport,
        private readonly CashFlowReport $cashFlowReport,
        private readonly VatReturnReport $vatReturnReport,
        private readonly BranchPosReport $branchPosReport,
    ) {}

    /**
     * Income Statement (Profit & Loss) over a date range with bcmath 4-decimal precision.
     *
     * @param  list<string>|null  $allowedBranchIds
     * @return array<string, mixed>
     */
    public function getIncomeStatement(
        string $fromDate,
        string $toDate,
        ?string $branchId = null,
        ?string $costCenterId = null,
        ?array $allowedBranchIds = null
    ): array {
        return $this->rememberReport(
            'income_statement',
            [$fromDate, $toDate, $branchId, $costCenterId, $allowedBranchIds],
            fn (): array => $this->incomeStatementReport->build(
                $this->tenantContext->tenant(),
                $fromDate,
                $toDate,
                $branchId,
                $costCenterId,
                $allowedBranchIds
            )
        );
    }

    /**
     * Balance Sheet (Statement of Financial Position) as of a date.
     *
     * @param  list<string>|null  $allowedBranchIds
     * @return array<string, mixed>
     */
    public function getBalanceSheet(
        string $asOfDate,
        ?string $branchId = null,
        ?array $allowedBranchIds = null
    ): array {
        return $this->rememberReport(
            'balance_sheet',
            [$asOfDate, $branchId, $allowedBranchIds],
            fn (): array => $this->balanceSheetReport->build(
                $this->tenantContext->tenant(),
                $asOfDate,
                $branchId,
                $allowedBranchIds
            )
        );
    }

    /**
     * Direct-method Cash Flow Statement across Cash, Bank, and POS Clearing accounts.
     *
     * @param  list<string>|null  $allowedBranchIds
     * @return array<string, mixed>
     */
    public function getCashFlowStatement(
        string $fromDate,
        string $toDate,
        ?string $branchId = null,
        ?array $allowedBranchIds = null
    ): array {
        return $this->rememberReport(
            'cash_flow',
            [$fromDate, $toDate, $branchId, $allowedBranchIds],
            fn (): array => $this->cashFlowReport->build(
                $this->tenantContext->tenant(),
                $fromDate,
                $toDate,
                $branchId,
                $allowedBranchIds
            )
        );
    }

    /**
     * Saudi ZATCA VAT Return Report (Output VAT, Input VAT, and Net VAT Due).
     *
     * @param  list<string>|null  $allowedBranchIds
     * @return array<string, mixed>
     */
    public function getVatReturnReport(
        string $fromDate,
        string $toDate,
        ?string $branchId = null,
        ?array $allowedBranchIds = null
    ): array {
        return $this->rememberReport(
            'vat_return',
            [$fromDate, $toDate, $branchId, $allowedBranchIds],
            fn (): array => $this->vatReturnReport->build(
                $this->tenantContext->tenant(),
                $fromDate,
                $toDate,
                $branchId,
                $allowedBranchIds
            )
        );
    }

    /**
     * Branch Performance comparison + POS Shift Z-Report summary.
     *
     * @param  list<string>|null  $allowedBranchIds
     * @return array<string, mixed>
     */
    public function getBranchAndPosReport(
        string $fromDate,
        string $toDate,
        ?string $branchId = null,
        ?array $allowedBranchIds = null
    ): array {
        return $this->rememberReport(
            'branches_pos',
            [$fromDate, $toDate, $branchId, $allowedBranchIds],
            fn (): array => $this->branchPosReport->build(
                $this->tenantContext->tenant(),
                $fromDate,
                $toDate,
                $branchId,
                $allowedBranchIds
            )
        );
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
}
