<?php

use App\Core\Tenancy\TenantContext;
use App\Models\Account;
use App\Models\AccountingPeriod;
use App\Models\CompanyPartner;
use App\Models\JournalEntry;
use App\Models\Plan;
use App\Models\Tenant;
use App\Models\TenantRole;
use App\Models\TreasuryAccount;
use App\Models\User;
use App\Services\Accounting\AccountingBootstrapService;
use App\Services\Accounting\ChartOfAccountsTemplateService;
use App\Services\Accounting\JournalEngineService;
use App\Services\Accounting\PartnerCurrentAccountService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Support\Facades\DB;

it('enforces Fail-Closed PostgreSQL RLS across all 8 accounting tables and blocks cross-tenant API access', function (): void {
    $context = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);
    $bootstrap = app(AccountingBootstrapService::class);
    $partnerService = app(PartnerCurrentAccountService::class);
    $journalEngine = app(JournalEngineService::class);
    $today = now()->toDateString();

    $tenantA = Tenant::query()->create([
        'name' => 'Acct Alpha',
        'slug' => 'acct-rls-alpha',
        'status' => Tenant::STATUS_ACTIVE,
        'features' => array_merge(Plan::DEFAULT_FEATURES, ['accounting_core' => true]),
    ]);
    $tenantB = Tenant::query()->create([
        'name' => 'Acct Beta',
        'slug' => 'acct-rls-beta',
        'status' => Tenant::STATUS_ACTIVE,
        'features' => array_merge(Plan::DEFAULT_FEATURES, ['accounting_core' => true]),
    ]);

    $dataA = $context->runForTenant($tenantA, static function () use ($rbac, $bootstrap, $partnerService, $journalEngine, $tenantA, $today): array {
        $owner = User::query()->create(['name' => 'Alpha Owner', 'email' => 'owner@alpha-acct.test', 'password' => 'Password123!']);
        $rbac->provisionDefaultsForCurrentTenant($tenantA, $owner);
        $bootstrap->initializeForTenant($tenantA, ChartOfAccountsTemplateService::TEMPLATE_SERVICES);

        $partner = $partnerService->createPartner([
            'name_ar' => 'شريك ألفا',
            'name_en' => 'Alpha Partner',
            'ownership_percentage' => '100.0000',
        ], $owner);

        $cash = Account::query()->where('code', '1111')->firstOrFail();
        $rev = Account::query()->where('code', '4101')->firstOrFail();
        $journal = $journalEngine->createAndPost([
            'entry_date' => $today,
            'description' => 'Alpha secret journal',
            'lines' => [
                ['account_id' => $cash->id, 'debit' => '7777.0000', 'credit' => '0.0000'],
                ['account_id' => $rev->id, 'debit' => '0.0000', 'credit' => '7777.0000'],
            ],
        ], $owner);

        return [
            'owner' => $owner,
            'account' => $cash,
            'partner' => $partner,
            'journal' => $journal,
            'period' => AccountingPeriod::query()->firstOrFail(),
            'treasury' => TreasuryAccount::query()->firstOrFail(),
        ];
    });

    $ownerB = $context->runForTenant($tenantB, static function () use ($rbac, $bootstrap, $tenantB): User {
        $owner = User::query()->create(['name' => 'Beta Owner', 'email' => 'owner@beta-acct.test', 'password' => 'Password123!']);
        $rbac->provisionDefaultsForCurrentTenant($tenantB, $owner);
        $bootstrap->initializeForTenant($tenantB, ChartOfAccountsTemplateService::TEMPLATE_SERVICES);

        return $owner;
    });

    // 1. Under Tenant B context, raw SQL on all 8 accounting tables MUST return zero rows belonging to Tenant A
    $context->setTenant($tenantB);
    $tables = [
        'fiscal_years',
        'accounting_periods',
        'accounts',
        'tax_rates',
        'treasury_accounts',
        'company_partners',
        'journal_entries',
        'journal_entry_lines',
    ];

    foreach ($tables as $table) {
        $leaked = DB::connection('pgsql')->select("SELECT id FROM {$table} WHERE tenant_id = ?", [$tenantA->id]);
        expect($leaked)->toHaveCount(0);
    }

    expect(DB::connection('pgsql')->select('SELECT id FROM company_partners'))->toHaveCount(0)
        ->and(DB::connection('pgsql')->select('SELECT id FROM journal_entries'))->toHaveCount(0)
        ->and(DB::connection('pgsql')->select('SELECT id FROM journal_entry_lines'))->toHaveCount(0);

    // 2. Fail-Closed: cleared context MUST return 0 rows across all 8 accounting tables
    $context->clear();
    foreach ($tables as $table) {
        expect(DB::connection('pgsql')->select("SELECT id FROM {$table}"))->toHaveCount(0);
    }

    // 3. Cross-tenant API calls from Tenant B targeting Tenant A IDs MUST return 404
    $headersB = [
        'X-Tenant-Slug' => 'acct-rls-beta',
        'Authorization' => 'Bearer '.$ownerB->createToken('b', ['guard:tenant', 'tenant:'.$tenantB->id])->plainTextToken,
    ];

    $this->getJson("/api/v1/tenant/accounting/journals/{$dataA['journal']->id}", $headersB)->assertNotFound();
    $this->getJson("/api/v1/tenant/accounting/accounts/{$dataA['account']->id}/ledger", $headersB)->assertNotFound();
    $this->postJson("/api/v1/tenant/accounting/periods/{$dataA['period']->id}/lock", [], $headersB)->assertNotFound();
    $this->putJson("/api/v1/tenant/accounting/partners/{$dataA['partner']->id}", ['name_ar' => 'Hack'], $headersB)->assertNotFound();
    $this->putJson("/api/v1/tenant/accounting/treasury/{$dataA['treasury']->id}", ['name_ar' => 'Hack'], $headersB)->assertNotFound();
});

