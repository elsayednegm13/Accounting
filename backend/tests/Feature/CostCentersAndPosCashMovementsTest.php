<?php

use App\Core\Tenancy\TenantContext;
use App\Models\Account;
use App\Models\Branch;
use App\Models\BranchItemStock;
use App\Models\Contact;
use App\Models\Item;
use App\Models\ItemBatch;
use App\Models\Plan;
use App\Models\PosOrder;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\TenantRole;
use App\Models\TreasuryAccount;
use App\Models\User;
use App\Services\Accounting\AccountingBootstrapService;
use App\Services\Accounting\ChartOfAccountsTemplateService;
use App\Services\Accounting\JournalEngineService;
use App\Services\Operations\InventoryService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

function setupRetailAndCostCenterTenant(string $slug): array
{
    $context = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);
    $bootstrap = app(AccountingBootstrapService::class);

    $tenant = Tenant::query()->create([
        'name' => 'شركة مراكز التكلفة والكاشير',
        'slug' => $slug,
        'status' => Tenant::STATUS_ACTIVE,
        'currency' => 'SAR',
        'settings' => [
            'name_ar' => 'شركة مراكز التكلفة والكاشير',
            'name_en' => 'Cost Center & Retail Co.',
            'vat_number' => '310123456700003',
            'allow_negative_stock' => false,
        ],
        'features' => array_merge(Plan::DEFAULT_FEATURES, [
            'accounting_core' => true,
            'inventory' => true,
            'pos_retail' => true,
            'pos_fnb' => false,
        ]),
    ]);

    $meta = $context->runForTenant($tenant, static function () use ($rbac, $bootstrap, $tenant): array {
        $owner = User::query()->create([
            'name' => 'المشرف العام',
            'email' => "owner@{$tenant->slug}.test",
            'password' => 'Password123!',
        ]);
        $rbac->provisionDefaultsForCurrentTenant($tenant, $owner);
        $bootstrap->initializeForTenant($tenant, ChartOfAccountsTemplateService::TEMPLATE_RETAIL);

        $cashier = User::query()->create([
            'name' => 'أمين الصندوق',
            'email' => "cashier@{$tenant->slug}.test",
            'password' => 'Password123!',
        ]);
        $cashierRole = TenantRole::query()->where('code', 'cashier')->firstOrFail();
        $rbac->syncUserRoles($tenant, $cashier, [$cashierRole->id]);

        $branch = Branch::query()->orderByDesc('is_main')->firstOrFail();
        $cashTreasury = TreasuryAccount::query()->where('type', 'cash')->firstOrFail();
        $vat15 = TaxRate::query()->where('code', 'VAT15')->firstOrFail();
        $customer = Contact::query()->where('code', 'WALK-IN')->firstOrFail();
        $expenseAcc = Account::query()->where('type', 'expense')->where('is_group', false)->where('sub_type', 'general')->firstOrFail();
        $capitalAcc = Account::query()->where('sub_type', 'capital')->where('is_group', false)->firstOrFail();

        return [
            'owner' => $owner,
            'cashier' => $cashier,
            'branch' => $branch,
            'cashTreasury' => $cashTreasury,
            'vat15' => $vat15,
            'customer' => $customer,
            'expenseAcc' => $expenseAcc,
            'capitalAcc' => $capitalAcc,
        ];
    });

    $ownerHeaders = [
        'X-Tenant-Slug' => $slug,
        'Authorization' => 'Bearer '.$meta['owner']->createToken('owner-tok', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken,
    ];
    $cashierHeaders = [
        'X-Tenant-Slug' => $slug,
        'Authorization' => 'Bearer '.$meta['cashier']->createToken('cashier-tok', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken,
    ];

    return [$tenant, $meta, $ownerHeaders, $cashierHeaders];
}

it('filters Income Statement strictly by cost center across tagged invoices and expenses', function (): void {
    [$tenant, $meta, $ownerHeaders] = setupRetailAndCostCenterTenant('cc-pnl-filter');
    $today = now()->toDateString();

    // Create 2 Cost Centers: CC-A (Showrooms) and CC-B (Online Store)
    $ccA = $this->postJson('/api/v1/tenant/accounting/cost-centers', [
        'code' => 'CC-A',
        'name_ar' => 'المعارض',
        'name_en' => 'Showrooms',
        'branch_id' => $meta['branch']->id,
    ], $ownerHeaders)->assertCreated()->json('data.cost_center.id');

    $ccB = $this->postJson('/api/v1/tenant/accounting/cost-centers', [
        'code' => 'CC-B',
        'name_ar' => 'المتجر الإلكتروني',
        'name_en' => 'Online Store',
    ], $ownerHeaders)->assertCreated()->json('data.cost_center.id');

    // Invoice A -> CC-A: Revenue 1000.0000 (+ 150 VAT)
    $this->postJson('/api/v1/tenant/operations/invoices', [
        'contact_id' => $meta['customer']->id,
        'cost_center_id' => $ccA,
        'invoice_type' => 'b2c',
        'issue_date' => $today,
        'post_immediately' => true,
        'lines' => [
            ['description' => 'مبيعات المعارض', 'quantity' => '1', 'unit_price' => '1000', 'tax_rate' => '15'],
        ],
    ], $ownerHeaders)->assertCreated();

    // Expense A -> CC-A: Expense 300.0000 (0% tax) -> Net Income CC-A = 700.0000
    $this->postJson('/api/v1/tenant/operations/expenses', [
        'expense_type' => 'direct_expense',
        'cost_center_id' => $ccA,
        'payment_source' => 'treasury',
        'treasury_account_id' => $meta['cashTreasury']->id,
        'expense_date' => $today,
        'post_immediately' => true,
        'lines' => [
            ['account_id' => $meta['expenseAcc']->id, 'description' => 'إيجار المعرض', 'quantity' => '1', 'unit_price' => '300', 'tax_rate' => '0'],
        ],
    ], $ownerHeaders)->assertCreated();

    // Invoice B -> CC-B: Revenue 2500.0000
    $this->postJson('/api/v1/tenant/operations/invoices', [
        'contact_id' => $meta['customer']->id,
        'cost_center_id' => $ccB,
        'invoice_type' => 'b2c',
        'issue_date' => $today,
        'post_immediately' => true,
        'lines' => [
            ['description' => 'مبيعات المتجر الإلكتروني', 'quantity' => '1', 'unit_price' => '2500', 'tax_rate' => '15'],
        ],
    ], $ownerHeaders)->assertCreated();

    // Expense B -> CC-B: Expense 500.0000 -> Net Income CC-B = 2000.0000
    $this->postJson('/api/v1/tenant/operations/expenses', [
        'expense_type' => 'direct_expense',
        'cost_center_id' => $ccB,
        'payment_source' => 'treasury',
        'treasury_account_id' => $meta['cashTreasury']->id,
        'expense_date' => $today,
        'post_immediately' => true,
        'lines' => [
            ['account_id' => $meta['expenseAcc']->id, 'description' => 'إعلانات المتجر', 'quantity' => '1', 'unit_price' => '500', 'tax_rate' => '0'],
        ],
    ], $ownerHeaders)->assertCreated();

    // Filtered Income Statement for CC-A MUST isolate ONLY CC-A (Rev 1000, Exp 300, Net 700)
    $this->getJson("/api/v1/tenant/reports/income-statement?from_date={$today}&to_date={$today}&cost_center_id={$ccA}", $ownerHeaders)
        ->assertOk()
        ->assertJsonPath('data.cost_center_id', $ccA)
        ->assertJsonPath('data.total_revenue', '1000.0000')
        ->assertJsonPath('data.total_operating_expenses', '300.0000')
        ->assertJsonPath('data.net_income', '700.0000');

    // Filtered Income Statement for CC-B MUST isolate ONLY CC-B (Rev 2500, Exp 500, Net 2000)
    $this->getJson("/api/v1/tenant/reports/income-statement?from_date={$today}&to_date={$today}&cost_center_id={$ccB}", $ownerHeaders)
        ->assertOk()
        ->assertJsonPath('data.total_revenue', '2500.0000')
        ->assertJsonPath('data.total_operating_expenses', '500.0000')
        ->assertJsonPath('data.net_income', '2000.0000');

    // Unfiltered Income Statement returns combined company totals (Rev 3500, Exp 800, Net 2700)
    $this->getJson("/api/v1/tenant/reports/income-statement?from_date={$today}&to_date={$today}", $ownerHeaders)
        ->assertOk()
        ->assertJsonPath('data.total_revenue', '3500.0000')
        ->assertJsonPath('data.total_operating_expenses', '800.0000')
        ->assertJsonPath('data.net_income', '2700.0000');
});

it('enforces Manager PIN on POS Cash Out, guarantees zero-double-count GL balance at Z-Report close, and protects cash movements via immutability trigger', function (): void {
    [$tenant, $meta, $ownerHeaders, $cashierHeaders] = setupRetailAndCostCenterTenant('pos-cash-zdc');
    $context = app(TenantContext::class);

    // 1. Seed opening balance 500.0000 in Register Cash GL account so GL starts at exact 500.0000
    $context->runForTenant($tenant, static function () use ($meta): void {
        app(JournalEngineService::class)->createAndPost([
            'branch_id' => $meta['branch']->id,
            'entry_date' => now()->toDateString(),
            'source_type' => 'manual',
            'description' => 'رصيد افتتاحي لصندوق الكاشير',
            'currency' => 'SAR',
            'lines' => [
                ['account_id' => $meta['cashTreasury']->account_id, 'debit' => '500.0000', 'credit' => '0.0000'],
                ['account_id' => $meta['capitalAcc']->id, 'debit' => '0.0000', 'credit' => '500.0000'],
            ],
        ], $meta['owner']);
    });

    // 2. Create POS register + set Manager PIN = 4567 on owner
    $registerId = $this->postJson('/api/v1/tenant/pos/registers', [
        'branch_id' => $meta['branch']->id,
        'code' => 'POS-ZDC',
        'name_ar' => 'كاشير التحقق المحاسبي',
        'name_en' => 'Accounting Check Register',
        'mode' => 'retail',
        'cash_treasury_account_id' => $meta['cashTreasury']->id,
    ], $ownerHeaders)->assertCreated()->json('data.register.id');

    $this->postJson('/api/v1/tenant/pos/pin/set', ['pin' => '4567'], $ownerHeaders)->assertOk();

    // 3. Open shift with opening_cash = 500
    $sessionId = $this->postJson('/api/v1/tenant/pos/sessions/open', [
        'register_id' => $registerId,
        'opening_cash' => '500',
    ], $cashierHeaders)->assertCreated()->json('data.session.id');

    // 4. Cashier records Cash In = 200 (no PIN required) -> 201
    $cashInRes = $this->postJson("/api/v1/tenant/pos/sessions/{$sessionId}/cash-movements", [
        'movement_type' => 'cash_in',
        'amount' => '200',
        'reason' => 'تعزيز فكة نقدية للدرج',
        'counter_account_id' => $meta['capitalAcc']->id,
    ], $cashierHeaders)->assertCreated();
    $cashInId = $cashInRes->json('data.movement.id');

    // 5. Cashier attempts Cash Out = 50 WITHOUT Manager PIN -> 403 Forbidden!
    $this->postJson("/api/v1/tenant/pos/sessions/{$sessionId}/cash-movements", [
        'movement_type' => 'cash_out',
        'amount' => '50',
        'reason' => 'مصروفات ضيافة عاجلة',
        'counter_account_id' => $meta['expenseAcc']->id,
    ], $cashierHeaders)->assertForbidden();

    // Retry WITH Manager PIN = 4567 -> 201 Created!
    $this->postJson("/api/v1/tenant/pos/sessions/{$sessionId}/cash-movements", [
        'movement_type' => 'cash_out',
        'amount' => '50',
        'reason' => 'مصروفات ضيافة عاجلة',
        'counter_account_id' => $meta['expenseAcc']->id,
        'manager_pin' => '4567',
    ], $cashierHeaders)->assertCreated();

    // 6. Cash sale totaling exact 1000.0000 (tax-inclusive)
    $this->postJson('/api/v1/tenant/pos/orders', [
        'session_id' => $sessionId,
        'service_type' => 'counter',
        'lines' => [
            [
                'item_name' => 'منتج نقدي',
                'quantity' => '1',
                'unit_price' => '1000',
                'tax_rate_id' => $meta['vat15']->id,
                'tax_inclusive' => true,
            ],
        ],
        'payments' => [['method' => 'cash', 'amount' => '1000']],
    ], $cashierHeaders)->assertCreated();

    // 7. X-Report MUST report expected_cash = 500 + 200 - 50 + 1000 = 1650.0000
    $this->getJson("/api/v1/tenant/pos/sessions/{$sessionId}/x-report", $cashierHeaders)
        ->assertOk()
        ->assertJsonPath('data.x_report.cash_in_total', '200.0000')
        ->assertJsonPath('data.x_report.cash_out_total', '50.0000')
        ->assertJsonPath('data.x_report.expected_cash', '1650.0000');

    // 8. Close shift with counted_cash = 1640.0000 (shortage = -10.0000)
    $closed = $this->postJson("/api/v1/tenant/pos/sessions/{$sessionId}/close", [
        'counted_cash' => '1640',
        'pending_offline_count' => 0,
    ], $cashierHeaders)->assertOk()->json('data.session');

    expect($closed['expected_cash'])->toBe('1650.0000')
        ->and($closed['cash_difference'])->toBe('-10.0000');

    // 9. Trial Balance MUST be 100% balanced AND final GL balance of Register Cash MUST equal EXACT 1640.0000 (ZERO double counting!)
    $this->getJson('/api/v1/tenant/accounting/trial-balance', $ownerHeaders)
        ->assertOk()
        ->assertJsonPath('data.is_balanced', true);

    $finalCashGlBalance = $context->runForTenant($tenant, static function () use ($meta): string {
        $row = DB::connection('pgsql')
            ->table('journal_entry_lines as jel')
            ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
            ->whereIn('je.status', ['posted', 'reversed'])
            ->where('jel.account_id', $meta['cashTreasury']->account_id)
            ->selectRaw('COALESCE(SUM(jel.base_debit - jel.base_credit), 0) as bal')
            ->first();

        return bcadd((string) $row->bal, '0.0000', 4);
    });

    expect($finalCashGlBalance)->toBe('1640.0000');

    // 10. PostgreSQL Immutability Trigger blocks direct SQL UPDATE/DELETE on pos_cash_movements
    $context->setTenant($tenant);
    expect(fn () => DB::connection('pgsql')->update('UPDATE pos_cash_movements SET amount = 999 WHERE id = ?', [$cashInId]))
        ->toThrow(QueryException::class);
    expect(fn () => DB::connection('pgsql')->delete('DELETE FROM pos_cash_movements WHERE id = ?', [$cashInId]))
        ->toThrow(QueryException::class);
    $context->clear();
});

it('enriches POS bootstrap snapshot with branch stock & FEFO batches and gracefully records offline_stock_warning without rejecting paid offline orders', function (): void {
    [$tenant, $meta, $ownerHeaders] = setupRetailAndCostCenterTenant('pos-offline-fefo');
    $context = app(TenantContext::class);

    $registerId = $this->postJson('/api/v1/tenant/pos/registers', [
        'branch_id' => $meta['branch']->id,
        'code' => 'POS-FEFO',
        'name_ar' => 'كاشير الصلاحية',
        'name_en' => 'FEFO Register',
        'mode' => 'retail',
        'cash_treasury_account_id' => $meta['cashTreasury']->id,
    ], $ownerHeaders)->assertCreated()->json('data.register.id');

    // Seed expiry-tracked product with 2 units in batch LOT-20D (+20 days)
    $expiry20d = now()->addDays(20)->toDateString();
    $itemId = $context->runForTenant($tenant, static function () use ($meta, $expiry20d): string {
        $item = Item::query()->create([
            'type' => Item::TYPE_PRODUCT,
            'sku' => 'FEFO-POS-01',
            'name_ar' => 'حليب طازج',
            'name_en' => 'Fresh Milk',
            'sale_price' => '20.0000',
            'cost_price' => '10.0000',
            'tax_rate_id' => $meta['vat15']->id,
            'track_inventory' => true,
            'track_batch_expiry' => true,
            'show_in_pos' => true,
        ]);

        app(InventoryService::class)->receiveStock(
            item: $item,
            quantity: '2',
            unitCost: '10',
            branchId: $meta['branch']->id,
            batchData: ['batch_number' => 'LOT-20D', 'expiry_date' => $expiry20d],
            actor: $meta['owner'],
        );

        return $item->id;
    });

    // Verify bootstrap snapshot includes branch stock, FEFO batch, nearest_expiry_date & counter_accounts
    $snap = $this->getJson("/api/v1/tenant/pos/bootstrap-snapshot?register_id={$registerId}", $ownerHeaders)
        ->assertOk()
        ->json('data');

    $snapItem = collect($snap['items'])->firstWhere('id', $itemId);
    expect($snapItem)->not->toBeNull()
        ->and($snapItem['branch_stock_qty'])->toBe('2.0000')
        ->and($snapItem['track_batch_expiry'])->toBeTrue()
        ->and($snapItem['nearest_expiry_date'])->toBe($expiry20d)
        ->and($snapItem['active_batches'])->toHaveCount(1)
        ->and(count($snap['counter_accounts']))->toBeGreaterThan(0);

    // Open shift and sync an offline order selling 5 units (exceeding available 2 units!)
    $sessionId = $this->postJson('/api/v1/tenant/pos/sessions/open', [
        'register_id' => $registerId,
        'opening_cash' => '100',
    ], $ownerHeaders)->assertCreated()->json('data.session.id');

    $clientUuid = Str::uuid()->toString();
    $syncRes = $this->postJson('/api/v1/tenant/pos/sync/orders', [
        'orders' => [
            [
                'session_id' => $sessionId,
                'client_uuid' => $clientUuid,
                'idempotency_key' => "offline-fefo-{$clientUuid}",
                'offline_created_at' => now()->subMinute()->toIso8601String(),
                'service_type' => 'counter',
                'lines' => [
                    [
                        'item_id' => $itemId,
                        'quantity' => '5',
                        'unit_price' => '20',
                        'tax_rate_id' => $meta['vat15']->id,
                    ],
                ],
                'payments' => [['method' => 'cash', 'amount' => '115']],
            ],
        ],
    ], $ownerHeaders)->assertOk();

    // Paid offline order MUST succeed (never rejected!), deplete LOT-20D first, drop branch stock to -3.0000, and flag offline_stock_warning!
    expect($syncRes->json('data.summary.synced'))->toBe(1)
        ->and($syncRes->json('data.summary.failed'))->toBe(0);

    $syncedOrderId = $syncRes->json('data.results.0.order.id');

    $context->runForTenant($tenant, static function () use ($itemId, $meta, $syncedOrderId): void {
        $batch = ItemBatch::query()->where('item_id', $itemId)->where('batch_number', 'LOT-20D')->firstOrFail();
        $stock = BranchItemStock::query()->where('item_id', $itemId)->where('branch_id', $meta['branch']->id)->firstOrFail();
        $order = PosOrder::query()->findOrFail($syncedOrderId);

        expect((string) $batch->quantity_remaining)->toBe('0.0000')
            ->and((string) $stock->quantity)->toBe('-3.0000')
            ->and($order->offline_stock_warning)->not->toBeNull()
            ->and($order->offline_stock_warning)->toContain('حليب طازج');
    });
});
