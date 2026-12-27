<?php

use App\Core\Tenancy\TenantContext;
use App\Models\Branch;
use App\Models\Item;
use App\Models\JournalEntry;
use App\Models\Plan;
use App\Models\PosRegister;
use App\Models\SuperAdmin;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\TreasuryAccount;
use App\Models\User;
use App\Services\Accounting\AccountingBootstrapService;
use App\Services\TenantHub\TenantRbacService;

/**
 * @return array{
 *   superAdminHeaders: array<string, string>,
 *   plan: Plan,
 *   tenant: Tenant,
 *   owner: User,
 *   branch: Branch,
 *   cashTreasury: TreasuryAccount,
 *   tenantHeaders: array<string, string>
 * }
 */
function setupModularCustomizationFixture(string $slug, int $planMaxRegisters = 5): array
{
    $superAdmin = SuperAdmin::query()->firstOrCreate(
        ['email' => 'sa-modular@accounting.local'],
        [
            'name' => 'Modular Super Admin',
            'password' => 'ChangeMe123!',
            'is_active' => true,
        ]
    );
    $saToken = $superAdmin->createToken('sa-test')->plainTextToken;
    $saHeaders = [
        'Authorization' => "Bearer {$saToken}",
        'Accept' => 'application/json',
    ];

    $plan = Plan::query()->create([
        'code' => "plan-mod-{$slug}",
        'name_ar' => 'باقة قياسية',
        'name_en' => 'Standard Plan',
        'price_monthly' => '299.0000',
        'price_yearly' => '2990.0000',
        'currency' => 'SAR',
        'quotas' => [
            'max_users' => 10,
            'max_branches' => 3,
            'max_registers' => $planMaxRegisters,
            'max_storage_mb' => 2048,
        ],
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
        'name' => "Modular Tenant ({$slug})",
        'slug' => $slug,
        'status' => Tenant::STATUS_ACTIVE,
        'plan_id' => $plan->id,
        'locale' => 'ar',
        'currency' => 'SAR',
        'features' => $plan->features,
        'settings' => ['name_ar' => 'مقهى الاختبار', 'vat_number' => '310444555600003'],
    ]);

    /** @var TenantContext $ctx */
    $ctx = app(TenantContext::class);
    /** @var TenantRbacService $rbac */
    $rbac = app(TenantRbacService::class);
    /** @var AccountingBootstrapService $acct */
    $acct = app(AccountingBootstrapService::class);

    $inner = $ctx->runForTenant($tenant, static function () use ($tenant, $slug, $rbac, $acct): array {
        $owner = User::query()->create([
            'name' => 'Cafe Owner',
            'email' => "owner@{$slug}.local",
            'password' => 'Password123!',
            'is_active' => true,
        ]);
        $owner->forceFill(['email_verified_at' => now()])->save();

        $rbac->provisionDefaultsForCurrentTenant($tenant, $owner);
        $acct->initializeForTenant($tenant, 'fnb_restaurant');

        $branch = Branch::query()->orderByDesc('is_main')->firstOrFail();
        $cashTreasury = TreasuryAccount::query()->where('type', 'cash')->firstOrFail();

        $token = $owner->createToken('tenant-test', ["tenant:{$tenant->id}"])->plainTextToken;

        return [
            'owner' => $owner,
            'branch' => $branch,
            'cashTreasury' => $cashTreasury,
            'tenantHeaders' => [
                'Authorization' => "Bearer {$token}",
                'X-Tenant-Slug' => $tenant->slug,
                'Accept' => 'application/json',
            ],
        ];
    });

    return array_merge([
        'superAdminHeaders' => $saHeaders,
        'plan' => $plan,
        'tenant' => $tenant,
    ], $inner);
}

