<?php

use App\Core\Tenancy\TenantContext;
use App\Models\Account;
use App\Models\Branch;
use App\Models\BranchItemStock;
use App\Models\Contact;
use App\Models\Item;
use App\Models\ItemBatch;
use App\Models\JournalEntry;
use App\Models\Plan;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\AccountingBootstrapService;
use App\Services\Accounting\ChartOfAccountsTemplateService;
use App\Services\TenantHub\TenantRbacService;

function makeInventoryTenant(string $slug, bool $inventoryEnabled = true): array
{
    $context = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);
    $bootstrap = app(AccountingBootstrapService::class);

    $tenant = Tenant::query()->create([
        'name' => 'شركة المخزون المتقدم',
        'slug' => $slug,
        'status' => Tenant::STATUS_ACTIVE,
        'currency' => 'SAR',
        'settings' => [
            'name_ar' => 'شركة المخزون المتقدم',
            'name_en' => 'Advanced Inventory Co.',
            'vat_number' => '310123456700003',
            'allow_negative_stock' => false,
            'default_expiry_alert_days' => 60,
        ],
        'features' => array_merge(Plan::DEFAULT_FEATURES, [
            'accounting_core' => true,
            'inventory' => $inventoryEnabled,
        ]),
    ]);

    $owner = $context->runForTenant($tenant, static function () use ($rbac, $bootstrap, $tenant): User {
        $user = User::query()->create([
            'name' => 'مالك المخزون',
            'email' => "owner@{$tenant->slug}.test",
            'password' => 'Password123!',
        ]);
        $rbac->provisionDefaultsForCurrentTenant($tenant, $user);
        $bootstrap->initializeForTenant($tenant, ChartOfAccountsTemplateService::TEMPLATE_RETAIL);

        return $user;
    });

    $headers = [
        'X-Tenant-Slug' => $slug,
        'Authorization' => 'Bearer '.$owner->createToken('inv-test', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken,
    ];

    return [$tenant, $owner, $headers];
}

it('calculates exact multi-branch WAC and recovers cleanly from negative stock without division by zero', function (): void {
    [$tenant, $owner, $headers] = makeInventoryTenant('inv-wac-math');
    $context = app(TenantContext::class);

    $mainBranchId = $context->runForTenant($tenant, static fn () => Branch::query()->where('is_main', true)->value('id'));

    // 1. Opening receipt: 10 units @ 100.0000
    $itemRes = $this->postJson('/api/v1/tenant/operations/items', [
        'type' => 'product',
        'sku' => 'WAC-001',
        'name_ar' => 'منتج متوسط التكلفة',
        'name_en' => 'WAC Product',
        'sale_price' => '250.0000',
        'cost_price' => '100.0000',
        'track_inventory' => true,
        'opening_stock' => '10',
        'opening_branch_id' => $mainBranchId,
        'reorder_level' => '5',
    ], $headers)->assertCreated();
    $itemId = $itemRes->json('data.item.id');

    // 2. Receive 10 more units @ 150.0000 -> WAC must become (10*100 + 10*150) / 20 = 125.0000
    $this->postJson("/api/v1/tenant/operations/items/{$itemId}/adjust-stock", [
        'movement_type' => 'manual_in',
        'quantity' => '10',
        'unit_cost' => '150.0000',
        'branch_id' => $mainBranchId,
    ], $headers)->assertCreated();

    $context->runForTenant($tenant, static function () use ($itemId, $mainBranchId): void {
        $stock = BranchItemStock::query()->where('item_id', $itemId)->where('branch_id', $mainBranchId)->firstOrFail();
        $item = Item::query()->findOrFail($itemId);

        expect((string) $stock->quantity)->toBe('20.0000')
            ->and((string) $stock->avg_cost)->toBe('125.0000')
            ->and((string) $item->current_stock)->toBe('20.0000')
            ->and((string) $item->cost_price)->toBe('125.0000');
    });

    // 3. Allow negative stock, deduct 25 units -> balance -5.0000, avg_cost stays 125.0000
    $this->putJson('/api/v1/tenant/settings', [
        'settings' => ['allow_negative_stock' => true],
    ], $headers)->assertOk();

    $this->postJson("/api/v1/tenant/operations/items/{$itemId}/adjust-stock", [
        'movement_type' => 'manual_out',
        'quantity' => '25',
        'branch_id' => $mainBranchId,
    ], $headers)->assertCreated();

    // 4. Receive 15 units @ 200.0000 -> recovers from -5 to +10, WAC resets cleanly to 200.0000
    $this->postJson("/api/v1/tenant/operations/items/{$itemId}/adjust-stock", [
        'movement_type' => 'manual_in',
        'quantity' => '15',
        'unit_cost' => '200.0000',
        'branch_id' => $mainBranchId,
    ], $headers)->assertCreated();

    $context->runForTenant($tenant, static function () use ($itemId, $mainBranchId): void {
        $stock = BranchItemStock::query()->where('item_id', $itemId)->where('branch_id', $mainBranchId)->firstOrFail();
        $item = Item::query()->findOrFail($itemId);

        expect((string) $stock->quantity)->toBe('10.0000')
            ->and((string) $stock->avg_cost)->toBe('200.0000')
            ->and((string) $item->current_stock)->toBe('10.0000')
            ->and((string) $item->cost_price)->toBe('200.0000');
    });
});

