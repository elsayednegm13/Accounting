<?php

use App\Core\Tenancy\TenantContext;
use App\Models\Branch;
use App\Models\Contact;
use App\Models\Item;
use App\Models\Plan;
use App\Models\PosRegister;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\TenantRole;
use App\Models\TreasuryAccount;
use App\Models\User;
use App\Services\Accounting\AccountingBootstrapService;
use App\Services\Operations\InventoryService;
use App\Services\Tenancy\BranchScopeService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Support\Facades\DB;

/**
 * Helper to create an isolated tenant with 3 branches (A, B, C), full accounting/inventory/POS setup,
 * an unrestricted owner (`all`), a single-branch manager (`A`), a single-branch manager (`B`),
 * and a multi-branch manager (`A + B`).
 *
 * @return array<string, mixed>
 */
function setupBranchScopeFixture(string $slug): array
{
    $plan = Plan::query()->create([
        'code' => "plan-{$slug}",
        'name_ar' => 'باقة الفروع',
        'name_en' => 'Multi Branch Plan',
        'price_monthly' => '499.0000',
        'price_yearly' => '4990.0000',
        'currency' => 'SAR',
        'quotas' => ['max_users' => 25, 'max_branches' => 10, 'max_registers' => 10, 'max_storage_mb' => 4096],
        'features' => array_merge(Plan::DEFAULT_FEATURES, [
            'accounting_core' => true,
            'accounting_suite' => true,
            'invoicing_suite' => true,
            'purchasing_suite' => true,
            'inventory' => true,
            'pos_retail' => true,
            'pos_fnb' => true,
            'custom_print_templates' => true,
            'excel_io' => true,
        ]),
    ]);

    $tenant = Tenant::query()->create([
        'name' => "Branch Scope Co ({$slug})",
        'slug' => $slug,
        'status' => Tenant::STATUS_ACTIVE,
        'plan_id' => $plan->id,
        'locale' => 'ar',
        'currency' => 'SAR',
        'features' => $plan->features,
        'settings' => ['name_ar' => 'شركة الفروع', 'vat_number' => '310111222300003'],
    ]);

    /** @var TenantContext $ctx */
    $ctx = app(TenantContext::class);
    /** @var TenantRbacService $rbac */
    $rbac = app(TenantRbacService::class);
    /** @var AccountingBootstrapService $acct */
    $acct = app(AccountingBootstrapService::class);
    /** @var BranchScopeService $branchScope */
    $branchScope = app(BranchScopeService::class);

    $data = $ctx->runForTenant($tenant, static function () use ($tenant, $slug, $rbac, $acct, $branchScope): array {
        $owner = User::query()->create([
            'name' => 'Unrestricted Owner',
            'email' => "owner@{$slug}.local",
            'password' => 'Password123!',
            'is_active' => true,
            'branch_access_mode' => User::BRANCH_ACCESS_ALL,
        ]);
        $owner->forceFill(['email_verified_at' => now()])->save();

        $rbac->provisionDefaultsForCurrentTenant($tenant, $owner);
        $acct->initializeForTenant($tenant, 'retail_pos');

        $branchA = Branch::query()->orderByDesc('is_main')->firstOrFail();
        $branchB = Branch::query()->create([
            'code' => 'BR-B',
            'name_ar' => 'فرع جدة',
            'name_en' => 'Jeddah Branch',
            'is_main' => false,
            'is_active' => true,
        ]);
        $branchC = Branch::query()->create([
            'code' => 'BR-C',
            'name_ar' => 'فرع الدمام',
            'name_en' => 'Dammam Branch',
            'is_main' => false,
            'is_active' => true,
        ]);

        $ownerRole = TenantRole::query()->where('code', 'owner')->firstOrFail();

        $createRestricted = static function (string $name, string $email, array $branchIds) use ($tenant, $rbac, $branchScope, $ownerRole): User {
            $u = User::query()->create([
                'name' => $name,
                'email' => $email,
                'password' => 'Password123!',
                'is_active' => true,
                'default_branch_id' => $branchIds[0],
                'branch_access_mode' => User::BRANCH_ACCESS_ASSIGNED,
            ]);
            $u->forceFill(['email_verified_at' => now()])->save();
            $rbac->syncUserRoles($tenant, $u, [$ownerRole->id]);
            $branchScope->syncUserBranches($tenant, $u, User::BRANCH_ACCESS_ASSIGNED, $branchIds);

            return $u;
        };

        $mgrA = $createRestricted('Branch A Manager', "mgra@{$slug}.local", [$branchA->id]);
        $mgrB = $createRestricted('Branch B Manager', "mgrb@{$slug}.local", [$branchB->id]);
        $mgrAB = $createRestricted('Branch A+B Manager', "mgrab@{$slug}.local", [$branchA->id, $branchB->id]);

        $vat15 = TaxRate::query()->where('code', 'VAT15')->first();
        $cashTreasury = TreasuryAccount::query()->where('type', 'cash')->firstOrFail();

        $customer = Contact::query()->create([
            'type' => 'both',
            'code' => 'CONT-1',
            'name_ar' => 'عميل ومورد تجريبي',
            'name_en' => 'Demo Contact',
            'vat_number' => '310999888700003',
        ]);

        $item = Item::query()->create([
            'type' => Item::TYPE_PRODUCT,
            'sku' => 'BR-ITEM-1',
            'name_ar' => 'صنف فروع تجريبي',
            'name_en' => 'Branch Test Item',
            'sale_price' => '100.0000',
            'cost_price' => '50.0000',
            'tax_rate_id' => $vat15?->id,
            'track_inventory' => true,
            'show_in_pos' => true,
        ]);

        /** @var InventoryService $inv */
        $inv = app(InventoryService::class);
        $inv->receiveStock(item: $item, quantity: '40.0000', unitCost: '50.0000', branchId: $branchA->id, movementType: 'manual_in', notes: 'Stock A', actor: $owner);
        $inv->receiveStock(item: $item, quantity: '25.0000', unitCost: '50.0000', branchId: $branchB->id, movementType: 'manual_in', notes: 'Stock B', actor: $owner);
        $inv->receiveStock(item: $item, quantity: '15.0000', unitCost: '50.0000', branchId: $branchC->id, movementType: 'manual_in', notes: 'Stock C', actor: $owner);

        $regA = PosRegister::query()->create([
            'branch_id' => $branchA->id,
            'code' => 'POS-A',
            'name_ar' => 'كاشير الرياض',
            'name_en' => 'Riyadh Register',
            'mode' => 'retail',
            'cash_treasury_account_id' => $cashTreasury->id,
        ]);
        $regB = PosRegister::query()->create([
            'branch_id' => $branchB->id,
            'code' => 'POS-B',
            'name_ar' => 'كاشير جدة',
            'name_en' => 'Jeddah Register',
            'mode' => 'retail',
            'cash_treasury_account_id' => $cashTreasury->id,
        ]);
        $regC = PosRegister::query()->create([
            'branch_id' => $branchC->id,
            'code' => 'POS-C',
            'name_ar' => 'كاشير الدمام',
            'name_en' => 'Dammam Register',
            'mode' => 'retail',
            'cash_treasury_account_id' => $cashTreasury->id,
        ]);

        $mkHeaders = static function (User $u) use ($tenant): array {
            $token = $u->createToken('test', ["tenant:{$tenant->id}"])->plainTextToken;

            return [
                'Authorization' => "Bearer {$token}",
                'X-Tenant-Slug' => $tenant->slug,
                'Accept' => 'application/json',
            ];
        };

        return [
            'tenant' => $tenant,
            'owner' => $owner,
            'mgrA' => $mgrA,
            'mgrB' => $mgrB,
            'mgrAB' => $mgrAB,
            'branchA' => $branchA,
            'branchB' => $branchB,
            'branchC' => $branchC,
            'customer' => $customer,
            'item' => $item,
            'regA' => $regA,
            'regB' => $regB,
            'regC' => $regC,
            'headersOwner' => $mkHeaders($owner),
            'headersA' => $mkHeaders($mgrA),
            'headersB' => $mkHeaders($mgrB),
            'headersAB' => $mkHeaders($mgrAB),
        ];
    });

    return $data;
}

