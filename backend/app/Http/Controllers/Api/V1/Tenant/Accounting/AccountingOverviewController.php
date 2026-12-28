<?php

namespace App\Http\Controllers\Api\V1\Tenant\Accounting;

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\AccountingMetricsService;
use App\Services\Tenancy\BranchScopeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AccountingOverviewController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AccountingMetricsService $metricsService,
        private readonly BranchScopeService $branchScope,
    ) {}

    public function overview(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $scope = $this->branchScope->resolveReportBranchFilter(
            $actor,
            $request->filled('branch_id') ? (string) $request->query('branch_id') : null
        );

        $metrics = $this->metricsService->getDashboardMetrics(
            tenant: $tenant,
            branchId: $scope['branch_id'],
            allowedBranchIds: $scope['allowed_branch_ids'],
        );

        return ApiResponse::success($metrics, 'Accounting overview metrics fetched.');
    }

    public function trialBalance(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'from_date' => ['nullable', 'date_format:Y-m-d'],
            'to_date' => ['nullable', 'date_format:Y-m-d'],
            'branch_id' => ['nullable', 'string'],
        ]);

        $scope = $this->branchScope->resolveReportBranchFilter(
            $actor,
            $validated['branch_id'] ?? null
        );

        $report = $this->metricsService->getTrialBalance(
            fromDate: $validated['from_date'] ?? null,
            toDate: $validated['to_date'] ?? null,
            branchId: $scope['branch_id'],
            allowedBranchIds: $scope['allowed_branch_ids'],
        );

        return ApiResponse::success($report, 'Trial balance generated.');
    }
}