it('enforces configurable negative stock policy when blocking vs allowing oversell', function (): void {
    [$tenant, $owner, $headers] = makeInventoryTenant('inv-neg-policy');
    $context = app(TenantContext::class);

    $customerId = $context->runForTenant($tenant, static fn () => Contact::query()->where('code', 'WALK-IN')->value('id'));

    $itemId = $this->postJson('/api/v1/tenant/operations/items', [
        'type' => 'product',
        'sku' => 'NEG-01',
        'name_ar' => 'منتج محدود الرصيد',
        'name_en' => 'Limited Stock Product',
        'sale_price' => '100.0000',
        'cost_price' => '40.0000',
        'track_inventory' => true,
        'opening_stock' => '3',
    ], $headers)->assertCreated()->json('data.item.id');

    // Default policy (allow_negative_stock = false): selling 5 when stock is 3 must fail 422
    $this->postJson('/api/v1/tenant/operations/invoices', [
        'contact_id' => $customerId,
        'invoice_type' => 'b2c',
        'issue_date' => now()->toDateString(),
        'post_immediately' => true,
        'lines' => [
            ['item_id' => $itemId, 'description' => 'Limited Stock', 'quantity' => '5', 'unit_price' => '100', 'tax_rate' => '15'],
        ],
    ], $headers)->assertStatus(422);

    // Enable allow_negative_stock via settings -> selling 5 now succeeds and drops stock to -2.0000
    $this->putJson('/api/v1/tenant/settings', [
        'settings' => ['allow_negative_stock' => true],
    ], $headers)->assertOk();

    $this->postJson('/api/v1/tenant/operations/invoices', [
        'contact_id' => $customerId,
        'invoice_type' => 'b2c',
        'issue_date' => now()->toDateString(),
        'post_immediately' => true,
        'lines' => [
            ['item_id' => $itemId, 'description' => 'Limited Stock', 'quantity' => '5', 'unit_price' => '100', 'tax_rate' => '15'],
        ],
    ], $headers)->assertCreated();

    $context->runForTenant($tenant, static function () use ($itemId): void {
        expect((string) Item::query()->findOrFail($itemId)->current_stock)->toBe('-2.0000');
    });
});

