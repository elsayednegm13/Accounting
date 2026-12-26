<?php

use App\Core\Tenancy\TenantContext;
use App\Models\Branch;
use App\Models\Item;
use App\Models\Plan;
use App\Models\Tenant;
use App\Models\TenantRole;
use App\Models\User;
use App\Services\Accounting\AccountingBootstrapService;
use App\Services\Accounting\ChartOfAccountsTemplateService;
use App\Services\Inventory\ProductVariantAndBundleService;
use App\Services\Inventory\StocktakeService;
use App\Services\Inventory\StockTransferService;
use App\Services\Operations\InventoryService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Support\Facades\DB;

it('enforces Fail-Closed PostgreSQL RLS across all 7 Phase 12A inventory tables and blocks cross-tenant API access', function (): void {
    $context = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);
    $bootstrap = app(AccountingBootstrapService::class);

    $tenantA = Tenant::query()->create([
        'name' => 'Inv Alpha',
        'slug' => 'inv-rls-alpha',
        'status' => Tenant::STATUS_ACTIVE,
        'features' => array_merge(Plan::DEFAULT_FEATURES, ['accounting_core' => true, 'inventory' => true]),
    ]);
    $tenantB = Tenant::query()->create([
        'name' => 'Inv Beta',
        'slug' => 'inv-rls-beta',
        'status' => Tenant::STATUS_ACTIVE,
        'features' => array_merge(Plan::DEFAULT_FEATURES, ['accounting_core' => true, 'inventory' => true]),
    ]);

    $dataA = $context->runForTenant($tenantA, static function () use ($rbac, $bootstrap, $tenantA): array {
        $owner = User::query()->create(['name' => 'Alpha Owner', 'email' => 'owner@inv-alpha.test', 'password' => 'Password123!']);
        $rbac->provisionDefaultsForCurrentTenant($tenantA, $owner);
        $bootstrap->initializeForTenant($tenantA, ChartOfAccountsTemplateService::TEMPLATE_RETAIL);

        $branch1 = Branch::query()->where('is_main', true)->firstOrFail();
        $branch2 = Branch::query()->create([
            'code' => 'A-BR2',
            'name_ar' => 'فرع ألفا 2',
            'name_en' => 'Alpha Branch 2',
            'is_main' => false,
        ]);

        $item = Item::query()->create([
            'type' => Item::TYPE_PRODUCT,
            'sku' => 'ALPHA-LOT',
            'name_ar' => 'صنف ألفا المخزني',
            'name_en' => 'Alpha Stock Item',
            'sale_price' => '150.0000',
            'cost_price' => '75.0000',
            'track_inventory' => true,
            'track_batch_expiry' => true,
        ]);

        app(InventoryService::class)->receiveStock(
            item: $item,
            quantity: '15',
            unitCost: '75',
            branchId: $branch1->id,
            batchData: ['batch_number' => 'LOT-ALPHA-1', 'expiry_date' => now()->addDays(90)->toDateString()],
            actor: $owner,
        );

        $bundle = Item::query()->create([
            'type' => Item::TYPE_PRODUCT,
            'item_structure' => Item::STRUCTURE_COMPOSITE,
            'sku' => 'ALPHA-KIT',
            'name_ar' => 'باقة ألفا',
            'name_en' => 'Alpha Kit',
            'sale_price' => '200.0000',
            'cost_price' => '75.0000',
            'track_inventory' => true,
        ]);
        app(ProductVariantAndBundleService::class)->syncBundleComponents($bundle, [
            ['component_item_id' => $item->id, 'quantity' => '1'],
        ], $owner);

        $transfer = app(StockTransferService::class)->create([
            'from_branch_id' => $branch1->id,
            'to_branch_id' => $branch2->id,
            'transfer_mode' => 'two_step',
            'auto_execute' => false,
            'lines' => [['item_id' => $item->id, 'quantity' => '3']],
        ], $owner);

        $stocktake = app(StocktakeService::class)->startStocktake([
            'branch_id' => $branch1->id,
            'scope' => 'partial',
            'item_ids' => [$item->id],
        ], $owner);

        return ['transfer_id' => $transfer->id, 'stocktake_id' => $stocktake->id];
    });

    $ownerB = $context->runForTenant($tenantB, static function () use ($rbac, $bootstrap, $tenantB): User {
        $owner = User::query()->create(['name' => 'Beta Owner', 'email' => 'owner@inv-beta.test', 'password' => 'Password123!']);
        $rbac->provisionDefaultsForCurrentTenant($tenantB, $owner);
        $bootstrap->initializeForTenant($tenantB, ChartOfAccountsTemplateService::TEMPLATE_RETAIL);

        return $owner;
    });

    $phase12aTables = [
        'item_bundle_components',
        'branch_item_stocks',
        'item_batches',
        'stock_transfers',
        'stock_transfer_lines',
        'stocktakes',
        'stocktake_lines',
    ];

    // Under Tenant B context: every single table must return 0 rows via raw DB query (RLS)
    $context->runForTenant($tenantB, static function () use ($phase12aTables): void {
        foreach ($phase12aTables as $table) {
            $count = (int) DB::connection('pgsql')->selectOne("SELECT COUNT(*) AS c FROM {$table}")->c;
            expect($count)->toBe(0, "Tenant B leaked rows from {$table}");
        }
    });

    // Under cleared context: Fail-Closed RLS must return 0 rows for every table
    $context->clear();
    foreach ($phase12aTables as $table) {
        $count = (int) DB::connection('pgsql')->selectOne("SELECT COUNT(*) AS c FROM {$table}")->c;
        expect($count)->toBe(0, "Cleared context leaked rows from {$table}");
    }

    // Cross-tenant API requests from Tenant B targeting Tenant A UUIDs return 404
    $headersB = [
        'X-Tenant-Slug' => 'inv-rls-beta',
        'Authorization' => 'Bearer '.$ownerB->createToken('beta-tok', ['guard:tenant', 'tenant:'.$tenantB->id])->plainTextToken,
    ];
    $this->getJson("/api/v1/tenant/inventory/transfers/{$dataA['transfer_id']}", $headersB)->assertNotFound();
    $this->getJson("/api/v1/tenant/inventory/stocktakes/{$dataA['stocktake_id']}", $headersB)->assertNotFound();
});

