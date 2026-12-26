<?php

namespace App\Http\Controllers\Api\V1\SuperAdmin;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\CheckoutSession;
use App\Models\ContactLead;
use App\Models\Plan;
use App\Models\PlatformInvoice;
use App\Models\SupportTicket;
use App\Models\Tenant;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class DashboardController extends Controller
{
    public function index(): JsonResponse
    {
        $tenantsByStatus = Tenant::query()
            ->select('status', DB::raw('COUNT(*) AS count'))
            ->groupBy('status')
            ->pluck('count', 'status')
            ->map(static fn ($v): int => (int) $v)
            ->all();

        $totalTenants = array_sum($tenantsByStatus);

        // Compute exact MRR using bcmath (zero float drift) from active tenants with plans
        $activeMonthlyPrices = Tenant::query()
            ->join('plans', 'tenants.plan_id', '=', 'plans.id')
            ->where('tenants.status', Tenant::STATUS_ACTIVE)
            ->whereNull('tenants.deleted_at')
            ->pluck('plans.price_monthly');

        $mrr = '0.0000';
        foreach ($activeMonthlyPrices as $price) {
            $mrr = bcadd($mrr, (string) $price, 4);
        }

        // Exact collected platform invoice revenue (bcmath)
        $paidInvoiceTotals = PlatformInvoice::query()
            ->where('status', PlatformInvoice::STATUS_PAID)
            ->pluck('total');
        $collectedRevenue = '0.0000';
        foreach ($paidInvoiceTotals as $amt) {
            $collectedRevenue = bcadd($collectedRevenue, (string) $amt, 4);
        }

        $pendingBankTransfers = CheckoutSession::query()
            ->where('status', CheckoutSession::STATUS_AWAITING_BANK_APPROVAL)
            ->count();

        $newLeadsCount = ContactLead::query()
            ->where('status', ContactLead::STATUS_NEW)
            ->count();

        $openStatuses = ['open', 'in_progress', 'waiting_customer'];
        $ticketsByDepartment = SupportTicket::query()
            ->whereIn('status', $openStatuses)
            ->select('department', DB::raw('COUNT(*) AS count'))
            ->groupBy('department')
            ->pluck('count', 'department')
            ->map(static fn ($v): int => (int) $v)
            ->all();

        $ticketsBySource = SupportTicket::query()
            ->select('source', DB::raw('COUNT(*) AS count'))
            ->groupBy('source')
            ->pluck('count', 'source')
            ->map(static fn ($v): int => (int) $v)
            ->all();

        $openTicketsCount = array_sum($ticketsByDepartment);

        $recentTenants = Tenant::query()
            ->with('plan:id,code,name_ar,name_en,price_monthly,currency')
            ->latest('created_at')
            ->limit(5)
            ->get();

        $recentTickets = SupportTicket::query()
            ->with('tenant:id,name,slug')
            ->latest('created_at')
            ->limit(5)
            ->get();

        return ApiResponse::success([
            'metrics' => [
                'total_tenants' => $totalTenants,
                'active_tenants' => $tenantsByStatus[Tenant::STATUS_ACTIVE] ?? 0,
                'trial_tenants' => $tenantsByStatus[Tenant::STATUS_TRIAL] ?? 0,
                'suspended_tenants' => $tenantsByStatus[Tenant::STATUS_SUSPENDED] ?? 0,
                'open_tickets' => $openTicketsCount,
                'mrr' => $mrr,
                'mrr_currency' => 'SAR',
                'collected_revenue' => $collectedRevenue,
                'pending_bank_transfers' => $pendingBankTransfers,
                'new_leads_count' => $newLeadsCount,
                'plans_total' => Plan::query()->count(),
                'plans_active' => Plan::query()->where('is_active', true)->count(),
            ],
            'tenants_by_status' => $tenantsByStatus,
            'open_tickets_by_department' => $ticketsByDepartment,
            'tickets_by_source' => $ticketsBySource,
            'recent_tenants' => $recentTenants,
            'recent_tickets' => $recentTickets,
        ], 'Platform dashboard loaded.');
    }
}
