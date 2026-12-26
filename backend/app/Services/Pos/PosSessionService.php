<?php

namespace App\Services\Pos;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Models\Account;
use App\Models\PosCashMovement;
use App\Models\PosOrder;
use App\Models\PosRegister;
use App\Models\PosSession;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\AccountingMetricsService;
use App\Services\Accounting\JournalEngineService;
use App\Services\Operations\LineCalculationService;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PosSessionService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly LineCalculationService $calc,
        private readonly JournalEngineService $journalEngine,
        private readonly AccountingMetricsService $metricsService,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function openSession(
        PosRegister $register,
        string $openingCash,
        User $actor,
        ?string $notes = null,
        ?Request $request = null
    ): PosSession {
        if (! $register->is_active) {
            throw new HttpResponseException(ApiResponse::error('POS register is inactive.', 422));
        }

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        $cleanOpening = $this->calc->roundHalfUp($openingCash, 4);

        if (bccomp($cleanOpening, '0.0000', 4) < 0) {
            throw new HttpResponseException(ApiResponse::error('Opening cash cannot be negative.', 422));
        }

        return DB::connection('pgsql')->transaction(function () use ($tenant, $register, $cleanOpening, $actor, $notes, $request): PosSession {
            DB::connection('pgsql')->select('SELECT pg_advisory_xact_lock(?)', [crc32("pos-session:{$tenant->id}:{$register->id}")]);

            if (PosSession::query()->where('register_id', $register->id)->where('status', PosSession::STATUS_OPEN)->exists()) {
                throw new HttpResponseException(ApiResponse::error(
                    'توجد وردية مفتوحة بالفعل على هذا الجهاز | An open POS session already exists on this register.',
                    422
                ));
            }

            $year = now()->format('Y');
            $sessionNumber = $this->allocateNextSessionNumber($year);

            /** @var PosSession $session */
            $session = PosSession::query()->create([
                'branch_id' => $register->branch_id,
                'register_id' => $register->id,
                'session_number' => $sessionNumber,
                'status' => PosSession::STATUS_OPEN,
                'opened_by' => $actor->id,
                'opened_at' => now(),
                'opening_cash' => $cleanOpening,
                'expected_cash' => $cleanOpening,
                'notes' => $notes,
            ]);

            $this->auditLogger->record(
                event: 'pos.session.opened',
                actor: $actor,
                auditable: $session,
                newValues: ['session_number' => $sessionNumber, 'opening_cash' => $cleanOpening],
                request: $request,
                tenantId: $tenant->id,
            );

            return $session->load(['register.branch', 'opener:id,name']);
        });
    }

    /**
     * Build live shift X-Report totals without closing the shift (all exact bcmath 4-decimal math).
     *
     * @return array<string, mixed>
     */
    public function buildXReport(PosSession $session): array
    {
        $orders = PosOrder::query()
            ->where('session_id', $session->id)
            ->whereIn('status', [PosOrder::STATUS_COMPLETED, PosOrder::STATUS_REFUNDED])
            ->with('payments')
            ->get();

        $grossSales = '0.0000';
        $salesTaxable = '0.0000';
        $salesTax = '0.0000';
        $salesCogs = '0.0000';
        $totalRefunds = '0.0000';
        $refundsTaxable = '0.0000';
        $refundsTax = '0.0000';
        $refundsCogs = '0.0000';

        $cashNet = '0.0000';
        $madaNet = '0.0000';
        $cardNet = '0.0000';
        $ordersCount = 0;
        $refundsCount = 0;

        foreach ($orders as $order) {
            if ($order->order_kind === PosOrder::KIND_SALE) {
                $ordersCount++;
                $grossSales = bcadd($grossSales, (string) $order->total, 4);
                $salesTaxable = bcadd($salesTaxable, (string) $order->taxable_amount, 4);
                $salesTax = bcadd($salesTax, (string) $order->tax_total, 4);
                $salesCogs = bcadd($salesCogs, (string) $order->cogs_total, 4);

                foreach ($order->payments as $pay) {
                    if ($pay->method === 'cash') {
                        $cashNet = bcadd($cashNet, (string) $pay->amount, 4);
                    } elseif ($pay->method === 'mada') {
                        $madaNet = bcadd($madaNet, (string) $pay->amount, 4);
                    } elseif ($pay->method === 'card') {
                        $cardNet = bcadd($cardNet, (string) $pay->amount, 4);
                    }
                }
            } else {
                $refundsCount++;
                $totalRefunds = bcadd($totalRefunds, (string) $order->total, 4);
                $refundsTaxable = bcadd($refundsTaxable, (string) $order->taxable_amount, 4);
                $refundsTax = bcadd($refundsTax, (string) $order->tax_total, 4);
                $refundsCogs = bcadd($refundsCogs, (string) $order->cogs_total, 4);

                foreach ($order->payments as $pay) {
                    if ($pay->method === 'cash') {
                        $cashNet = bcsub($cashNet, (string) $pay->amount, 4);
                    } elseif ($pay->method === 'mada') {
                        $madaNet = bcsub($madaNet, (string) $pay->amount, 4);
                    } elseif ($pay->method === 'card') {
                        $cardNet = bcsub($cardNet, (string) $pay->amount, 4);
                    }
                }
            }
        }

        $movements = PosCashMovement::query()
            ->where('session_id', $session->id)
            ->with(['counterAccount:id,code,name_ar,name_en', 'creator:id,name', 'approver:id,name'])
            ->orderBy('created_at')
            ->get();

        $cashInTotal = '0.0000';
        $cashOutTotal = '0.0000';
        foreach ($movements as $mv) {
            if ($mv->movement_type === PosCashMovement::TYPE_CASH_IN) {
                $cashInTotal = bcadd($cashInTotal, (string) $mv->amount, 4);
            } else {
                $cashOutTotal = bcadd($cashOutTotal, (string) $mv->amount, 4);
            }
        }

        $netSales = bcsub($grossSales, $totalRefunds, 4);
        $netTax = bcsub($salesTax, $refundsTax, 4);
        $netCogs = bcsub($salesCogs, $refundsCogs, 4);
        // Expected cash in drawer = opening + net_cash_sales + cash_in - cash_out
        $expectedCash = bcsub(
            bcadd(bcadd((string) $session->opening_cash, $cashNet, 4), $cashInTotal, 4),
            $cashOutTotal,
            4
        );

        return [
            'session_id' => $session->id,
            'session_number' => $session->session_number,
            'status' => $session->status,
            'opened_at' => $session->opened_at?->toIso8601String(),
            'opening_cash' => (string) $session->opening_cash,
            'cash_in_total' => $cashInTotal,
            'cash_out_total' => $cashOutTotal,
            'cash_movements' => $movements,
            'expected_cash' => $expectedCash,
            'gross_sales' => $grossSales,
            'sales_taxable' => $salesTaxable,
            'sales_tax' => $salesTax,
            'total_refunds' => $totalRefunds,
            'refunds_taxable' => $refundsTaxable,
            'refunds_tax' => $refundsTax,
            'net_sales' => $netSales,
            'total_tax' => $netTax,
            'net_cogs' => $netCogs,
            'cash_sales_total' => $cashNet,
            'mada_sales_total' => $madaNet,
            'card_sales_total' => $cardNet,
            'orders_count' => $ordersCount,
            'refunds_count' => $refundsCount,
            'held_orders_count' => PosOrder::query()->where('session_id', $session->id)->where('status', PosOrder::STATUS_HELD)->count(),
        ];
    }

    /**
     * Close a POS shift (Z-Report) with Offline-Sync Gate and single aggregated double-entry Journal Entry.
     */
    public function closeSession(
        PosSession $session,
        string $countedCash,
        ?string $notes,
        int $pendingOfflineCount,
        User $actor,
        ?Request $request = null
    ): PosSession {
        // Strict Offline-First Gate: refuse Z-Report closure if ANY local offline orders remain unsynced
        if ($pendingOfflineCount > 0) {
            throw new HttpResponseException(ApiResponse::error(
                "لا يمكن إغلاق الوردية (Z-Report) قبل مزامنة جميع الفواتير المعلقة محلياً ({$pendingOfflineCount} فاتورة معلقة) | Cannot close shift while {$pendingOfflineCount} offline order(s) are pending sync.",
                422,
                ['pending_offline_count' => ['All pending offline orders must be synced before closing the shift.']]
            ));
        }

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        $cleanCounted = $this->calc->roundHalfUp($countedCash, 4);

        if (bccomp($cleanCounted, '0.0000', 4) < 0) {
            throw new HttpResponseException(ApiResponse::error('Counted cash cannot be negative.', 422));
        }

        $closedSession = DB::connection('pgsql')->transaction(function () use (
            $tenant,
            $session,
            $cleanCounted,
            $notes,
            $actor,
            $request
        ): PosSession {
            /** @var PosSession $locked */
            $locked = PosSession::query()
                ->whereKey($session->id)
                ->with(['register.cashTreasury', 'register.madaTreasury', 'register.cardTreasury'])
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->status !== PosSession::STATUS_OPEN) {
                throw new HttpResponseException(ApiResponse::error('POS session is already closed.', 422));
            }

            $xReport = $this->buildXReport($locked);
            $expectedCash = (string) $xReport['expected_cash'];
            $cashInTotal = (string) $xReport['cash_in_total'];
            $cashOutTotal = (string) $xReport['cash_out_total'];
            $cashDifference = bcsub($cleanCounted, $expectedCash, 4);
            // Zero-double-count formula: net sales cash to post in Z-Report = counted - opening - cash_in + cash_out
            // (= net_cash_sales + cash_difference), because cash_in & cash_out were already posted live to GL!
            $actualNetCash = bcadd(
                bcsub(bcsub($cleanCounted, (string) $locked->opening_cash, 4), $cashInTotal, 4),
                $cashOutTotal,
                4
            );

            $journalId = null;
            $journalLines = $this->buildClosingJournalLines($locked->register, $xReport, $actualNetCash, $cashDifference, $locked->session_number);

            if (count($journalLines) >= 2) {
                $journal = $this->journalEngine->createAndPost([
                    'branch_id' => $locked->branch_id,
                    'entry_date' => now()->toDateString(),
                    'source_type' => 'pos_session',
                    'source_id' => $locked->id,
                    'description' => "إغلاق وردية الكاشير {$locked->session_number} ({$locked->register->name_ar})",
                    'reference' => $locked->session_number,
                    'currency' => $tenant->currency ?: 'SAR',
                    'idempotency_key' => "pos-session-close:{$locked->id}",
                    'lines' => $journalLines,
                ], $actor, $request);

                $journalId = $journal->id;
            }

            $locked->update([
                'status' => PosSession::STATUS_CLOSED,
                'closed_by' => $actor->id,
                'closed_at' => now(),
                'cash_in_total' => $cashInTotal,
                'cash_out_total' => $cashOutTotal,
                'expected_cash' => $expectedCash,
                'counted_cash' => $cleanCounted,
                'cash_difference' => $cashDifference,
                'gross_sales' => $xReport['gross_sales'],
                'total_refunds' => $xReport['total_refunds'],
                'net_sales' => $xReport['net_sales'],
                'total_tax' => $xReport['total_tax'],
                'cash_sales_total' => $xReport['cash_sales_total'],
                'mada_sales_total' => $xReport['mada_sales_total'],
                'card_sales_total' => $xReport['card_sales_total'],
                'orders_count' => $xReport['orders_count'],
                'refunds_count' => $xReport['refunds_count'],
                'closing_journal_entry_id' => $journalId,
                'notes' => $notes ?? $locked->notes,
            ]);

            $this->auditLogger->record(
                event: 'pos.session.closed',
                actor: $actor,
                auditable: $locked,
                newValues: [
                    'session_number' => $locked->session_number,
                    'net_sales' => $xReport['net_sales'],
                    'expected_cash' => $expectedCash,
                    'counted_cash' => $cleanCounted,
                    'cash_difference' => $cashDifference,
                    'closing_journal_entry_id' => $journalId,
                ],
                request: $request,
                tenantId: $tenant->id,
            );

            return $locked->fresh([
                'register.branch',
                'opener:id,name',
                'closer:id,name',
                'closingJournalEntry.lines.account:id,code,name_ar,name_en,sub_type',
            ]);
        });

        $this->metricsService->invalidateCache($tenant->id);

        return $closedSession;
    }

    /**
     * Build 100% balanced double-entry lines for aggregated POS shift closure (handles shortage & overage).
     *
     * @param  array<string, mixed>  $xReport
     * @return list<array<string, mixed>>
     */
    private function buildClosingJournalLines(
        PosRegister $register,
        array $xReport,
        string $actualNetCash,
        string $cashDifference,
        string $sessionNumber
    ): array {
        $lines = [];
        $cashAccountId = $register->cashTreasury->account_id;
        $madaAccountId = $register->madaTreasury?->account_id ?? $cashAccountId;
        $cardAccountId = $register->cardTreasury?->account_id ?? $madaAccountId;

        $posRevenueAccountId = $this->findSystemAccountId('pos_revenue')
            ?: $this->requireSystemAccountId('sales_revenue');
        $salesReturnsAccountId = $this->requireSystemAccountId('sales_returns');
        $vatOutputAccountId = $this->requireSystemAccountId('vat_output');
        $overShortAccountId = $this->requireSystemAccountId('cash_over_short');

        // 1. Actual Net Cash in Drawer (counted - opening)
        $this->pushSignedAssetLine($lines, $cashAccountId, $register->branch_id, "صافي نقدية وردية {$sessionNumber}", $actualNetCash);

        // 2. Mada Settlement Total
        $this->pushSignedAssetLine($lines, $madaAccountId, $register->branch_id, "مبيعات مدى وردية {$sessionNumber}", (string) $xReport['mada_sales_total']);

        // 3. Card Settlement Total
        $this->pushSignedAssetLine($lines, $cardAccountId, $register->branch_id, "مبيعات البطاقة وردية {$sessionNumber}", (string) $xReport['card_sales_total']);

        // 4. Cash Over / Short variance (Shortage -> Debit, Overage -> Credit)
        $diffCmp = bccomp($cashDifference, '0.0000', 4);
        if ($diffCmp < 0) {
            $lines[] = [
                'account_id' => $overShortAccountId,
                'branch_id' => $register->branch_id,
                'description' => "عجز صندوق وردية {$sessionNumber}",
                'debit' => substr($cashDifference, 1),
                'credit' => '0.0000',
            ];
        } elseif ($diffCmp > 0) {
            $lines[] = [
                'account_id' => $overShortAccountId,
                'branch_id' => $register->branch_id,
                'description' => "زيادة صندوق وردية {$sessionNumber}",
                'debit' => '0.0000',
                'credit' => $cashDifference,
            ];
        }

        // 5. Gross POS Revenue (Credit)
        if (bccomp((string) $xReport['sales_taxable'], '0.0000', 4) > 0) {
            $lines[] = [
                'account_id' => $posRevenueAccountId,
                'branch_id' => $register->branch_id,
                'description' => "إيرادات نقاط البيع — {$sessionNumber}",
                'debit' => '0.0000',
                'credit' => (string) $xReport['sales_taxable'],
            ];
        }

        // 6. POS Sales Returns (Debit)
        if (bccomp((string) $xReport['refunds_taxable'], '0.0000', 4) > 0) {
            $lines[] = [
                'account_id' => $salesReturnsAccountId,
                'branch_id' => $register->branch_id,
                'description' => "مرتجعات نقاط البيع — {$sessionNumber}",
                'debit' => (string) $xReport['refunds_taxable'],
                'credit' => '0.0000',
            ];
        }

        // 7. Net Output VAT (Credit if > 0, Debit if < 0)
        $netVat = (string) $xReport['total_tax'];
        $vatCmp = bccomp($netVat, '0.0000', 4);
        if ($vatCmp > 0) {
            $lines[] = [
                'account_id' => $vatOutputAccountId,
                'branch_id' => $register->branch_id,
                'description' => "ضريبة القيمة المضافة مخرجات (POS) — {$sessionNumber}",
                'debit' => '0.0000',
                'credit' => $netVat,
            ];
        } elseif ($vatCmp < 0) {
            $lines[] = [
                'account_id' => $vatOutputAccountId,
                'branch_id' => $register->branch_id,
                'description' => "تسوية ضريبة مرتجعات (POS) — {$sessionNumber}",
                'debit' => substr($netVat, 1),
                'credit' => '0.0000',
            ];
        }

        // 8. Optional Net COGS / Inventory pair
        $netCogs = (string) $xReport['net_cogs'];
        $cogsCmp = bccomp($netCogs, '0.0000', 4);
        if ($cogsCmp !== 0) {
            $cogsAccId = $this->findSystemAccountId('cogs');
            $invAccId = $this->findSystemAccountId('inventory');
            if ($cogsAccId !== null && $invAccId !== null) {
                $absCogs = $cogsCmp < 0 ? substr($netCogs, 1) : $netCogs;
                if ($cogsCmp > 0) {
                    $lines[] = [
                        'account_id' => $cogsAccId,
                        'branch_id' => $register->branch_id,
                        'description' => "تكلفة البضاعة المباعة (POS) — {$sessionNumber}",
                        'debit' => $absCogs,
                        'credit' => '0.0000',
                    ];
                    $lines[] = [
                        'account_id' => $invAccId,
                        'branch_id' => $register->branch_id,
                        'description' => "تخفيض المخزون (POS) — {$sessionNumber}",
                        'debit' => '0.0000',
                        'credit' => $absCogs,
                    ];
                } else {
                    $lines[] = [
                        'account_id' => $invAccId,
                        'branch_id' => $register->branch_id,
                        'description' => "استرجاع مخزون مرتجعات (POS) — {$sessionNumber}",
                        'debit' => $absCogs,
                        'credit' => '0.0000',
                    ];
                    $lines[] = [
                        'account_id' => $cogsAccId,
                        'branch_id' => $register->branch_id,
                        'description' => "عكس تكلفة البضاعة المباعة (POS) — {$sessionNumber}",
                        'debit' => '0.0000',
                        'credit' => $absCogs,
                    ];
                }
            }
        }

        return $lines;
    }

    /**
     * @param  list<array<string, mixed>>  $lines
     */
    private function pushSignedAssetLine(array &$lines, string $accountId, string $branchId, string $description, string $amount): void
    {
        $cmp = bccomp($amount, '0.0000', 4);
        if ($cmp > 0) {
            $lines[] = [
                'account_id' => $accountId,
                'branch_id' => $branchId,
                'description' => $description,
                'debit' => $amount,
                'credit' => '0.0000',
            ];
        } elseif ($cmp < 0) {
            $lines[] = [
                'account_id' => $accountId,
                'branch_id' => $branchId,
                'description' => $description,
                'debit' => '0.0000',
                'credit' => substr($amount, 1),
            ];
        }
    }

    private function allocateNextSessionNumber(string $year): string
    {
        $prefix = "SHF-{$year}-";
        $latest = PosSession::query()
            ->where('session_number', 'like', $prefix.'%')
            ->orderByDesc('session_number')
            ->value('session_number');

        $next = 1;
        if (is_string($latest) && preg_match('/^SHF-\d{4}-(\d+)$/', $latest, $m)) {
            $next = ((int) $m[1]) + 1;
        }

        return sprintf('SHF-%s-%04d', $year, $next);
    }

    private function requireSystemAccountId(string $subType): string
    {
        $id = $this->findSystemAccountId($subType);
        if ($id === null) {
            throw new HttpResponseException(ApiResponse::error("Required system account [{$subType}] not found.", 422));
        }

        return $id;
    }

    private function findSystemAccountId(string $subType): ?string
    {
        return Account::query()
            ->where('sub_type', $subType)
            ->where('is_group', false)
            ->orderBy('code')
            ->value('id');
    }
}