it('enforces inventory feature flag and granular RBAC permissions for stocktake posting and transfers', function (): void {
    $context = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);
    $bootstrap = app(AccountingBootstrapService::class);

    // 1. Feature flag disabled -> 403 on all inventory endpoints
    $disabledTenant = Tenant::query()->create([
        'name' => 'No Inventory Co',
        'slug' => 'inv-feature-off',
        'status' => Tenant::STATUS_ACTIVE,
        'features' => array_merge(Plan::DEFAULT_FEATURES, ['accounting_core' => true, 'inventory' => false]),
    ]);
    $disabledOwner = $context->runForTenant($disabledTenant, static function () use ($rbac, $bootstrap, $disabledTenant): User {
        $u = User::query()->create(['name' => 'Owner Off', 'email' => 'off@inv.test', 'password' => 'Password123!']);
        $rbac->provisionDefaultsForCurrentTenant($disabledTenant, $u);
        $bootstrap->initializeForTenant($disabledTenant, ChartOfAccountsTemplateService::TEMPLATE_SERVICES);

        return $u;
    });
    $offHeaders = [
        'X-Tenant-Slug' => 'inv-feature-off',
        'Authorization' => 'Bearer '.$disabledOwner->createToken('off', ['guard:tenant', 'tenant:'.$disabledTenant->id])->plainTextToken,
    ];
    $this->getJson('/api/v1/tenant/inventory/overview', $offHeaders)->assertForbidden();
    $this->getJson('/api/v1/tenant/inventory/transfers', $offHeaders)->assertForbidden();
    $this->getJson('/api/v1/tenant/inventory/stocktakes', $offHeaders)->assertForbidden();

    // 2. Granular RBAC: branch_manager can start & count stocktake, but gets 403 on POST /stocktakes/{id}/post
    $tenant = Tenant::query()->create([
        'name' => 'RBAC Inventory Co',
        'slug' => 'inv-rbac-test',
        'status' => Tenant::STATUS_ACTIVE,
        'features' => array_merge(Plan::DEFAULT_FEATURES, ['accounting_core' => true, 'inventory' => true]),
    ]);

    [$manager, $cashier, $branchId, $itemId] = $context->runForTenant($tenant, static function () use ($rbac, $bootstrap, $tenant): array {
        $owner = User::query()->create(['name' => 'Owner', 'email' => 'owner@inv-rbac.test', 'password' => 'Password123!']);
        $rbac->provisionDefaultsForCurrentTenant($tenant, $owner);
        $bootstrap->initializeForTenant($tenant, ChartOfAccountsTemplateService::TEMPLATE_RETAIL);

        $mgr = User::query()->create(['name' => 'Branch Manager', 'email' => 'mgr@inv-rbac.test', 'password' => 'Password123!']);
        $mgrRole = TenantRole::query()->where('code', 'branch_manager')->firstOrFail();
        $rbac->syncUserRoles($tenant, $mgr, [$mgrRole->id]);

        $cshr = User::query()->create(['name' => 'Cashier', 'email' => 'cashier@inv-rbac.test', 'password' => 'Password123!']);
        $cshrRole = TenantRole::query()->where('code', 'cashier')->firstOrFail();
        $rbac->syncUserRoles($tenant, $cshr, [$cshrRole->id]);

        $br = Branch::query()->where('is_main', true)->firstOrFail();
        $item = Item::query()->create([
            'type' => Item::TYPE_PRODUCT,
            'sku' => 'RBAC-ITM',
            'name_ar' => 'صنف صلاحيات',
            'name_en' => 'RBAC Item',
            'sale_price' => '50',
            'cost_price' => '20',
            'track_inventory' => true,
        ]);
        app(InventoryService::class)->receiveStock($item, '10', '20', $br->id, actor: $owner);

        return [$mgr, $cshr, $br->id, $item->id];
    });

    $mgrHeaders = [
        'X-Tenant-Slug' => 'inv-rbac-test',
        'Authorization' => 'Bearer '.$manager->createToken('mgr', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken,
    ];
    $cashierHeaders = [
        'X-Tenant-Slug' => 'inv-rbac-test',
        'Authorization' => 'Bearer '.$cashier->createToken('cshr', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken,
    ];

    // Branch manager CAN view overview and start/count a stocktake
    $this->getJson('/api/v1/tenant/inventory/overview', $mgrHeaders)->assertOk();
    $stId = $this->postJson('/api/v1/tenant/inventory/stocktakes', [
        'branch_id' => $branchId,
        'scope' => 'partial',
        'item_ids' => [$itemId],
    ], $mgrHeaders)->assertCreated()->json('data.stocktake.id');

    $this->putJson("/api/v1/tenant/inventory/stocktakes/{$stId}/counts", [
        'lines' => [['item_id' => $itemId, 'counted_qty' => '9']],
    ], $mgrHeaders)->assertOk();

    // Branch manager CANNOT post the stocktake (requires inventory.stocktake.post) -> 403!
    $this->postJson("/api/v1/tenant/inventory/stocktakes/{$stId}/post", [], $mgrHeaders)->assertForbidden();

    // Cashier CANNOT access inventory management endpoints -> 403!
    $this->getJson('/api/v1/tenant/inventory/overview', $cashierHeaders)->assertForbidden();
    $this->postJson('/api/v1/tenant/inventory/stocktakes', ['branch_id' => $branchId], $cashierHeaders)->assertForbidden();
});
