<?php

use App\Core\Tenancy\TenantContext;
use App\Models\Account;
use App\Models\Branch;
use App\Models\Contact;
use App\Models\Item;
use App\Models\Plan;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\TenantRole;
use App\Models\TreasuryAccount;
use App\Models\User;
use App\Services\Accounting\AccountingBootstrapService;
use App\Services\Accounting\ChartOfAccountsTemplateService;
use App\Services\Accounting\PartnerCurrentAccountService;
use App\Services\TenantHub\TenantRbacService;

function setupPhase8Tenant(string $slug, array $featureOverrides = []): array
{
    $context = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);
    $bootstrap = app(AccountingBootstrapService::class);

    $features = array_merge(Plan::DEFAULT_FEATURES, [
        'accounting_core' => true,
        'pos_retail' => true,
        'pos_fnb' => false,
        'inventory' => true,
        'custom_print_templates' => true,
        'excel_io' => true,
    ], $featureOverrides);

    $plan = Plan::query()->create([
        'code' => "plan-{$slug}",
        'name_ar' => 'باقة التقارير المتكاملة',
        'name_en' => 'Reports Enterprise Plan',
        'price_monthly' => '799.0000',
        'price_yearly' => '7990.0000',
        'quotas' => [
            'max_users' => 25,
            'max_branches' => 5,
            'max_registers' => 5,
            'max_storage_mb' => 2048,
        ],
        'features' => $features,
    ]);

    $tenant = Tenant::query()->create([
        'plan_id' => $plan->id,
        'name' => 'شركة النخبة للتقارير المالية',
        'slug' => $slug,
        'status' => Tenant::STATUS_ACTIVE,
        'currency' => 'SAR',
        'settings' => [
            'name_ar' => 'شركة النخبة للتقارير المالية',
            'name_en' => 'Elite Financial Reports Co.',
            'vat_number' => '310123456700003',
            'cr_number' => '1010554433',
            'address' => 'الرياض - طريق الملك فهد',
        ],
        'branding' => [
            'primary_color' => '#0F766E',
        ],
        'features' => $features,
    ]);

    $owner = $context->runForTenant($tenant, static function () use ($rbac, $bootstrap, $tenant): User {
        $user = User::query()->create([
            'name' => 'المدير المالي',
            'email' => "cfo@{$tenant->slug}.test",
            'password' => 'Password123!',
        ]);
        $rbac->provisionDefaultsForCurrentTenant($tenant, $user);
        $bootstrap->initializeForTenant($tenant, ChartOfAccountsTemplateService::TEMPLATE_RETAIL);

        return $user;
    });

    $headers = [
        'X-Tenant-Slug' => $slug,
        'Authorization' => 'Bearer '.$owner->createToken('p8-test', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken,
    ];

    return [$tenant, $owner, $headers];
}