it('allocates batches strictly by FEFO, blocks expired-only sales, and reports expiry radar alerts', function (): void {
    [$tenant, $owner, $headers] = makeInventoryTenant('inv-fefo-expiry');
    $context = app(TenantContext::class);

    $customerId = $context->runForTenant($tenant, static fn () => Contact::query()->where('code', 'WALK-IN')->value('id'));

    $medId = $this->postJson('/api/v1/tenant/operations/items', [
        'type' => 'product',
        'sku' => 'MED-FEFO',
        'name_ar' => 'فيتامين سي فوار',
        'name_en' => 'Vitamin C',
        'sale_price' => '100.0000',
        'cost_price' => '50.0000',
        'track_inventory' => true,
        'track_batch_expiry' => true,
        'expiry_alert_days' => 60,
    ], $headers)->assertCreated()->json('data.item.id');

    // Receive 3 batches: expired (-5d), near (+15d), far (+90d)
    $this->postJson('/api/v1/tenant/inventory/batches', [
        'item_id' => $medId,
        'batch_number' => 'LOT-EXPIRED',
        'expiry_date' => now()->subDays(5)->toDateString(),
        'quantity' => '4',
        'unit_cost' => '50',
    ], $headers)->assertCreated();

    $this->postJson('/api/v1/tenant/inventory/batches', [
        'item_id' => $medId,
        'batch_number' => 'LOT-15D',
        'expiry_date' => now()->addDays(15)->toDateString(),
        'quantity' => '5',
        'unit_cost' => '60',
    ], $headers)->assertCreated();

    $this->postJson('/api/v1/tenant/inventory/batches', [
        'item_id' => $medId,
        'batch_number' => 'LOT-90D',
        'expiry_date' => now()->addDays(90)->toDateString(),
        'quantity' => '10',
        'unit_cost' => '80',
    ], $headers)->assertCreated();

    // Sell 7 units -> must skip LOT-EXPIRED, deplete all 5 of LOT-15D, and pull 2 from LOT-90D!
    $this->postJson('/api/v1/tenant/operations/invoices', [
        'contact_id' => $customerId,
        'invoice_type' => 'b2c',
        'issue_date' => now()->toDateString(),
        'post_immediately' => true,
        'lines' => [
            ['item_id' => $medId, 'description' => 'Vitamin C', 'quantity' => '7', 'unit_price' => '100', 'tax_rate' => '15'],
        ],
    ], $headers)->assertCreated();

    $context->runForTenant($tenant, static function () use ($medId): void {
        $batches = ItemBatch::query()->where('item_id', $medId)->get()->keyBy('batch_number');
        expect((string) $batches['LOT-EXPIRED']->quantity_remaining)->toBe('4.0000')
            ->and((string) $batches['LOT-15D']->quantity_remaining)->toBe('0.0000')
            ->and($batches['LOT-15D']->status)->toBe(ItemBatch::STATUS_DEPLETED)
            ->and((string) $batches['LOT-90D']->quantity_remaining)->toBe('8.0000');
    });

    // Item with ONLY expired stock must fail 422 on sale
    $onlyExpId = $this->postJson('/api/v1/tenant/operations/items', [
        'type' => 'product',
        'sku' => 'MED-EXPONLY',
        'name_ar' => 'منتج منتهي فقط',
        'name_en' => 'Expired Only',
        'sale_price' => '50.0000',
        'cost_price' => '20.0000',
        'track_inventory' => true,
        'track_batch_expiry' => true,
    ], $headers)->assertCreated()->json('data.item.id');

    $this->postJson('/api/v1/tenant/inventory/batches', [
        'item_id' => $onlyExpId,
        'batch_number' => 'LOT-OLD',
        'expiry_date' => now()->subDays(2)->toDateString(),
        'quantity' => '5',
        'unit_cost' => '20',
    ], $headers)->assertCreated();

    $this->postJson('/api/v1/tenant/operations/invoices', [
        'contact_id' => $customerId,
        'invoice_type' => 'b2c',
        'issue_date' => now()->toDateString(),
        'post_immediately' => true,
        'lines' => [
            ['item_id' => $onlyExpId, 'description' => 'Expired Only', 'quantity' => '1', 'unit_price' => '50', 'tax_rate' => '15'],
        ],
    ], $headers)->assertStatus(422);

    // Overview Expiry Radar accurately lists expired + 90d batches
    $overview = $this->getJson('/api/v1/tenant/inventory/overview?days=90', $headers)->assertOk();
    expect($overview->json('data.summary.expired_batches_count'))->toBe(2)
        ->and($overview->json('data.summary.expiring_90_count'))->toBeGreaterThanOrEqual(1);
});