it('enforces strict 3-tier branch access scoping across invoices, inventory, purchasing, POS, and reports', function (): void {
    $fx = setupBranchScopeFixture('branch-scope-main');
    $today = now()->toDateString();

    // Owner seeds 1 invoice & 1 PO in each of Branches A, B, and C
    $createInvoice = fn (string $branchId, array $headers) => $this->postJson('/api/v1/tenant/operations/invoices', [
        'branch_id' => $branchId,
        'contact_id' => $fx['customer']->id,
        'invoice_type' => 'b2b',
        'issue_date' => $today,
        'post_immediately' => true,
        'lines' => [
            ['item_id' => $fx['item']->id, 'description' => 'Item', 'quantity' => '1', 'unit_price' => '100', 'tax_rate' => '15'],
        ],
    ], $headers);

    $invA = $createInvoice($fx['branchA']->id, $fx['headersOwner'])->assertStatus(201)->json('data.invoice.id');
    $invB = $createInvoice($fx['branchB']->id, $fx['headersOwner'])->assertStatus(201)->json('data.invoice.id');
    $invC = $createInvoice($fx['branchC']->id, $fx['headersOwner'])->assertStatus(201)->json('data.invoice.id');

    $createPo = fn (string $branchId, array $headers) => $this->postJson('/api/v1/tenant/purchasing/orders', [
        'branch_id' => $branchId,
        'contact_id' => $fx['customer']->id,
        'order_date' => $today,
        'lines' => [
            ['item_id' => $fx['item']->id, 'quantity' => '2', 'unit_cost' => '50', 'tax_rate' => '15'],
        ],
    ], $headers);

    $poA = $createPo($fx['branchA']->id, $fx['headersOwner'])->assertStatus(201)->json('data.order.id');
    $poB = $createPo($fx['branchB']->id, $fx['headersOwner'])->assertStatus(201)->json('data.order.id');
    $poC = $createPo($fx['branchC']->id, $fx['headersOwner'])->assertStatus(201)->json('data.order.id');

    // === Tier 1: Single-Branch Manager (Branch A only) ===
    $this->getJson('/api/v1/tenant/bootstrap', $fx['headersA'])
        ->assertOk()
        ->assertJsonPath('data.user.branch_access_mode', 'assigned')
        ->assertJsonCount(1, 'data.user.allowed_branches')
        ->assertJsonPath('data.user.allowed_branches.0.id', $fx['branchA']->id);

    $this->getJson('/api/v1/tenant/branches', $fx['headersA'])
        ->assertOk()
        ->assertJsonCount(1, 'data.branches');

    $this->getJson('/api/v1/tenant/operations/invoices', $fx['headersA'])
        ->assertOk()
        ->assertJsonCount(1, 'data.invoices')
        ->assertJsonPath('data.invoices.0.id', $invA);

    $this->getJson('/api/v1/tenant/inventory/branch-stocks', $fx['headersA'])
        ->assertOk()
        ->assertJsonCount(1, 'data.stocks')
        ->assertJsonPath('data.stocks.0.branch_id', $fx['branchA']->id);

    $this->getJson('/api/v1/tenant/purchasing/orders', $fx['headersA'])
        ->assertOk()
        ->assertJsonCount(1, 'data.orders')
        ->assertJsonPath('data.orders.0.id', $poA);

    $this->getJson('/api/v1/tenant/pos/registers', $fx['headersA'])
        ->assertOk()
        ->assertJsonCount(1, 'data.registers')
        ->assertJsonPath('data.registers.0.id', $fx['regA']->id);

    $this->getJson('/api/v1/tenant/pos/bootstrap-snapshot', $fx['headersA'])
        ->assertOk()
        ->assertJsonCount(1, 'data.registers')
        ->assertJsonPath('data.registers.0.id', $fx['regA']->id);

    $this->getJson("/api/v1/tenant/reports/branches-pos?from_date={$today}&to_date={$today}", $fx['headersA'])
        ->assertOk()
        ->assertJsonCount(1, 'data.branches')
        ->assertJsonPath('data.branches.0.branch_id', $fx['branchA']->id);

    // Manager A attempts to access / mutate Branch B -> 403 Forbidden everywhere!
    $this->getJson("/api/v1/tenant/operations/invoices/{$invB}", $fx['headersA'])->assertStatus(403);
    $this->getJson("/api/v1/tenant/purchasing/orders/{$poB}", $fx['headersA'])->assertStatus(403);
    $createInvoice($fx['branchB']->id, $fx['headersA'])->assertStatus(403);
    $this->postJson('/api/v1/tenant/pos/sessions/open', [
        'register_id' => $fx['regB']->id,
        'opening_cash' => '500',
    ], $fx['headersA'])->assertStatus(403);
    $this->getJson("/api/v1/tenant/reports/income-statement?from_date={$today}&to_date={$today}&branch_id={$fx['branchB']->id}", $fx['headersA'])
        ->assertStatus(403);

    // === Tier 2: Multi-Branch Manager (Branches A + B out of 3) ===
    $this->getJson('/api/v1/tenant/operations/invoices', $fx['headersAB'])
        ->assertOk()
        ->assertJsonCount(2, 'data.invoices');
    $this->getJson("/api/v1/tenant/operations/invoices/{$invB}", $fx['headersAB'])->assertOk();
    $this->getJson("/api/v1/tenant/operations/invoices/{$invC}", $fx['headersAB'])->assertStatus(403);
    $this->getJson("/api/v1/tenant/reports/income-statement?from_date={$today}&to_date={$today}&branch_id={$fx['branchB']->id}", $fx['headersAB'])
        ->assertOk();
    $this->getJson("/api/v1/tenant/reports/income-statement?from_date={$today}&to_date={$today}&branch_id={$fx['branchC']->id}", $fx['headersAB'])
        ->assertStatus(403);

    // === Tier 3: Unrestricted Owner (`all`) ===
    $this->getJson('/api/v1/tenant/operations/invoices', $fx['headersOwner'])
        ->assertOk()
        ->assertJsonCount(3, 'data.invoices');
    $this->getJson("/api/v1/tenant/operations/invoices?branch_id={$fx['branchC']->id}", $fx['headersOwner'])
        ->assertOk()
        ->assertJsonCount(1, 'data.invoices')
        ->assertJsonPath('data.invoices.0.id', $invC);
});

