<?php

use App\Core\Tenancy\TenantContext;
use App\Models\Account;
use App\Models\Branch;
use App\Models\Contact;
use App\Models\CostCenter;
use App\Models\Item;
use App\Models\Plan;
use App\Models\PosRegister;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\TenantRole;
use App\Models\TreasuryAccount;
use App\Models\User;
use App\Services\Accounting\AccountingBootstrapService;
use App\Services\Accounting\ChartOfAccountsTemplateService;
use App\Services\Pos\PosCashMovementService;
use App\Services\Pos\PosSessionService;
use App\Services\Purchasing\PurchaseBillService;
use App\Services\Purchasing\PurchaseOrderService;
use App\Services\Purchasing\PurchaseReturnService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Support\Facades\DB;

it('enforces Fail-Closed PostgreSQL RLS across all 8 Phase 12B tables and blocks cross-tenant API access', function (): void {
    $context = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);
    $bootstrap = app(AccountingBootstrapService::class);

    $tenantA = Tenant::query()->create([
        'name' => 'Purchasing Alpha',
        'slug' => 'purch-rls-alpha',
        'status' => Tenant::STATUS_ACTIVE,
        'features' => array_merge(Plan::DEFAULT_FEATURES, ['accounting_core' => true, 'inventory' => true, 'pos_retail' => true]),
    ]);
    $tenantB = Tenant::query()->create([
        'name' => 'Purchasing Beta',
        'slug' => 'purch-rls-beta',
        'status' => Tenant::STATUS_ACTIVE,
        'features' => array_merge(Plan::DEFAULT_FEATURES, ['accounting_core' => true, 'inventory' => true, 'pos_retail' => true]),
    ]);

    $idsA = $context->runForTenant($tenantA, static function () use ($rbac, $bootstrap, $tenantA): array {
        $owner = User::query()->create(['name' => 'Owner A', 'email' => 'owner@purch-alpha.test', 'password' => 'Password123!']);
        $rbac->provisionDefaultsForCurrentTenant($tenantA, $owner);
        $bootstrap->initializeForTenant($tenantA, ChartOfAccountsTemplateService::TEMPLATE_RETAIL);

        $branch = Branch::query()->orderByDesc('is_main')->firstOrFail();
        $treasury = TreasuryAccount::query()->where('type', 'cash')->firstOrFail();
        $vat15 = TaxRate::query()->where('code', 'VAT15')->firstOrFail();
        $capitalAcc = Account::query()->where('sub_type', 'capital')->where('is_group', false)->firstOrFail();

        $cc = CostCenter::query()->create([
            'code' => 'CC-ALPHA',
            'name_ar' => 'مركز ألفا',
            'name_en' => 'Alpha Center',
            'branch_id' => $branch->id,
        ]);

        $supplier = Contact::query()->create([
            'type' => 'supplier',
            'code' => 'SUP-A',
            'name_ar' => 'مورد ألفا',
            'name_en' => 'Alpha Supplier',
        ]);

        $item = Item::query()->create([
            'type' => Item::TYPE_PRODUCT,
            'sku' => 'ALPHA-SKU',
            'name_ar' => 'صنف ألفا',
            'name_en' => 'Alpha Item',
            'sale_price' => '120',
            'cost_price' => '60',
            'tax_rate_id' => $vat15->id,
            'track_inventory' => true,
        ]);

        $po = app(PurchaseOrderService::class)->create([
            'branch_id' => $branch->id,
            'contact_id' => $supplier->id,
            'cost_center_id' => $cc->id,
            'lines' => [['item_id' => $item->id, 'quantity' => '5', 'unit_cost' => '60', 'tax_rate_id' => $vat15->id]],
        ], $owner);

        $billDraft = app(PurchaseBillService::class)->createDraft([
            'branch_id' => $branch->id,
            'contact_id' => $supplier->id,
            'cost_center_id' => $cc->id,
            'payment_source' => 'payable',
            'lines' => [['item_id' => $item->id, 'quantity' => '5', 'unit_cost' => '60', 'tax_rate_id' => $vat15->id]],
        ], $owner);
        $bill = app(PurchaseBillService::class)->post($billDraft, $owner);

        $retDraft = app(PurchaseReturnService::class)->createDraft([
            'branch_id' => $branch->id,
            'contact_id' => $supplier->id,
            'purchase_bill_id' => $bill->id,
            'lines' => [['item_id' => $item->id, 'quantity' => '1', 'unit_cost' => '60', 'tax_rate_id' => $vat15->id]],
        ], $owner);
        $ret = app(PurchaseReturnService::class)->post($retDraft, $owner);

        $reg = PosRegister::query()->create([
            'branch_id' => $branch->id,
            'code' => 'REG-A',
            'name_ar' => 'كاشير ألفا',
            'name_en' => 'Alpha Reg',
            'mode' => 'retail',
            'cash_treasury_account_id' => $treasury->id,
        ]);
        $session = app(PosSessionService::class)->openSession($reg, '100', $owner);
        app(PosCashMovementService::class)->record($session, [
            'movement_type' => 'cash_in',
            'amount' => '50',
            'reason' => 'Seed cash in',
            'counter_account_id' => $capitalAcc->id,
        ], $owner);

        return ['cc' => $cc->id, 'po' => $po->id, 'bill' => $bill->id, 'ret' => $ret->id, 'session' => $session->id];
    });

    $ownerB = $context->runForTenant($tenantB, static function () use ($rbac, $bootstrap, $tenantB): User {
        $owner = User::query()->create(['name' => 'Owner B', 'email' => 'owner@purch-beta.test', 'password' => 'Password123!']);
        $rbac->provisionDefaultsForCurrentTenant($tenantB, $owner);
        $bootstrap->initializeForTenant($tenantB, ChartOfAccountsTemplateService::TEMPLATE_RETAIL);

        return $owner;
    });

    $phase12bTables = [
        'cost_centers',
        'purchase_orders',
        'purchase_order_lines',
        'purchase_bills',
        'purchase_bill_lines',
        'purchase_returns',
        'purchase_return_lines',
        'pos_cash_movements',
    ];

    // Under Tenant B context -> 0 rows visible across all 8 tables via raw SQL (PostgreSQL RLS)
    $context->runForTenant($tenantB, static function () use ($phase12bTables): void {
        foreach ($phase12bTables as $table) {
            $count = (int) DB::connection('pgsql')->selectOne("SELECT COUNT(*) AS c FROM {$table}")->c;
            expect($count)->toBe(0, "Tenant B leaked rows from {$table}");
        }
    });

    // Under cleared context -> Fail-Closed RLS returns 0 rows across all 8 tables
    $context->clear();
    foreach ($phase12bTables as $table) {
        $count = (int) DB::connection('pgsql')->selectOne("SELECT COUNT(*) AS c FROM {$table}")->c;
        expect($count)->toBe(0, "Cleared context leaked rows from {$table}");
    }

    // Cross-tenant API calls from Tenant B targeting Tenant A UUIDs return 404
    $headersB = [
        'X-Tenant-Slug' => 'purch-rls-beta',
        'Authorization' => 'Bearer '.$ownerB->createToken('beta-tok', ['guard:tenant', 'tenant:'.$tenantB->id])->plainTextToken,
    ];
    $this->getJson("/api/v1/tenant/purchasing/orders/{$idsA['po']}", $headersB)->assertNotFound();
    $this->getJson("/api/v1/tenant/purchasing/bills/{$idsA['bill']}", $headersB)->assertNotFound();
    $this->getJson("/api/v1/tenant/purchasing/returns/{$idsA['ret']}", $headersB)->assertNotFound();
    $this->getJson("/api/v1/tenant/pos/sessions/{$idsA['session']}/cash-movements", $headersB)->assertNotFound();
});

