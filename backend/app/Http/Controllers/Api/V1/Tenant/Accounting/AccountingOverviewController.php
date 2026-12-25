<?php

namespace App\Http\Controllers\Api\V1\Tenant\Accounting;

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Services\Accounting\AccountingMetricsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AccountingOverviewController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AccountingMetricsService $metricsService,
    ) {}

    public function overview(): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        $metrics = $this->metricsService->getDashboardMetrics($tenant);

        return ApiResponse::success($metrics, 'Accounting overview metrics fetched.');
    }

    public function trialBalance(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'from_date' => ['nullable', 'date_format:Y-m-d'],
            'to_date' => ['nullable', 'date_format:Y-m-d'],
        ]);

        $report = $this->metricsService->getTrialBalance(
            fromDate: $validated['from_date'] ?? null,
            toDate: $validated['to_date'] ?? null,
        );

        return ApiResponse::success($report, 'Trial balance generated.');
    }
}
