<?php

namespace App\Http\Controllers\Api\V1\Tenant\Pos;

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\PosKitchenTicket;
use App\Models\PosOrder;
use App\Models\PosRegister;
use App\Models\PosSession;
use App\Models\PosTable;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Platform\TenantFeatureService;
use App\Services\Tenancy\BranchScopeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PosDashboardController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly BranchScopeService $branchScope,
        private readonly TenantFeatureService $featureService,
    ) {}

    public function summary(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $requestedBranchId = $request->filled('branch_id') ? (string) $request->query('branch_id') : null;
        $todayStart = now()->startOfDay()->format('Y-m-d H:i:s');
        $tomorrowStart = now()->addDay()->startOfDay()->format('Y-m-d H:i:s');
        $monthStartTs = now()->startOfMonth()->startOfDay()->format('Y-m-d H:i:s');
        $nextMonthStartTs = now()->addMonthNoOverflow()->startOfMonth()->startOfDay()->format('Y-m-d H:i:s');

        // Today's POS sales & orders count (indexable range on idx_pos_ord_ten_eff_date)
        $todayQuery = PosOrder::query()
            ->whereIn('status', [PosOrder::STATUS_COMPLETED, PosOrder::STATUS_REFUNDED])
            ->whereRaw('COALESCE(offline_created_at, created_at) >= ? AND COALESCE(offline_created_at, created_at) < ?', [$todayStart, $tomorrowStart]);
        $this->branchScope->scopeQuery($todayQuery, $actor, 'branch_id', $requestedBranchId);

        $todayRow = $todayQuery
            ->selectRaw("COALESCE(SUM(CASE WHEN order_kind = 'refund' THEN -total ELSE total END), 0) as net_total, COUNT(*) as orders_count")
            ->first();

        // Month's POS sales & orders count (indexable range on idx_pos_ord_ten_eff_date)
        $monthQuery = PosOrder::query()
            ->whereIn('status', [PosOrder::STATUS_COMPLETED, PosOrder::STATUS_REFUNDED])
            ->whereRaw('COALESCE(offline_created_at, created_at) >= ? AND COALESCE(offline_created_at, created_at) < ?', [$monthStartTs, $nextMonthStartTs]);
        $this->branchScope->scopeQuery($monthQuery, $actor, 'branch_id', $requestedBranchId);

        $monthRow = $monthQuery
            ->selectRaw("COALESCE(SUM(CASE WHEN order_kind = 'refund' THEN -total ELSE total END), 0) as net_total, COUNT(*) as orders_count")
            ->first();

        // Open shifts
        $sessionsQuery = PosSession::query()
            ->where('status', PosSession::STATUS_OPEN)
            ->with([
                'register:id,code,name_ar,name_en,mode',
                'branch:id,code,name_ar,name_en',
                'opener:id,name',
            ])
            ->orderByDesc('opened_at');
        $this->branchScope->scopeQuery($sessionsQuery, $actor, 'branch_id', $requestedBranchId);
        $openSessions = $sessionsQuery->get();

        // Active registers
        $registersQuery = PosRegister::query()->where('is_active', true);
        $this->branchScope->scopeQuery($registersQuery, $actor, 'branch_id', $requestedBranchId);
        $activeRegistersCount = $registersQuery->count();

        $fnbEnabled = $this->featureService->hasFeature($tenant, 'pos_fnb');
        $tablesSummary = null;
        $kdsSummary = null;

        if ($fnbEnabled) {
            $tablesQuery = PosTable::query()->where('is_active', true);
            $this->branchScope->scopeQuery($tablesQuery, $actor, 'branch_id', $requestedBranchId);
            $tableCounts = $tablesQuery
                ->selectRaw('status, COUNT(*) as cnt')
                ->groupBy('status')
                ->pluck('cnt', 'status');

            $tablesSummary = [
                'total' => (int) $tableCounts->sum(),
                'available' => (int) ($tableCounts['available'] ?? 0),
                'occupied' => (int) ($tableCounts['occupied'] ?? 0),
                'reserved' => (int) ($tableCounts['reserved'] ?? 0),
                'billing' => (int) ($tableCounts['billing'] ?? 0),
            ];

            $kdsQuery = PosKitchenTicket::query()
                ->whereIn('status', ['pending', 'preparing', 'ready']);
            $this->branchScope->scopeQuery($kdsQuery, $actor, 'branch_id', $requestedBranchId);
            $kdsCounts = $kdsQuery
                ->selectRaw('status, COUNT(*) as cnt')
                ->groupBy('status')
                ->pluck('cnt', 'status');

            $kdsSummary = [
                'pending' => (int) ($kdsCounts['pending'] ?? 0),
                'preparing' => (int) ($kdsCounts['preparing'] ?? 0),
                'ready' => (int) ($kdsCounts['ready'] ?? 0),
                'active_total' => (int) $kdsCounts->sum(),
            ];
        }

        return ApiResponse::success([
            'currency' => $tenant->currency ?: 'SAR',
            'branch_id' => ($requestedBranchId !== null && $requestedBranchId !== '' && $requestedBranchId !== 'all')
                ? $requestedBranchId
                : null,
            'today_sales' => bcadd((string) ($todayRow->net_total ?? '0'), '0', 4),
            'month_sales' => bcadd((string) ($monthRow->net_total ?? '0'), '0', 4),
            'today_orders_count' => (int) ($todayRow->orders_count ?? 0),
            'month_orders_count' => (int) ($monthRow->orders_count ?? 0),
            'open_sessions_count' => $openSessions->count(),
            'open_sessions' => $openSessions,
            'active_registers_count' => $activeRegistersCount,
            'fnb_enabled' => $fnbEnabled,
            'tables_summary' => $tablesSummary,
            'kds_summary' => $kdsSummary,
        ], 'POS dashboard summary loaded.');
    }
}