it('computes balanced Balance Sheet, Income Statement, reconciled Cash Flow, exact ZATCA VAT Return, and Branches/POS performance', function (): void {
    [$tenant, $owner, $headers] = setupPhase8Tenant('p8-reports-co');
    $context = app(TenantContext::class);
    $today = now()->toDateString();

    $meta = $context->runForTenant($tenant, static function () use ($owner): array {
        $branch = Branch::query()->orderByDesc('is_main')->firstOrFail();
        $cashTreasury = TreasuryAccount::query()->where('type', 'cash')->firstOrFail();
        $vat15 = TaxRate::query()->where('code', 'VAT15')->firstOrFail();
        $expenseAcc = Account::query()->where('type', 'expense')->where('is_group', false)->where('sub_type', 'general')->firstOrFail();

        // Financing inflow: Partner contribution 10,000 SAR
        $partnerSvc = app(PartnerCurrentAccountService::class);
        $partner = $partnerSvc->createPartner([
            'name_ar' => 'شريك مؤسس',
            'name_en' => 'Founding Partner',
            'ownership_percentage' => '100.0000',
        ], $owner);

        $partnerSvc->recordMovement(
            partner: $partner,
            direction: PartnerCurrentAccountService::DIRECTION_CONTRIBUTION,
            treasury: $cashTreasury,
            amount: '10000.0000',
            date: now()->toDateString(),
            description: 'إيداع رأس مال تشغيلي',
            actor: $owner,
        );

        $customer = Contact::query()->create([
            'type' => 'customer',
            'code' => 'CUST-RPT-1',
            'name_ar' => 'شركة العميل الذهبي',
            'name_en' => 'Golden Client Co.',
            'vat_number' => '310999888700003',
        ]);

        $supplier = Contact::query()->create([
            'type' => 'supplier',
            'code' => 'SUPP-RPT-1',
            'name_ar' => 'مورد الخدمات السحابية',
            'name_en' => 'Cloud Services Supplier',
            'vat_number' => '310777666500003',
        ]);

        $item = Item::query()->create([
            'type' => Item::TYPE_SERVICE,
            'sku' => 'SRV-RPT-01',
            'name_ar' => 'استشارة مالية',
            'name_en' => 'Financial Advisory',
            'sale_price' => '100.0000',
            'tax_rate_id' => $vat15->id,
            'show_in_pos' => true,
        ]);

        return [
            'branch' => $branch,
            'cash' => $cashTreasury,
            'vat15' => $vat15,
            'expense_acc' => $expenseAcc,
            'customer' => $customer,
            'supplier' => $supplier,
            'item' => $item,
        ];
    });

    // 1. Create & Post B2B Sales Invoice: 1000.00 + 150.00 VAT = 1150.00
    $invRes = $this->postJson('/api/v1/tenant/operations/invoices', [
        'branch_id' => $meta['branch']->id,
        'contact_id' => $meta['customer']->id,
        'invoice_type' => 'b2b',
        'issue_date' => $today,
        'lines' => [[
            'item_id' => $meta['item']->id,
            'description' => 'خدمات استشارية سنوية',
            'quantity' => '10',
            'unit_price' => '100.0000',
            'tax_rate_id' => $meta['vat15']->id,
        ]],
    ], $headers)->assertCreated();
    $invoiceId = $invRes->json('data.invoice.id');

    $this->postJson("/api/v1/tenant/operations/invoices/{$invoiceId}/post", [], $headers)->assertOk();

    // 2. Issue & Post Credit Note against invoice: 200.00 + 30.00 VAT = 230.00
    $cnRes = $this->postJson("/api/v1/tenant/operations/invoices/{$invoiceId}/credit-note", [
        'issue_date' => $today,
        'reason' => 'خصم تسوية متفق عليه',
        'post_immediately' => true,
        'lines' => [[
            'item_id' => $meta['item']->id,
            'description' => 'مرتجع جزئي',
            'quantity' => '2',
            'unit_price' => '100.0000',
            'tax_rate_id' => $meta['vat15']->id,
        ]],
    ], $headers)->assertCreated();
    expect($cnRes->json('data.credit_note.status'))->toBe('credited');

    // 3. Create & Post Direct Expense paid from cash treasury: 400.00 + 60.00 VAT = 460.00
    $expRes = $this->postJson('/api/v1/tenant/operations/expenses', [
        'branch_id' => $meta['branch']->id,
        'contact_id' => $meta['supplier']->id,
        'expense_type' => 'direct_expense',
        'payment_source' => 'treasury',
        'treasury_account_id' => $meta['cash']->id,
        'expense_date' => $today,
        'lines' => [[
            'account_id' => $meta['expense_acc']->id,
            'description' => 'اشتراك استضافة سحابية',
            'quantity' => '1',
            'unit_price' => '400.0000',
            'tax_rate_id' => $meta['vat15']->id,
        ]],
    ], $headers)->assertCreated();
    $expId = $expRes->json('data.expense.id');
    $this->postJson("/api/v1/tenant/operations/expenses/{$expId}/post", [], $headers)->assertOk();

    // 4. Open POS Register & Shift, complete 1 cash sale (300 + 45 VAT = 345), close shift (Z-Report)
    $regRes = $this->postJson('/api/v1/tenant/pos/registers', [
        'branch_id' => $meta['branch']->id,
        'code' => 'REG-RPT-1',
        'name_ar' => 'كاشير التقارير',
        'name_en' => 'Reports Register',
        'mode' => 'retail',
        'cash_treasury_account_id' => $meta['cash']->id,
    ], $headers)->assertCreated();
    $registerId = $regRes->json('data.register.id');

    $sessRes = $this->postJson('/api/v1/tenant/pos/sessions/open', [
        'register_id' => $registerId,
        'opening_cash' => '500.0000',
    ], $headers)->assertCreated();
    $sessionId = $sessRes->json('data.session.id');

    $this->postJson('/api/v1/tenant/pos/orders', [
        'session_id' => $sessionId,
        'service_type' => 'counter',
        'lines' => [[
            'item_id' => $meta['item']->id,
            'quantity' => '3',
            'unit_price' => '100.0000',
        ]],
        'payments' => [[
            'method' => 'cash',
            'amount' => '345.0000',
            'tendered_amount' => '345.0000',
        ]],
    ], $headers)->assertCreated();

    $this->postJson("/api/v1/tenant/pos/sessions/{$sessionId}/close", [
        'counted_cash' => '845.0000',
    ], $headers)->assertOk();

    // --- Verify All 5 Financial Reports ---

    // A. Income Statement: Revenue = 1000 - 200 + 300 = 1100.0000, Operating Expenses = 400.0000, Net Income = 700.0000
    $isRes = $this->getJson("/api/v1/tenant/reports/income-statement?from_date={$today}&to_date={$today}", $headers)->assertOk();
    expect($isRes->json('data.total_revenue'))->toBe('1100.0000')
        ->and($isRes->json('data.total_operating_expenses'))->toBe('400.0000')
        ->and($isRes->json('data.net_income'))->toBe('700.0000');

    // B. Balance Sheet: strictly balanced (Assets === Liabilities + Equity + Net Income)
    $bsRes = $this->getJson("/api/v1/tenant/reports/balance-sheet?as_of_date={$today}", $headers)->assertOk();
    expect($bsRes->json('data.is_balanced'))->toBeTrue()
        ->and($bsRes->json('data.current_period_net_income'))->toBe('700.0000')
        ->and($bsRes->json('data.total_assets'))->toBe($bsRes->json('data.total_liabilities_and_equity'));

    // C. Cash Flow Statement: reconciled & financing inflow = 10,000.0000, operating = +345 - 460 = -115.0000, closing = 9,885.0000
    $cfRes = $this->getJson("/api/v1/tenant/reports/cash-flow?from_date={$today}&to_date={$today}", $headers)->assertOk();
    expect($cfRes->json('data.is_reconciled'))->toBeTrue()
        ->and($cfRes->json('data.financing.net'))->toBe('10000.0000')
        ->and($cfRes->json('data.operating.net'))->toBe('-115.0000')
        ->and($cfRes->json('data.closing_cash_balance'))->toBe('9885.0000');

    // D. ZATCA VAT Return: Output VAT = 150 (inv) + 45 (POS) - 30 (CN) = 165.0000; Input VAT = 60.0000; Net VAT Due = 105.0000 (payable)
    $vatRes = $this->getJson("/api/v1/tenant/reports/vat-return?from_date={$today}&to_date={$today}", $headers)->assertOk();
    expect($vatRes->json('data.sales.total_output_vat'))->toBe('165.0000')
        ->and($vatRes->json('data.purchases.total_input_vat'))->toBe('60.0000')
        ->and($vatRes->json('data.summary.net_vat_due'))->toBe('105.0000')
        ->and($vatRes->json('data.summary.status'))->toBe('payable');

    // E. Branches & POS Performance Report
    $bpRes = $this->getJson("/api/v1/tenant/reports/branches-pos?from_date={$today}&to_date={$today}", $headers)->assertOk();
    expect($bpRes->json('data.branches.0.total_revenue'))->toBe('1100.0000')
        ->and($bpRes->json('data.pos_totals.net_sales'))->toBe('345.0000')
        ->and($bpRes->json('data.pos_totals.orders_count'))->toBe(1);
});

it('blocks users without reports.view permission from accessing financial reports', function (): void {
    [$tenant] = setupPhase8Tenant('p8-reports-rbac');
    $context = app(TenantContext::class);

    $cashier = $context->runForTenant($tenant, static function () use ($tenant): User {
        $u = User::query()->create([
            'name' => 'كاشير فقط',
            'email' => 'cashier-only@p8-reports-rbac.test',
            'password' => 'Password123!',
        ]);
        $role = TenantRole::query()->where('code', 'cashier')->firstOrFail();
        app(TenantRbacService::class)->syncUserRoles($tenant, $u, [$role->id]);

        return $u;
    });

    $cashierHeaders = [
        'X-Tenant-Slug' => 'p8-reports-rbac',
        'Authorization' => 'Bearer '.$cashier->createToken('cashier', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken,
    ];

    $this->getJson('/api/v1/tenant/reports/vat-return', $cashierHeaders)->assertForbidden();
});