it('enforces RBAC permissions (denies cashier) and accounting_core feature flag gating', function (): void {
    $context = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);
    $bootstrap = app(AccountingBootstrapService::class);

    // 1. Cashier gets 403 on all accounting endpoints
    $tenant = Tenant::query()->create([
        'name' => 'RBAC Acct Co',
        'slug' => 'rbac-acct-co',
        'status' => Tenant::STATUS_ACTIVE,
        'features' => array_merge(Plan::DEFAULT_FEATURES, ['accounting_core' => true]),
    ]);

    $cashier = $context->runForTenant($tenant, static function () use ($rbac, $bootstrap, $tenant): User {
        $owner = User::query()->create(['name' => 'Owner', 'email' => 'o@rbac-acct.test', 'password' => 'Password123!']);
        $rbac->provisionDefaultsForCurrentTenant($tenant, $owner);
        $bootstrap->initializeForTenant($tenant);

        $cashierUser = User::query()->create(['name' => 'Cashier', 'email' => 'c@rbac-acct.test', 'password' => 'Password123!']);
        $cashierRole = TenantRole::query()->where('code', 'cashier')->firstOrFail();
        $rbac->syncUserRoles($tenant, $cashierUser, [$cashierRole->id]);

        return $cashierUser;
    });

    $cashierHeaders = [
        'X-Tenant-Slug' => 'rbac-acct-co',
        'Authorization' => 'Bearer '.$cashier->createToken('c', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken,
    ];

    $this->getJson('/api/v1/tenant/accounting/overview', $cashierHeaders)->assertForbidden();
    $this->getJson('/api/v1/tenant/accounting/accounts', $cashierHeaders)->assertForbidden();
    $this->getJson('/api/v1/tenant/accounting/journals', $cashierHeaders)->assertForbidden();
    $this->getJson('/api/v1/tenant/accounting/treasury', $cashierHeaders)->assertForbidden();
    $this->getJson('/api/v1/tenant/accounting/partners', $cashierHeaders)->assertForbidden();
    $this->getJson('/api/v1/tenant/accounting/periods', $cashierHeaders)->assertForbidden();

    // 2. Feature flag `accounting_core = false` returns 403 even for Company Owner
    $disabledTenant = Tenant::query()->create([
        'name' => 'No Acct Co',
        'slug' => 'no-acct-co',
        'status' => Tenant::STATUS_ACTIVE,
        'features' => ['accounting_core' => false, 'internal_chat' => true],
    ]);

    $disabledOwner = $context->runForTenant($disabledTenant, static function () use ($rbac, $disabledTenant): User {
        $owner = User::query()->create(['name' => 'Owner', 'email' => 'o@no-acct.test', 'password' => 'Password123!']);
        $rbac->provisionDefaultsForCurrentTenant($disabledTenant, $owner);

        return $owner;
    });

    $disabledHeaders = [
        'X-Tenant-Slug' => 'no-acct-co',
        'Authorization' => 'Bearer '.$disabledOwner->createToken('o', ['guard:tenant', 'tenant:'.$disabledTenant->id])->plainTextToken,
    ];

    $this->getJson('/api/v1/tenant/accounting/overview', $disabledHeaders)->assertForbidden();
    $this->getJson('/api/v1/tenant/accounting/accounts', $disabledHeaders)->assertForbidden();
});
