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

        // Monthly revenue & new subscriptions trend across the last 6 months (exact bcmath)
        $monthlyTrend = $this->buildMonthlyRevenueTrend();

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
            'monthly_revenue_trend' => $monthlyTrend,
            'recent_tenants' => $recentTenants,
            'recent_tickets' => $recentTickets,
        ], 'Platform dashboard loaded.');
    }

    /**
     * Build chronological 6-month revenue & tenant-growth series for dashboard area chart.
     *
     * @return list<array<string, mixed>>
     */
    private function buildMonthlyRevenueTrend(): array
    {
        $arabicMonths = [
            1 => 'يناير', 2 => 'فبراير', 3 => 'مارس', 4 => 'أبريل',
            5 => 'مايو', 6 => 'يونيو', 7 => 'يوليو', 8 => 'أغسطس',
            9 => 'سبتمبر', 10 => 'أكتوبر', 11 => 'نوفمبر', 12 => 'ديسمبر',
        ];

        $startMonth = now()->startOfMonth()->subMonths(5);
        $paidInvoices = PlatformInvoice::query()
            ->where('status', PlatformInvoice::STATUS_PAID)
            ->where(static function ($q) use ($startMonth): void {
                $q->where('paid_at', '>=', $startMonth)
                    ->orWhere(static function ($q2) use ($startMonth): void {
                        $q2->whereNull('paid_at')->where('issue_date', '>=', $startMonth->toDateString());
                    });
            })
            ->get(['total', 'paid_at', 'issue_date']);

        $tenants = Tenant::query()
            ->where('created_at', '>=', $startMonth)
            ->get(['created_at']);

        $revenueByYm = [];
        $invoicesByYm = [];
        foreach ($paidInvoices as $inv) {
            $ym = $inv->paid_at ? $inv->paid_at->format('Y-m') : $inv->issue_date->format('Y-m');
            $revenueByYm[$ym] = bcadd($revenueByYm[$ym] ?? '0.0000', (string) $inv->total, 4);
            $invoicesByYm[$ym] = ($invoicesByYm[$ym] ?? 0) + 1;
        }

        $tenantsByYm = [];
        foreach ($tenants as $t) {
            if ($t->created_at !== null) {
                $ym = $t->created_at->format('Y-m');
                $tenantsByYm[$ym] = ($tenantsByYm[$ym] ?? 0) + 1;
            }
        }

        $series = [];
        for ($i = 5; $i >= 0; $i--) {
            $cursor = now()->startOfMonth()->subMonths($i);
            $ym = $cursor->format('Y-m');
            $m = (int) $cursor->format('n');
            $series[] = [
                'month' => $ym,
                'label_ar' => ($arabicMonths[$m] ?? $ym).' '.$cursor->format('Y'),
                'label_en' => $cursor->format('M Y'),
                'revenue' => $revenueByYm[$ym] ?? '0.0000',
                'invoices_count' => $invoicesByYm[$ym] ?? 0,
                'new_tenants' => $tenantsByYm[$ym] ?? 0,
            ];
        }

        return $series;
    }
}