it('customizes a tenant to pos_fnb_only: blocks accounting/invoicing/purchasing APIs while full F&B POS & silent Z-Report journal succeed', function (): void {
    $fx = setupModularCustomizationFixture('cafe-only-preset');

    // 1. Super Admin applies `pos_fnb_only` preset with immediate cache invalidation
    $this->putJson("/api/v1/super-admin/tenants/{$fx['tenant']->id}/customization", [
        'deployment_preset' => 'pos_fnb_only',
        'apply_preset_defaults' => true,
    ], $fx['superAdminHeaders'])
        ->assertOk()
        ->assertJsonPath('data.is_pos_only', true)
        ->assertJsonPath('data.effective_features.pos_fnb', true)
        ->assertJsonPath('data.effective_features.pos_retail', true)
        ->assertJsonPath('data.effective_features.accounting_suite', false)
        ->assertJsonPath('data.effective_features.invoicing_suite', false)
        ->assertJsonPath('data.effective_features.purchasing_suite', false);

    // 2. Bootstrap confirms `is_pos_only: true` and effective features
    $this->getJson('/api/v1/tenant/bootstrap', $fx['tenantHeaders'])
        ->assertOk()
        ->assertJsonPath('data.tenant.is_pos_only', true)
        ->assertJsonPath('data.tenant.deployment_preset', 'pos_fnb_only')
        ->assertJsonPath('data.tenant.effective_features.accounting_suite', false)
        ->assertJsonPath('data.tenant.effective_features.pos_fnb', true);

    // 3. Direct access to disabled suites MUST return 403 Forbidden
    $this->getJson('/api/v1/tenant/accounting/journals', $fx['tenantHeaders'])->assertStatus(403);
    $this->getJson('/api/v1/tenant/accounting/overview', $fx['tenantHeaders'])->assertStatus(403);
    $this->getJson('/api/v1/tenant/operations/invoices', $fx['tenantHeaders'])->assertStatus(403);
    $this->getJson('/api/v1/tenant/purchasing/bills', $fx['tenantHeaders'])->assertStatus(403);

    // 4. Full F&B POS workflow works 100% seamlessly (items, modifiers, tables, KDS, shift, order, Z-Report with silent journal!)
    $vatId = app(TenantContext::class)->runForTenant($fx['tenant'], static fn () => TaxRate::query()->where('code', 'VAT15')->value('id'));

    $itemId = $this->postJson('/api/v1/tenant/operations/items', [
        'type' => Item::TYPE_SERVICE,
        'sku' => 'LATTE-01',
        'name_ar' => 'سبانيش لاتيه',
        'name_en' => 'Spanish Latte',
        'sale_price' => '20.00',
        'tax_rate_id' => $vatId,
        'show_in_pos' => true,
        'kitchen_station' => 'barista',
    ], $fx['tenantHeaders'])->assertStatus(201)->json('data.item.id');

    $this->postJson('/api/v1/tenant/operations/modifier-groups', [
        'name_ar' => 'نوع الحليب',
        'name_en' => 'Milk Choice',
        'selection_type' => 'single',
        'modifiers' => [['name_ar' => 'حليب شوفان', 'name_en' => 'Oat Milk', 'price_delta' => '3.00']],
    ], $fx['tenantHeaders'])->assertStatus(201);

    $areaId = $this->postJson('/api/v1/tenant/pos/dining-areas', [
        'branch_id' => $fx['branch']->id,
        'name_ar' => 'صالة القهوة',
        'name_en' => 'Coffee Lounge',
    ], $fx['tenantHeaders'])->assertStatus(201)->json('data.dining_area.id');

    $tableId = $this->postJson('/api/v1/tenant/pos/tables', [
        'dining_area_id' => $areaId,
        'code' => 'C-01',
        'name_ar' => 'طاولة 1',
    ], $fx['tenantHeaders'])->assertStatus(201)->json('data.table.id');

    $regId = $this->postJson('/api/v1/tenant/pos/registers', [
        'branch_id' => $fx['branch']->id,
        'code' => 'CAFE-01',
        'name_ar' => 'كاشير المقهى',
        'mode' => 'fnb',
        'cash_treasury_account_id' => $fx['cashTreasury']->id,
    ], $fx['tenantHeaders'])->assertStatus(201)->json('data.register.id');

    $sessionId = $this->postJson('/api/v1/tenant/pos/sessions/open', [
        'register_id' => $regId,
        'opening_cash' => '200.00',
    ], $fx['tenantHeaders'])->assertStatus(201)->json('data.session.id');

    $this->postJson('/api/v1/tenant/pos/orders', [
        'session_id' => $sessionId,
        'service_type' => 'dine_in',
        'table_id' => $tableId,
        'lines' => [
            ['item_id' => $itemId, 'quantity' => '2', 'unit_price' => '20.00', 'tax_rate' => '15', 'kitchen_station' => 'barista'],
        ],
        'payments' => [
            ['method' => 'cash', 'amount' => '46.00', 'tendered_amount' => '50.00'],
        ],
    ], $fx['tenantHeaders'])->assertStatus(201);

    // KDS & POS Dashboard Summary both succeed!
    $this->getJson('/api/v1/tenant/pos/kds/tickets', $fx['tenantHeaders'])
        ->assertOk()
        ->assertJsonCount(1, 'data.tickets');

    $this->getJson('/api/v1/tenant/pos/dashboard-summary', $fx['tenantHeaders'])
        ->assertOk()
        ->assertJsonPath('data.today_orders_count', 1)
        ->assertJsonPath('data.today_sales', '46.0000')
        ->assertJsonPath('data.open_sessions_count', 1)
        ->assertJsonPath('data.fnb_enabled', true);

    // Close Z-Report -> silent background double-entry journal STILL posts cleanly despite accounting_suite = false!
    $closingJournalId = $this->postJson("/api/v1/tenant/pos/sessions/{$sessionId}/close", [
        'counted_cash' => '246.00',
    ], $fx['tenantHeaders'])
        ->assertOk()
        ->assertJsonPath('data.session.status', 'closed')
        ->json('data.session.closing_journal_entry_id');

    expect($closingJournalId)->not->toBeNull();
    $journal = app(TenantContext::class)->runForTenant(
        $fx['tenant'],
        static fn () => JournalEntry::query()->find($closingJournalId)
    );
    expect($journal)->not->toBeNull();
    expect($journal->status)->toBe('posted');
    expect(bccomp((string) $journal->total_debit, (string) $journal->total_credit, 4))->toBe(0);
});

