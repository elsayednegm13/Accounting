<?php

namespace App\Http\Controllers\Api\V1\Tenant\Reports;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Services\Reports\FinancialReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class FinancialReportController extends Controller
{
    public function __construct(
        private readonly FinancialReportService $reportService,
    ) {}

    public function incomeStatement(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'from_date' => ['nullable', 'date_format:Y-m-d'],
            'to_date' => ['nullable', 'date_format:Y-m-d'],
            'branch_id' => ['nullable', 'uuid'],
            'cost_center_id' => ['nullable', 'uuid'],
        ]);

        $fromDate = $validated['from_date'] ?? now()->startOfYear()->toDateString();
        $toDate = $validated['to_date'] ?? now()->toDateString();

        $report = $this->reportService->getIncomeStatement(
            fromDate: $fromDate,
            toDate: $toDate,
            branchId: $validated['branch_id'] ?? null,
            costCenterId: $validated['cost_center_id'] ?? null,
        );

        return ApiResponse::success($report, 'Income statement generated.');
    }

    public function balanceSheet(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'as_of_date' => ['nullable', 'date_format:Y-m-d'],
            'branch_id' => ['nullable', 'uuid'],
        ]);

        $asOfDate = $validated['as_of_date'] ?? now()->toDateString();

        $report = $this->reportService->getBalanceSheet(
            asOfDate: $asOfDate,
            branchId: $validated['branch_id'] ?? null,
        );

        return ApiResponse::success($report, 'Balance sheet generated.');
    }

    public function cashFlow(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'from_date' => ['nullable', 'date_format:Y-m-d'],
            'to_date' => ['nullable', 'date_format:Y-m-d'],
            'branch_id' => ['nullable', 'uuid'],
        ]);

        $fromDate = $validated['from_date'] ?? now()->startOfYear()->toDateString();
        $toDate = $validated['to_date'] ?? now()->toDateString();

        $report = $this->reportService->getCashFlowStatement(
            fromDate: $fromDate,
            toDate: $toDate,
            branchId: $validated['branch_id'] ?? null,
        );

        return ApiResponse::success($report, 'Cash flow statement generated.');
    }

    public function vatReturn(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'from_date' => ['nullable', 'date_format:Y-m-d'],
            'to_date' => ['nullable', 'date_format:Y-m-d'],
            'branch_id' => ['nullable', 'uuid'],
        ]);

        $fromDate = $validated['from_date'] ?? now()->startOfQuarter()->toDateString();
        $toDate = $validated['to_date'] ?? now()->toDateString();

        $report = $this->reportService->getVatReturnReport(
            fromDate: $fromDate,
            toDate: $toDate,
            branchId: $validated['branch_id'] ?? null,
        );

        return ApiResponse::success($report, 'ZATCA VAT return report generated.');
    }

    public function branchesPos(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'from_date' => ['nullable', 'date_format:Y-m-d'],
            'to_date' => ['nullable', 'date_format:Y-m-d'],
            'branch_id' => ['nullable', 'uuid'],
        ]);

        $fromDate = $validated['from_date'] ?? now()->startOfMonth()->toDateString();
        $toDate = $validated['to_date'] ?? now()->toDateString();

        $report = $this->reportService->getBranchAndPosReport(
            fromDate: $fromDate,
            toDate: $toDate,
            branchId: $validated['branch_id'] ?? null,
        );

        return ApiResponse::success($report, 'Branches and POS shift report generated.');
    }
}
