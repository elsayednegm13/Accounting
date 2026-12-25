<?php

namespace App\Http\Controllers\Api\V1\Tenant\Accounting;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\AccountingPeriod;
use App\Models\FiscalYear;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\AccountingMetricsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AccountingPeriodController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AccountingMetricsService $metricsService,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function index(): JsonResponse
    {
        $fiscalYears = FiscalYear::query()
            ->with(['periods' => static fn ($q) => $q->with('lockedBy:id,name')->withCount('journalEntries')->orderBy('period_number')])
            ->orderByDesc('start_date')
            ->get();

        return ApiResponse::success(['fiscal_years' => $fiscalYears], 'Fiscal years and accounting periods fetched.');
    }

    public function lock(Request $request, AccountingPeriod $period): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        if ($period->status === AccountingPeriod::STATUS_LOCKED) {
            return ApiResponse::success(['period' => $period], 'Accounting period is already locked.');
        }

        $period->update([
            'status' => AccountingPeriod::STATUS_LOCKED,
            'locked_at' => now(),
            'locked_by' => $actor->id,
        ]);

        $this->metricsService->invalidateCache($tenant->id);

        $this->auditLogger->record(
            event: 'accounting.period.locked',
            actor: $actor,
            auditable: $period,
            oldValues: ['status' => AccountingPeriod::STATUS_OPEN],
            newValues: ['status' => AccountingPeriod::STATUS_LOCKED],
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(
            ['period' => $period->fresh('lockedBy:id,name')],
            'Accounting period locked successfully.'
        );
    }

    public function unlock(Request $request, AccountingPeriod $period): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $period->load('fiscalYear');
        if ($period->fiscalYear?->status === FiscalYear::STATUS_CLOSED) {
            return ApiResponse::error('Cannot unlock a period belonging to a closed fiscal year.', 422);
        }

        $period->update([
            'status' => AccountingPeriod::STATUS_OPEN,
            'locked_at' => null,
            'locked_by' => null,
        ]);

        $this->metricsService->invalidateCache($tenant->id);

        $this->auditLogger->record(
            event: 'accounting.period.unlocked',
            actor: $actor,
            auditable: $period,
            oldValues: ['status' => AccountingPeriod::STATUS_LOCKED],
            newValues: ['status' => AccountingPeriod::STATUS_OPEN],
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(['period' => $period->fresh()], 'Accounting period reopened.');
    }
}
