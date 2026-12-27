<?php

namespace App\Http\Controllers\Api\V1\Tenant\Reports;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\Reports\FinancialReportService;
use App\Services\Tenancy\BranchScopeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class FinancialReportController extends Controller
{
    public function __construct(
        private readonly FinancialReportService $reportService,
        private readonly BranchScopeService $branchScope,
    ) {}

    public function incomeStatement(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'from_date' => ['nullable', 'date_format:Y-m-d'],
            'to_date' => ['nullable', 'date_format:Y-m-d'],
            'branch_id' => ['nullable', 'uuid'],
            'cost_center_id' => ['nullable', 'uuid'],
        ]);

        $scope = $this->branchScope->resolveReportBranchFilter($actor, $validated['branch_id'] ?? null);
        $fromDate = $validated['from_date'] ?? now()->startOfYear()->toDateString();
        $toDate = $validated['to_date'] ?? now()->toDateString();

        $report = $this->reportService->getIncomeStatement(
            fromDate: $fromDate,
            toDate: $toDate,
            branchId: $scope['branch_id'],
            costCenterId: $validated['cost_center_id'] ?? null,
            allowedBranchIds: $scope['allowed_branch_ids'],
        );

        return ApiResponse::success($report, 'Income statement generated.');
    }

    public function balanceSheet(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'as_of_date' => ['nullable', 'date_format:Y-m-d'],
            'branch_id' => ['nullable', 'uuid'],
        ]);

        $scope = $this->branchScope->resolveReportBranchFilter($actor, $validated['branch_id'] ?? null);
        $asOfDate = $validated['as_of_date'] ?? now()->toDateString();

        $report = $this->reportService->getBalanceSheet(
            asOfDate: $asOfDate,
            branchId: $scope['branch_id'],
            allowedBranchIds: $scope['allowed_branch_ids'],
        );

        return ApiResponse::success($report, 'Balance sheet generated.');
    }

    public function cashFlow(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'from_date' => ['nullable', 'date_format:Y-m-d'],
            'to_date' => ['nullable', 'date_format:Y-m-d'],
            'branch_id' => ['nullable', 'uuid'],
        ]);

        $scope = $this->branchScope->resolveReportBranchFilter($actor, $validated['branch_id'] ?? null);
        $fromDate = $validated['from_date'] ?? now()->startOfYear()->toDateString();
        $toDate = $validated['to_date'] ?? now()->toDateString();

        $report = $this->reportService->getCashFlowStatement(
            fromDate: $fromDate,
            toDate: $toDate,
            branchId: $scope['branch_id'],
            allowedBranchIds: $scope['allowed_branch_ids'],
        );

        return ApiResponse::success($report, 'Cash flow statement generated.');
    }

    public function vatReturn(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'from_date' => ['nullable', 'date_format:Y-m-d'],
            'to_date' => ['nullable', 'date_format:Y-m-d'],
            'branch_id' => ['nullable', 'uuid'],
        ]);

        $scope = $this->branchScope->resolveReportBranchFilter($actor, $validated['branch_id'] ?? null);
        $fromDate = $validated['from_date'] ?? now()->startOfQuarter()->toDateString();
        $toDate = $validated['to_date'] ?? now()->toDateString();

        $report = $this->reportService->getVatReturnReport(
            fromDate: $fromDate,
            toDate: $toDate,
            branchId: $scope['branch_id'],
            allowedBranchIds: $scope['allowed_branch_ids'],
        );

        return ApiResponse::success($report, 'ZATCA VAT return report generated.');
    }

    public function branchesPos(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'from_date' => ['nullable', 'date_format:Y-m-d'],
            'to_date' => ['nullable', 'date_format:Y-m-d'],
            'branch_id' => ['nullable', 'uuid'],
        ]);

        $scope = $this->branchScope->resolveReportBranchFilter($actor, $validated['branch_id'] ?? null);
        $fromDate = $validated['from_date'] ?? now()->startOfMonth()->toDateString();
        $toDate = $validated['to_date'] ?? now()->toDateString();

        $report = $this->reportService->getBranchAndPosReport(
            fromDate: $fromDate,
            toDate: $toDate,
            branchId: $scope['branch_id'],
            allowedBranchIds: $scope['allowed_branch_ids'],
        );

        return ApiResponse::success($report, 'Branches and POS shift report generated.');
    }
}