it('customizes a tenant to pos_retail_only (blocks F&B tables/KDS) and enforces per-tenant quota_overrides independently of the plan', function (): void {
    $fx1 = setupModularCustomizationFixture('retail-only-1', planMaxRegisters: 1);

    // 1. Apply `pos_retail_only` preset
    $this->putJson("/api/v1/super-admin/tenants/{$fx1['tenant']->id}/customization", [
        'deployment_preset' => 'pos_retail_only',
        'apply_preset_defaults' => true,
    ], $fx1['superAdminHeaders'])
        ->assertOk()
        ->assertJsonPath('data.is_pos_only', true)
        ->assertJsonPath('data.effective_features.pos_retail', true)
        ->assertJsonPath('data.effective_features.pos_fnb', false);

    // Retail register succeeds, F&B tables & KDS return 403!
    $this->postJson('/api/v1/tenant/pos/registers', [
        'branch_id' => $fx1['branch']->id,
        'code' => 'RET-01',
        'name_ar' => 'كاشير التجزئة 1',
        'mode' => 'retail',
        'cash_treasury_account_id' => $fx1['cashTreasury']->id,
    ], $fx1['tenantHeaders'])->assertStatus(201);

    $this->getJson('/api/v1/tenant/pos/tables', $fx1['tenantHeaders'])->assertStatus(403);
    $this->getJson('/api/v1/tenant/pos/kds/tickets', $fx1['tenantHeaders'])->assertStatus(403);

    // 2. Plan cap is max_registers = 1 -> second register blocked (422)
    $this->postJson('/api/v1/tenant/pos/registers', [
        'branch_id' => $fx1['branch']->id,
        'code' => 'RET-02',
        'name_ar' => 'كاشير التجزئة 2',
        'mode' => 'retail',
        'cash_treasury_account_id' => $fx1['cashTreasury']->id,
    ], $fx1['tenantHeaders'])->assertStatus(422);

    // 3. Super Admin overrides `max_registers = 3` for Tenant 1 ONLY without modifying the Plan
    $this->putJson("/api/v1/super-admin/tenants/{$fx1['tenant']->id}/customization", [
        'deployment_preset' => 'pos_retail_only',
        'quota_overrides' => ['max_registers' => 3],
    ], $fx1['superAdminHeaders'])
        ->assertOk()
        ->assertJsonPath('data.effective_quotas.max_registers', 3);

    // Now Tenant 1 can create register 2!
    $this->postJson('/api/v1/tenant/pos/registers', [
        'branch_id' => $fx1['branch']->id,
        'code' => 'RET-02',
        'name_ar' => 'كاشير التجزئة 2',
        'mode' => 'retail',
        'cash_treasury_account_id' => $fx1['cashTreasury']->id,
    ], $fx1['tenantHeaders'])->assertStatus(201);

    // 4. Verify a second tenant on the EXACT SAME Plan is STILL capped at 1 register!
    $tenant2 = Tenant::query()->create([
        'name' => 'Peer Tenant On Same Plan',
        'slug' => 'peer-same-plan',
        'status' => Tenant::STATUS_ACTIVE,
        'plan_id' => $fx1['plan']->id,
        'locale' => 'ar',
        'currency' => 'SAR',
        'features' => $fx1['plan']->features,
    ]);

    $peer = app(TenantContext::class)->runForTenant($tenant2, static function () use ($tenant2): array {
        $u = User::query()->create([
            'name' => 'Peer Owner',
            'email' => 'owner@peer.local',
            'password' => 'Password123!',
            'is_active' => true,
        ]);
        $u->forceFill(['email_verified_at' => now()])->save();
        app(TenantRbacService::class)->provisionDefaultsForCurrentTenant($tenant2, $u);
        app(AccountingBootstrapService::class)->initializeForTenant($tenant2, 'retail_pos');
        $br = Branch::query()->orderByDesc('is_main')->firstOrFail();
        $tr = TreasuryAccount::query()->where('type', 'cash')->firstOrFail();
        PosRegister::query()->create([
            'branch_id' => $br->id,
            'code' => 'PEER-1',
            'name_ar' => 'كاشير 1',
            'name_en' => 'Peer Register 1',
            'mode' => 'retail',
            'cash_treasury_account_id' => $tr->id,
        ]);

        return [
            'branch' => $br,
            'treasury' => $tr,
            'headers' => [
                'Authorization' => 'Bearer '.$u->createToken('peer', ["tenant:{$tenant2->id}"])->plainTextToken,
                'X-Tenant-Slug' => $tenant2->slug,
                'Accept' => 'application/json',
            ],
        ];
    });

    $this->postJson('/api/v1/tenant/pos/registers', [
        'branch_id' => $peer['branch']->id,
        'code' => 'PEER-2',
        'name_ar' => 'كاشير 2',
        'mode' => 'retail',
        'cash_treasury_account_id' => $peer['treasury']->id,
    ], $peer['headers'])->assertStatus(422);
});
