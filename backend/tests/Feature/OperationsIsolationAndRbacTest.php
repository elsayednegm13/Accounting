<?php

use App\Core\Tenancy\TenantContext;
use App\Models\Account;
use App\Models\Contact;
use App\Models\Expense;
use App\Models\Invoice;
use App\Models\Item;
use App\Models\ItemCategory;
use App\Models\ItemModifier;
use App\Models\ItemModifierGroup;
use App\Models\Plan;
use App\Models\Tenant;
use App\Models\TenantRole;
use App\Models\TreasuryAccount;
use App\Models\User;
use App\Services\Accounting\AccountingBootstrapService;
use App\Services\Accounting\ChartOfAccountsTemplateService;
use App\Services\Operations\ExpenseService;
use App\Services\Operations\InventoryService;
use App\Services\Operations\InvoiceService;
use App\Services\Operations\PaymentService;
use App\Services\Operations\QuoteService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

it('enforces Fail-Closed PostgreSQL RLS across all 14 Phase 6 operations tables and blocks cross-tenant API access', function (): void {
    $context = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);
    $bootstrap = app(AccountingBootstrapService::class);
    $today = now()->toDateString();

    $tenantA = Tenant::query()->create([
        'name' => 'Ops Alpha',
        'slug' => 'ops-rls-alpha',
        'status' => Tenant::STATUS_ACTIVE,
        'features' => array_merge(Plan::DEFAULT_FEATURES, ['accounting_core' => true, 'inventory' => true]),
    ]);
    $tenantB = Tenant::query()->create([
        'name' => 'Ops Beta',
        'slug' => 'ops-rls-beta',
        'status' => Tenant::STATUS_ACTIVE,
        'features' => array_merge(Plan::DEFAULT_FEATURES, ['accounting_core' => true, 'inventory' => true]),
    ]);

    $dataA = $context->runForTenant($tenantA, static function () use ($rbac, $bootstrap, $tenantA, $today): array {
        $owner = User::query()->create(['name' => 'Alpha Owner', 'email' => 'owner@ops-alpha.test', 'password' => 'Password123!']);
        $rbac->provisionDefaultsForCurrentTenant($tenantA, $owner);
        $bootstrap->initializeForTenant($tenantA, ChartOfAccountsTemplateService::TEMPLATE_RETAIL);

        $cat = ItemCategory::query()->create(['code' => 'C1', 'name_ar' => 'فئة ألفا', 'name_en' => 'Alpha Cat']);
        $modGroup = ItemModifierGroup::query()->create(['name_ar' => 'إضافات ألفا', 'name_en' => 'Alpha Mods']);
        ItemModifier::query()->create(['modifier_group_id' => $modGroup->id, 'name_ar' => 'خيار', 'name_en' => 'Opt', 'price_delta' => '5.0000']);

        $item = Item::query()->create([
            'category_id' => $cat->id,
            'type' => Item::TYPE_PRODUCT,
            'sku' => 'ALPHA-1',
            'name_ar' => 'صنف سري',
            'name_en' => 'Secret Item',
            'sale_price' => '200.0000',
            'cost_price' => '100.0000',
            'track_inventory' => true,
        ]);

        DB::connection('pgsql')->table('item_modifier_group_item')->insert([
            'id' => Str::uuid()->toString(),
            'tenant_id' => $tenantA->id,
            'item_id' => $item->id,
            'modifier_group_id' => $modGroup->id,
            'sort_order' => 0,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        app(InventoryService::class)->recordMovement(
            item: $item,
            movementType: 'manual_in',
            quantityDelta: '20',
            unitCost: '100',
            actor: $owner,
        );

        $contact = Contact::query()->create([
            'type' => 'both',
            'code' => 'ALPHA-CUST',
            'name_ar' => 'عميل ألفا',
            'name_en' => 'Alpha Client',
        ]);

        $quote = app(QuoteService::class)->create([
            'contact_id' => $contact->id,
            'issue_date' => $today,
            'lines' => [['item_id' => $item->id, 'description' => 'Item', 'quantity' => '1', 'unit_price' => '200', 'tax_rate' => '15']],
        ], $owner);

        $invoice = app(InvoiceService::class)->createDraft([
            'contact_id' => $contact->id,
            'invoice_type' => Invoice::TYPE_B2B,
            'issue_date' => $today,
            'lines' => [['item_id' => $item->id, 'description' => 'Item', 'quantity' => '1', 'unit_price' => '200', 'tax_rate' => '15']],
        ], $owner);
        $invoice = app(InvoiceService::class)->post($invoice, $owner);

        $expAcc = Account::query()->where('type', 'expense')->where('is_group', false)->firstOrFail();
        $treasury = TreasuryAccount::query()->firstOrFail();
        $expense = app(ExpenseService::class)->createDraft([
            'contact_id' => $contact->id,
            'expense_type' => Expense::TYPE_SUPPLIER_BILL,
            'expense_date' => $today,
            'payment_source' => Expense::SOURCE_PAYABLE,
            'lines' => [['account_id' => $expAcc->id, 'description' => 'Bill', 'quantity' => '1', 'unit_price' => '100', 'tax_rate' => '0']],
        ], $owner);
        $expense = app(ExpenseService::class)->post($expense, $owner);

        $payment = app(PaymentService::class)->recordPayment([
            'direction' => 'inbound',
            'invoice_id' => $invoice->id,
            'treasury_account_id' => $treasury->id,
            'payment_method' => 'cash',
            'payment_date' => $today,
            'amount' => '100',
        ], $owner);

        return compact('item', 'contact', 'quote', 'invoice', 'expense', 'payment');
    });

    $ownerB = $context->runForTenant($tenantB, static function () use ($rbac, $bootstrap, $tenantB): User {
        $owner = User::query()->create(['name' => 'Beta Owner', 'email' => 'owner@ops-beta.test', 'password' => 'Password123!']);
        $rbac->provisionDefaultsForCurrentTenant($tenantB, $owner);
        $bootstrap->initializeForTenant($tenantB, ChartOfAccountsTemplateService::TEMPLATE_RETAIL);

        return $owner;
    });

    $all14Tables = [
        'item_categories',
        'items',
        'item_modifier_groups',
        'item_modifiers',
        'item_modifier_group_item',
        'inventory_movements',
        'contacts',
        'quotes',
        'quote_lines',
        'invoices',
        'invoice_lines',
        'expenses',
        'expense_lines',
        'payments',
    ];

    // 1. Under Tenant B context: zero rows belonging to Tenant A across all 14 tables
    $context->setTenant($tenantB);
    foreach ($all14Tables as $table) {
        $leaked = DB::connection('pgsql')->select("SELECT id FROM {$table} WHERE tenant_id = ?", [$tenantA->id]);
        expect($leaked)->toHaveCount(0);
    }

    // 2. Fail-Closed: cleared context MUST return 0 rows on ALL 14 tables
    $context->clear();
    foreach ($all14Tables as $table) {
        expect(DB::connection('pgsql')->select("SELECT id FROM {$table}"))->toHaveCount(0);
    }

    // 3. Cross-tenant API calls from Tenant B targeting Tenant A IDs MUST return 404
    $headersB = [
        'X-Tenant-Slug' => 'ops-rls-beta',
        'Authorization' => 'Bearer '.$ownerB->createToken('b', ['guard:tenant', 'tenant:'.$tenantB->id])->plainTextToken,
    ];

    $this->getJson("/api/v1/tenant/operations/items/{$dataA['item']->id}", $headersB)->assertNotFound();
    $this->getJson("/api/v1/tenant/operations/contacts/{$dataA['contact']->id}/statement", $headersB)->assertNotFound();
    $this->getJson("/api/v1/tenant/operations/quotes/{$dataA['quote']->id}", $headersB)->assertNotFound();
    $this->getJson("/api/v1/tenant/operations/invoices/{$dataA['invoice']->id}", $headersB)->assertNotFound();
    $this->getJson("/api/v1/tenant/operations/expenses/{$dataA['expense']->id}", $headersB)->assertNotFound();
});

it('enforces cashier read-only catalog RBAC and blocks adjust-stock when inventory feature flag is disabled', function (): void {
    $context = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);
    $bootstrap = app(AccountingBootstrapService::class);

    // 1. Cashier can view items & contacts (200) but gets 403 on creating/posting invoices, expenses, quotes, payments
    $tenant = Tenant::query()->create([
        'name' => 'RBAC Ops Co',
        'slug' => 'rbac-ops-co',
        'status' => Tenant::STATUS_ACTIVE,
        'features' => array_merge(Plan::DEFAULT_FEATURES, ['accounting_core' => true, 'inventory' => true]),
    ]);

    $cashier = $context->runForTenant($tenant, static function () use ($rbac, $bootstrap, $tenant): User {
        $owner = User::query()->create(['name' => 'Owner', 'email' => 'o@rbac-ops.test', 'password' => 'Password123!']);
        $rbac->provisionDefaultsForCurrentTenant($tenant, $owner);
        $bootstrap->initializeForTenant($tenant);

        $c = User::query()->create(['name' => 'Cashier', 'email' => 'c@rbac-ops.test', 'password' => 'Password123!']);
        $cashierRole = TenantRole::query()->where('code', 'cashier')->firstOrFail();
        $rbac->syncUserRoles($tenant, $c, [$cashierRole->id]);

        return $c;
    });

    $cashierHeaders = [
        'X-Tenant-Slug' => 'rbac-ops-co',
        'Authorization' => 'Bearer '.$cashier->createToken('c', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken,
    ];

    $this->getJson('/api/v1/tenant/operations/items', $cashierHeaders)->assertOk();
    $this->getJson('/api/v1/tenant/operations/contacts', $cashierHeaders)->assertOk();
    $this->postJson('/api/v1/tenant/operations/items', ['type' => 'service', 'sku' => 'X', 'name_ar' => 'X', 'sale_price' => 10], $cashierHeaders)->assertForbidden();
    $this->getJson('/api/v1/tenant/operations/invoices', $cashierHeaders)->assertForbidden();
    $this->postJson('/api/v1/tenant/operations/invoices', [], $cashierHeaders)->assertForbidden();
    $this->getJson('/api/v1/tenant/operations/expenses', $cashierHeaders)->assertForbidden();
    $this->postJson('/api/v1/tenant/operations/payments', [], $cashierHeaders)->assertForbidden();

    // 2. Tenant with `inventory = false` gets 403 on adjust-stock even as Company Owner
    $noInvTenant = Tenant::query()->create([
        'name' => 'No Inventory Co',
        'slug' => 'no-inv-co',
        'status' => Tenant::STATUS_ACTIVE,
        'features' => array_merge(Plan::DEFAULT_FEATURES, ['accounting_core' => true, 'inventory' => false]),
    ]);

    [$noInvOwner, $noInvItem] = $context->runForTenant($noInvTenant, static function () use ($rbac, $bootstrap, $noInvTenant): array {
        $owner = User::query()->create(['name' => 'Owner', 'email' => 'o@no-inv.test', 'password' => 'Password123!']);
        $rbac->provisionDefaultsForCurrentTenant($noInvTenant, $owner);
        $bootstrap->initializeForTenant($noInvTenant);

        $item = Item::query()->create([
            'type' => Item::TYPE_PRODUCT,
            'sku' => 'NOINV-1',
            'name_ar' => 'منتج',
            'name_en' => 'Product',
            'sale_price' => '50',
            'track_inventory' => true,
        ]);

        return [$owner, $item];
    });

    $noInvHeaders = [
        'X-Tenant-Slug' => 'no-inv-co',
        'Authorization' => 'Bearer '.$noInvOwner->createToken('o', ['guard:tenant', 'tenant:'.$noInvTenant->id])->plainTextToken,
    ];

    $this->postJson("/api/v1/tenant/operations/items/{$noInvItem->id}/adjust-stock", [
        'movement_type' => 'manual_in',
        'quantity' => '5',
    ], $noInvHeaders)->assertForbidden();
});