it('enforces ship/receive branch ownership on stock transfers, validates user branch assignment rules, and enforces PostgreSQL RLS on user_branches', function (): void {
    $fxA = setupBranchScopeFixture('branch-xfer-a');
    $fxB = setupBranchScopeFixture('branch-xfer-b');

    // 1. Branch A manager creates and ships a two-step transfer from Branch A -> Branch B
    $transferId = $this->postJson('/api/v1/tenant/inventory/transfers', [
        'from_branch_id' => $fxA['branchA']->id,
        'to_branch_id' => $fxA['branchB']->id,
        'transfer_mode' => 'two_step',
        'lines' => [
            ['item_id' => $fxA['item']->id, 'quantity' => '5'],
        ],
    ], $fxA['headersA'])->assertStatus(201)->json('data.transfer.id');

    $this->postJson("/api/v1/tenant/inventory/transfers/{$transferId}/ship", [], $fxA['headersA'])
        ->assertOk()
        ->assertJsonPath('data.transfer.status', 'in_transit');

    // 2. Branch A manager CANNOT confirm receipt on behalf of Branch B -> 403 Forbidden!
    $this->postJson("/api/v1/tenant/inventory/transfers/{$transferId}/receive", [], $fxA['headersA'])
        ->assertStatus(403);

    // 3. Branch B manager CAN confirm receipt -> 200 OK & stock arrives in Branch B!
    $this->postJson("/api/v1/tenant/inventory/transfers/{$transferId}/receive", [], $fxA['headersB'])
        ->assertOk()
        ->assertJsonPath('data.transfer.status', 'received');

    // 4. Team validation: cannot restrict last active unrestricted owner or assign 0 branches
    $this->putJson("/api/v1/tenant/users/{$fxA['owner']->id}", [
        'branch_access_mode' => 'assigned',
        'assigned_branch_ids' => [$fxA['branchA']->id],
    ], $fxA['headersOwner'])->assertStatus(422);

    $this->putJson("/api/v1/tenant/users/{$fxA['mgrA']->id}", [
        'branch_access_mode' => 'assigned',
        'assigned_branch_ids' => [],
        'default_branch_id' => null,
    ], $fxA['headersOwner'])->assertStatus(422);

    // 5. PostgreSQL RLS Fail-Closed Isolation on `user_branches`
    /** @var TenantContext $ctx */
    $ctx = app(TenantContext::class);

    // Outside any tenant context -> 0 rows
    $ctx->clear();
    expect(DB::connection('pgsql')->select('SELECT * FROM user_branches'))->toHaveCount(0);

    // Inside Tenant B context -> 0 rows belonging to Tenant A!
    $foreignRows = $ctx->runForTenant($fxB['tenant'], static function () use ($fxA): array {
        return DB::connection('pgsql')->select(
            'SELECT * FROM user_branches WHERE tenant_id = ?',
            [$fxA['tenant']->id]
        );
    });
    expect($foreignRows)->toHaveCount(0);
});