it('generates 2x2 variants matrix and auto-deducts composite bundle components with exact COGS', function (): void {
    [$tenant, $owner, $headers] = makeInventoryTenant('inv-var-bundle');
    $context = app(TenantContext::class);

    $customerId = $context->runForTenant($tenant, static fn () => Contact::query()->where('code', 'WALK-IN')->value('id'));

    // 1. Generate 2x2 = 4 variants matrix
    $matrixRes = $this->postJson('/api/v1/tenant/inventory/items/variants-matrix', [
        'sku' => 'SHIRT-PRO',
        'name_ar' => 'قميص رسمي',
        'name_en' => 'Formal Shirt',
        'sale_price' => '149.0000',
        'cost_price' => '65.0000',
        'track_inventory' => true,
        'attributes' => [
            ['name' => 'المقاس', 'values' => ['S', 'M']],
            ['name' => 'اللون', 'values' => ['أبيض', 'أسود']],
        ],
    ], $headers)->assertCreated();

    $parentId = $matrixRes->json('data.parent.id');
    expect($matrixRes->json('data.parent.item_structure'))->toBe('variable_parent')
        ->and($matrixRes->json('data.parent.is_sellable'))->toBeFalse()
        ->and($matrixRes->json('data.variants'))->toHaveCount(4);

    foreach ($matrixRes->json('data.variants') as $variant) {
        expect($variant['parent_item_id'])->toBe($parentId)
            ->and($variant['item_structure'])->toBe('variant')
            ->and($variant['is_sellable'])->toBeTrue();
    }

    // 2. Create 2 components + composite bundle
    $compA = $this->postJson('/api/v1/tenant/operations/items', [
        'type' => 'product',
        'sku' => 'COMP-A',
        'name_ar' => 'مكوّن أ',
        'name_en' => 'Comp A',
        'sale_price' => '80',
        'cost_price' => '30',
        'track_inventory' => true,
        'opening_stock' => '20',
    ], $headers)->assertCreated()->json('data.item.id');

    $compB = $this->postJson('/api/v1/tenant/operations/items', [
        'type' => 'product',
        'sku' => 'COMP-B',
        'name_ar' => 'مكوّن ب',
        'name_en' => 'Comp B',
        'sale_price' => '40',
        'cost_price' => '15',
        'track_inventory' => true,
        'opening_stock' => '20',
    ], $headers)->assertCreated()->json('data.item.id');

    $kitId = $this->postJson('/api/v1/tenant/operations/items', [
        'type' => 'product',
        'item_structure' => 'composite',
        'sku' => 'KIT-01',
        'name_ar' => 'باقة البداية',
        'name_en' => 'Starter Kit',
        'sale_price' => '250',
        'cost_price' => '0',
        'track_inventory' => true,
    ], $headers)->assertCreated()->json('data.item.id');

    // Circular bundle rejected (422)
    $this->putJson("/api/v1/tenant/inventory/items/{$kitId}/bundle", [
        'components' => [['component_item_id' => $kitId, 'quantity' => '1']],
    ], $headers)->assertStatus(422);

    // Valid bundle: 2x COMP-A (2*30=60) + 3x COMP-B (3*15=45) -> unit COGS = 105, max available = floor(min(20/2, 20/3)) = 6
    $bundleRes = $this->putJson("/api/v1/tenant/inventory/items/{$kitId}/bundle", [
        'components' => [
            ['component_item_id' => $compA, 'quantity' => '2'],
            ['component_item_id' => $compB, 'quantity' => '3'],
        ],
    ], $headers)->assertOk();
    expect($bundleRes->json('data.available_quantity'))->toBe('6.0000');

    // Post invoice selling 2 kits -> deducts 4 of COMP-A (to 16), 6 of COMP-B (to 14), and posts COGS = 2 * 105 = 210.0000!
    $invRes = $this->postJson('/api/v1/tenant/operations/invoices', [
        'contact_id' => $customerId,
        'invoice_type' => 'b2c',
        'issue_date' => now()->toDateString(),
        'post_immediately' => true,
        'lines' => [
            ['item_id' => $kitId, 'description' => 'Starter Kit', 'quantity' => '2', 'unit_price' => '250', 'tax_rate' => '15'],
        ],
    ], $headers)->assertCreated();

    $journalId = $invRes->json('data.invoice.journal_entry_id');

    $context->runForTenant($tenant, static function () use ($compA, $compB, $journalId): void {
        expect((string) Item::query()->findOrFail($compA)->current_stock)->toBe('16.0000')
            ->and((string) Item::query()->findOrFail($compB)->current_stock)->toBe('14.0000');

        $je = JournalEntry::query()->with('lines.account')->findOrFail($journalId);
        $cogsLine = $je->lines->first(static fn ($l) => $l->account?->sub_type === 'cogs');
        expect($cogsLine)->not->toBeNull()
            ->and((string) $cogsLine->debit)->toBe('210.0000')
            ->and((string) $je->total_debit)->toBe((string) $je->total_credit);
    });
});