it('enforces inventory feature flag and granular RBAC permissions for purchasing.post and cost centers', function (): void {
    $context = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);
    $bootstrap = app(AccountingBootstrapService::class);

    // 1. Feature flag inventory=false -> 403 on purchasing endpoints
    $offTenant = Tenant::query()->create([
        'name' => 'No Inventory Purchasing',
        'slug' => 'purch-feat-off',
        'status' => Tenant::STATUS_ACTIVE,
        'features' => array_merge(Plan::DEFAULT_FEATURES, ['accounting_core' => true, 'inventory' => false]),
    ]);
    $offOwner = $context->runForTenant($offTenant, static function () use ($rbac, $bootstrap, $offTenant): User {
        $u = User::query()->create(['name' => 'Off Owner', 'email' => 'off@purch.test', 'password' => 'Password123!']);
        $rbac->provisionDefaultsForCurrentTenant($offTenant, $u);
        $bootstrap->initializeForTenant($offTenant, ChartOfAccountsTemplateService::TEMPLATE_SERVICES);

        return $u;
    });
    $offHeaders = [
        'X-Tenant-Slug' => 'purch-feat-off',
        'Authorization' => 'Bearer '.$offOwner->createToken('off', ['guard:tenant', 'tenant:'.$offTenant->id])->plainTextToken,
    ];
    $this->getJson('/api/v1/tenant/purchasing/orders', $offHeaders)->assertForbidden();
    $this->getJson('/api/v1/tenant/purchasing/bills', $offHeaders)->assertForbidden();
    $this->getJson('/api/v1/tenant/purchasing/returns', $offHeaders)->assertForbidden();

    // 2. Granular RBAC: branch_manager can create draft Purchase Bill, but gets 403 when attempting to POST it!
    $tenant = Tenant::query()->create([
        'name' => 'RBAC Purchasing Co',
        'slug' => 'purch-rbac-test',
        'status' => Tenant::STATUS_ACTIVE,
        'features' => array_merge(Plan::DEFAULT_FEATURES, ['accounting_core' => true, 'inventory' => true]),
    ]);

    [$manager, $cashier, $supplierId, $itemId] = $context->runForTenant($tenant, static function () use ($rbac, $bootstrap, $tenant): array {
        $owner = User::query()->create(['name' => 'Owner', 'email' => 'owner@purch-rbac.test', 'password' => 'Password123!']);
        $rbac->provisionDefaultsForCurrentTenant($tenant, $owner);
        $bootstrap->initializeForTenant($tenant, ChartOfAccountsTemplateService::TEMPLATE_RETAIL);

        $mgr = User::query()->create(['name' => 'Branch Manager', 'email' => 'mgr@purch-rbac.test', 'password' => 'Password123!']);
        $mgrRole = TenantRole::query()->where('code', 'branch_manager')->firstOrFail();
        $rbac->syncUserRoles($tenant, $mgr, [$mgrRole->id]);

        $cshr = User::query()->create(['name' => 'Cashier', 'email' => 'cshr@purch-rbac.test', 'password' => 'Password123!']);
        $cshrRole = TenantRole::query()->where('code', 'cashier')->firstOrFail();
        $rbac->syncUserRoles($tenant, $cshr, [$cshrRole->id]);

        $supplier = Contact::query()->create([
            'type' => 'supplier',
            'code' => 'SUP-RBAC',
            'name_ar' => 'مورد الصلاحيات',
            'name_en' => 'RBAC Supplier',
        ]);
        $item = Item::query()->create([
            'type' => Item::TYPE_PRODUCT,
            'sku' => 'RBAC-PR',
            'name_ar' => 'منتج الصلاحيات',
            'name_en' => 'RBAC Product',
            'sale_price' => '100',
            'cost_price' => '50',
            'track_inventory' => true,
        ]);

        return [$mgr, $cshr, $supplier->id, $item->id];
    });

    $mgrHeaders = [
        'X-Tenant-Slug' => 'purch-rbac-test',
        'Authorization' => 'Bearer '.$manager->createToken('mgr', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken,
    ];
    $cshrHeaders = [
        'X-Tenant-Slug' => 'purch-rbac-test',
        'Authorization' => 'Bearer '.$cashier->createToken('cshr', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken,
    ];

    // Branch manager CAN create draft Purchase Bill
    $draftId = $this->postJson('/api/v1/tenant/purchasing/bills', [
        'contact_id' => $supplierId,
        'payment_source' => 'payable',
        'post_immediately' => false,
        'lines' => [['item_id' => $itemId, 'quantity' => '2', 'unit_cost' => '50']],
    ], $mgrHeaders)->assertCreated()->json('data.bill.id');

    // Branch manager CANNOT post Purchase Bill (requires purchasing.post) -> 403!
    $this->postJson("/api/v1/tenant/purchasing/bills/{$draftId}/post", [], $mgrHeaders)->assertForbidden();

    // Branch manager CANNOT post_immediately -> 403!
    $this->postJson('/api/v1/tenant/purchasing/bills', [
        'contact_id' => $supplierId,
        'payment_source' => 'payable',
        'post_immediately' => true,
        'lines' => [['item_id' => $itemId, 'quantity' => '2', 'unit_cost' => '50']],
    ], $mgrHeaders)->assertForbidden();

    // Cashier CANNOT access purchasing or manage cost centers -> 403!
    $this->getJson('/api/v1/tenant/purchasing/bills', $cshrHeaders)->assertForbidden();
    $this->postJson('/api/v1/tenant/accounting/cost-centers', ['code' => 'CC-NO', 'name_ar' => 'ممنوع'], $cshrHeaders)->assertForbidden();
});
