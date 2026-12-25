<?php

use App\Core\Tenancy\TenantContext;
use App\Models\Account;
use App\Models\AccountingPeriod;
use App\Models\JournalEntry;
use App\Models\JournalEntryLine;
use App\Models\Plan;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\TreasuryAccount;
use App\Models\User;
use App\Services\Accounting\AccountingBootstrapService;
use App\Services\Accounting\AccountingMetricsService;
use App\Services\Accounting\ChartOfAccountsTemplateService;
use App\Services\Accounting\JournalEngineService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

function createAccountingTenantFixture(string $slug = 'acct-core'): array
{
    $context = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);
    $bootstrap = app(AccountingBootstrapService::class);

    $tenant = Tenant::query()->create([
        'name' => 'Accounting Core Test Co',
        'slug' => $slug,
        'status' => Tenant::STATUS_ACTIVE,
        'currency' => 'SAR',
        'features' => array_merge(Plan::DEFAULT_FEATURES, ['accounting_core' => true]),
    ]);

    $owner = $context->runForTenant($tenant, static function () use ($rbac, $bootstrap, $tenant): User {
        $user = User::query()->create([
            'name' => 'Owner Accountant',
            'email' => "owner@{$tenant->slug}.test",
            'password' => 'Password123!',
        ]);
        $rbac->provisionDefaultsForCurrentTenant($tenant, $user);
        $bootstrap->initializeForTenant($tenant, ChartOfAccountsTemplateService::TEMPLATE_SERVICES);

        return $user;
    });

    $token = $owner->createToken('owner', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken;
    $headers = ['X-Tenant-Slug' => $slug, 'Authorization' => 'Bearer '.$token];

    return compact('tenant', 'owner', 'headers', 'context');
}

it('bootstraps all 3 sector COA templates idempotently alongside fiscal periods, GCC tax rates, and default treasury', function (): void {
    ['tenant' => $tenant, 'headers' => $headers, 'context' => $context] = createAccountingTenantFixture('coa-templates');

    // Initial services_startup template seeded 12 open periods, 5 GCC tax rates, and default cash treasury
    $context->setTenant($tenant);
    $initialCount = Account::query()->count();
    expect($initialCount)->toBeGreaterThanOrEqual(30)
        ->and(AccountingPeriod::query()->count())->toBe(12)
        ->and(TaxRate::query()->count())->toBe(5)
        ->and(TaxRate::query()->where('code', 'VAT15')->value('zatca_code'))->toBe('S')
        ->and(TreasuryAccount::query()->count())->toBe(1);

    // Re-applying services_startup is strictly idempotent (0 duplicates)
    $this->postJson('/api/v1/tenant/accounting/accounts/apply-template', [
        'template' => 'services_startup',
    ], $headers)
        ->assertOk()
        ->assertJsonPath('data.created', 0)
        ->assertJsonPath('data.total', $initialCount);

    // Applying retail_pos adds retail-specific accounts without touching existing ones
    $retailRes = $this->postJson('/api/v1/tenant/accounting/accounts/apply-template', [
        'template' => 'retail_pos',
    ], $headers)->assertOk();
    expect($retailRes->json('data.created'))->toBeGreaterThan(0);

    // Applying fnb_restaurant adds F&B accounts, and repeating adds 0
    $fnbFirst = $this->postJson('/api/v1/tenant/accounting/accounts/apply-template', [
        'template' => 'fnb_restaurant',
    ], $headers)->assertOk();
    expect($fnbFirst->json('data.created'))->toBeGreaterThan(0);

    $this->postJson('/api/v1/tenant/accounting/accounts/apply-template', [
        'template' => 'fnb_restaurant',
    ], $headers)
        ->assertOk()
        ->assertJsonPath('data.created', 0);
});

it('enforces double-entry balance, non-group posting, immutability, reversal, period locking, and idempotency at both API and PostgreSQL trigger layers', function (): void {
    ['tenant' => $tenant, 'owner' => $owner, 'headers' => $headers, 'context' => $context] = createAccountingTenantFixture('ledger-integrity');
    $today = now()->toDateString();

    $context->setTenant($tenant);
    $cashAcc = Account::query()->where('code', '1111')->firstOrFail();
    $revAcc = Account::query()->where('code', '4101')->firstOrFail();
    $groupAcc = Account::query()->where('code', '1000')->firstOrFail();
    $currentPeriod = AccountingPeriod::query()
        ->whereDate('start_date', '<=', $today)
        ->whereDate('end_date', '>=', $today)
        ->firstOrFail();

    // 1. API rejects unbalanced journal entry
    $this->postJson('/api/v1/tenant/accounting/journals', [
        'entry_date' => $today,
        'description' => 'Unbalanced attempt',
        'lines' => [
            ['account_id' => $cashAcc->id, 'debit' => '500.0000', 'credit' => '0.0000'],
            ['account_id' => $revAcc->id, 'debit' => '0.0000', 'credit' => '400.0000'],
        ],
    ], $headers)->assertStatus(422);

    // 2. Direct PostgreSQL Trigger blocks unbalanced posting even when bypassing Laravel services
    $context->setTenant($tenant);
    $unbalancedDraft = JournalEntry::query()->create([
        'entry_number' => 'DRAFT-RAW-UNBAL',
        'entry_date' => $today,
        'period_id' => $currentPeriod->id,
        'source_type' => 'manual',
        'status' => 'draft',
        'description' => 'Raw unbalanced test',
        'total_debit' => '500.0000',
        'total_credit' => '400.0000',
    ]);
    JournalEntryLine::query()->create([
        'journal_entry_id' => $unbalancedDraft->id,
        'line_number' => 1,
        'account_id' => $cashAcc->id,
        'debit' => '500.0000',
        'credit' => '0.0000',
        'base_debit' => '500.0000',
        'base_credit' => '0.0000',
    ]);
    JournalEntryLine::query()->create([
        'journal_entry_id' => $unbalancedDraft->id,
        'line_number' => 2,
        'account_id' => $revAcc->id,
        'debit' => '0.0000',
        'credit' => '400.0000',
        'base_debit' => '0.0000',
        'base_credit' => '400.0000',
    ]);

    expect(fn () => DB::connection('pgsql')->update(
        "UPDATE journal_entries SET status = 'posted' WHERE id = ?",
        [$unbalancedDraft->id]
    ))->toThrow(QueryException::class, 'journal entry is not balanced');

    // 3. Direct PostgreSQL Trigger blocks posting to a group account (`is_group = true`)
    $groupDraft = JournalEntry::query()->create([
        'entry_number' => 'DRAFT-RAW-GROUP',
        'entry_date' => $today,
        'period_id' => $currentPeriod->id,
        'source_type' => 'manual',
        'status' => 'draft',
        'description' => 'Raw group account test',
        'total_debit' => '100.0000',
        'total_credit' => '100.0000',
    ]);
    JournalEntryLine::query()->create([
        'journal_entry_id' => $groupDraft->id,
        'line_number' => 1,
        'account_id' => $groupAcc->id,
        'debit' => '100.0000',
        'credit' => '0.0000',
        'base_debit' => '100.0000',
        'base_credit' => '0.0000',
    ]);
    JournalEntryLine::query()->create([
        'journal_entry_id' => $groupDraft->id,
        'line_number' => 2,
        'account_id' => $revAcc->id,
        'debit' => '0.0000',
        'credit' => '100.0000',
        'base_debit' => '0.0000',
        'base_credit' => '100.0000',
    ]);

    expect(fn () => DB::connection('pgsql')->update(
        "UPDATE journal_entries SET status = 'posted' WHERE id = ?",
        [$groupDraft->id]
    ))->toThrow(QueryException::class, 'cannot post to group account');

    // Clean raw drafts
    $unbalancedDraft->delete();
    $groupDraft->delete();

    // 4. Create draft via API & post it
    $draftRes = $this->postJson('/api/v1/tenant/accounting/journals', [
        'entry_date' => $today,
        'description' => 'Consulting revenue receipt',
        'lines' => [
            ['account_id' => $cashAcc->id, 'debit' => '2500.5000', 'credit' => '0.0000'],
            ['account_id' => $revAcc->id, 'debit' => '0.0000', 'credit' => '2500.5000'],
        ],
    ], $headers)->assertCreated();

    $journalId = $draftRes->json('data.journal.id');

    $postRes = $this->postJson("/api/v1/tenant/accounting/journals/{$journalId}/post", [], $headers)
        ->assertOk()
        ->assertJsonPath('data.journal.status', 'posted')
        ->assertJsonPath('data.journal.total_debit', '2500.5000');

    expect($postRes->json('data.journal.entry_number'))->toStartWith('JE-');

    // 5. Immutability Trigger on posted journal entry AND its lines
    $context->setTenant($tenant);
    expect(fn () => DB::connection('pgsql')->update(
        "UPDATE journal_entries SET description = 'Tampered' WHERE id = ?",
        [$journalId]
    ))->toThrow(QueryException::class, 'posted journal entries are immutable');

    expect(fn () => DB::connection('pgsql')->delete(
        'DELETE FROM journal_entries WHERE id = ?',
        [$journalId]
    ))->toThrow(QueryException::class, 'posted journal entries cannot be deleted');

    expect(fn () => DB::connection('pgsql')->update(
        'UPDATE journal_entry_lines SET base_debit = 9999 WHERE journal_entry_id = ?',
        [$journalId]
    ))->toThrow(QueryException::class, 'lines of posted journal entries are immutable');

    expect(fn () => DB::connection('pgsql')->delete(
        'DELETE FROM journal_entry_lines WHERE journal_entry_id = ?',
        [$journalId]
    ))->toThrow(QueryException::class, 'lines of posted journal entries are immutable');

    // 6. Reversal creates mirror posted entry and nets affected accounts back to 0.0000
    $revRes = $this->postJson("/api/v1/tenant/accounting/journals/{$journalId}/reverse", [
        'reversal_date' => $today,
        'reason' => 'Duplicate entry correction',
    ], $headers)->assertCreated();

    $reversalId = $revRes->json('data.reversal_journal.id');
    expect($revRes->json('data.original_journal.status'))->toBe('reversed')
        ->and($revRes->json('data.original_journal.reversal_entry_id'))->toBe($reversalId)
        ->and($revRes->json('data.reversal_journal.reversed_entry_id'))->toBe($journalId);

    // Cash account ledger closing balance MUST be exactly 0.0000 after reversal
    $this->getJson("/api/v1/tenant/accounting/accounts/{$cashAcc->id}/ledger", $headers)
        ->assertOk()
        ->assertJsonPath('data.closing_balance', '0.0000');

    // DocumentChatter works on journal_entry
    $this->postJson("/api/v1/tenant/chatter/journal_entry/{$journalId}", [
        'body' => 'Attached CFO approval note for reversal.',
    ], $headers)->assertCreated();
    $this->getJson("/api/v1/tenant/chatter/journal_entry/{$journalId}", $headers)
        ->assertOk()
        ->assertJsonPath('data.entries.0.body', 'Attached CFO approval note for reversal.');

    // 7. Period Locking blocks posting in both API and PostgreSQL Trigger, then unlock restores posting
    $this->postJson("/api/v1/tenant/accounting/periods/{$currentPeriod->id}/lock", [], $headers)
        ->assertOk()
        ->assertJsonPath('data.period.status', 'locked');

    $this->postJson('/api/v1/tenant/accounting/journals', [
        'entry_date' => $today,
        'description' => 'Blocked inside locked period',
        'post_immediately' => true,
        'lines' => [
            ['account_id' => $cashAcc->id, 'debit' => '100.0000', 'credit' => '0.0000'],
            ['account_id' => $revAcc->id, 'debit' => '0.0000', 'credit' => '100.0000'],
        ],
    ], $headers)->assertStatus(422);

    // Raw DB trigger also blocks posting into a locked period
    $context->setTenant($tenant);
    $lockedDraft = JournalEntry::query()->create([
        'entry_number' => 'DRAFT-LOCKED-TEST',
        'entry_date' => $today,
        'period_id' => $currentPeriod->id,
        'source_type' => 'manual',
        'status' => 'draft',
        'description' => 'Locked period trigger test',
        'total_debit' => '50.0000',
        'total_credit' => '50.0000',
    ]);
    JournalEntryLine::query()->create([
        'journal_entry_id' => $lockedDraft->id,
        'line_number' => 1,
        'account_id' => $cashAcc->id,
        'debit' => '50.0000',
        'credit' => '0.0000',
        'base_debit' => '50.0000',
        'base_credit' => '0.0000',
    ]);
    JournalEntryLine::query()->create([
        'journal_entry_id' => $lockedDraft->id,
        'line_number' => 2,
        'account_id' => $revAcc->id,
        'debit' => '0.0000',
        'credit' => '50.0000',
        'base_debit' => '0.0000',
        'base_credit' => '50.0000',
    ]);
    expect(fn () => DB::connection('pgsql')->update(
        "UPDATE journal_entries SET status = 'posted' WHERE id = ?",
        [$lockedDraft->id]
    ))->toThrow(QueryException::class, 'accounting period is locked or date mismatch');
    $lockedDraft->delete();

    // Unlock period restores posting
    $this->postJson("/api/v1/tenant/accounting/periods/{$currentPeriod->id}/unlock", [], $headers)
        ->assertOk()
        ->assertJsonPath('data.period.status', 'open');

    // 8. Idempotency Key prevents duplicate journal entries
    $idemKey = 'idem-journal-2026-001';
    $context->setTenant($tenant);
    /** @var JournalEngineService $engine */
    $engine = app(JournalEngineService::class);

    $first = $engine->createAndPost([
        'entry_date' => $today,
        'description' => 'Idempotent entry',
        'idempotency_key' => $idemKey,
        'lines' => [
            ['account_id' => $cashAcc->id, 'debit' => '300.0000', 'credit' => '0.0000'],
            ['account_id' => $revAcc->id, 'debit' => '0.0000', 'credit' => '300.0000'],
        ],
    ], $owner);

    $second = $engine->createAndPost([
        'entry_date' => $today,
        'description' => 'Idempotent entry retry',
        'idempotency_key' => $idemKey,
        'lines' => [
            ['account_id' => $cashAcc->id, 'debit' => '300.0000', 'credit' => '0.0000'],
            ['account_id' => $revAcc->id, 'debit' => '0.0000', 'credit' => '300.0000'],
        ],
    ], $owner);

    expect($second->id)->toBe($first->id)
        ->and($second->entry_number)->toBe($first->entry_number)
        ->and(JournalEntry::query()->where('idempotency_key', $idemKey)->count())->toBe(1);
});

it('computes exact NUMERIC(18,4) treasury transfers, partner current accounts, trial balance, liquidity/burn/runway metrics, and Redis cache invalidation', function (): void {
    ['tenant' => $tenant, 'headers' => $headers, 'context' => $context] = createAccountingTenantFixture('metrics-flow');
    $today = now()->toDateString();

    $context->setTenant($tenant);
    $mainCash = TreasuryAccount::query()->where('type', 'cash')->firstOrFail();
    $rentAcc = Account::query()->where('code', '5202')->firstOrFail();

    // 1. Create Bank Treasury with 50,000.0000 opening balance
    $bankRes = $this->postJson('/api/v1/tenant/accounting/treasury', [
        'type' => 'bank',
        'name_ar' => 'مصرف الراجحي',
        'name_en' => 'Al Rajhi Bank',
        'bank_name' => 'Al Rajhi',
        'iban' => 'SA1180000000608010167519',
        'opening_balance' => '50000.0000',
        'opening_date' => $today,
    ], $headers)->assertCreated();
    $bankId = $bankRes->json('data.treasury.id');
    $bankAccountId = $bankRes->json('data.treasury.account_id');

    // 2. Internal Treasury Transfer (10,000.2550 from Bank -> Main Cash)
    $this->postJson('/api/v1/tenant/accounting/treasury/transfer', [
        'from_treasury_id' => $bankId,
        'to_treasury_id' => $mainCash->id,
        'amount' => '10000.2550',
        'entry_date' => $today,
        'description' => 'Cash float replenishment',
    ], $headers)->assertCreated();

    // 3. Create Partner (auto sub-account under 2131), post contribution (+20,000.5000) & withdrawal (-5,000.1250)
    $partnerRes = $this->postJson('/api/v1/tenant/accounting/partners', [
        'name_ar' => 'فهد المؤسس',
        'name_en' => 'Fahad Founder',
        'ownership_percentage' => '55.0000',
    ], $headers)->assertCreated();
    $partnerId = $partnerRes->json('data.partner.id');
    expect($partnerRes->json('data.partner.current_account.code'))->toStartWith('2131');

    $this->postJson("/api/v1/tenant/accounting/partners/{$partnerId}/movements", [
        'direction' => 'contribution',
        'treasury_account_id' => $bankId,
        'amount' => '20000.5000',
        'entry_date' => $today,
        'description' => 'Bridge funding from founder',
    ], $headers)
        ->assertCreated()
        ->assertJsonPath('data.net_balance', '20000.5000');

    $this->postJson("/api/v1/tenant/accounting/partners/{$partnerId}/movements", [
        'direction' => 'withdrawal',
        'treasury_account_id' => $bankId,
        'amount' => '5000.1250',
        'entry_date' => $today,
        'description' => 'Partial partner repayment',
    ], $headers)
        ->assertCreated()
        ->assertJsonPath('data.net_balance', '15000.3750');

    // 4. Record Operating Expense of 15,000.0000 paid from Bank
    $this->postJson('/api/v1/tenant/accounting/journals', [
        'entry_date' => $today,
        'description' => 'Monthly office rent',
        'post_immediately' => true,
        'lines' => [
            ['account_id' => $rentAcc->id, 'debit' => '15000.0000', 'credit' => '0.0000'],
            ['account_id' => $bankAccountId, 'debit' => '0.0000', 'credit' => '15000.0000'],
        ],
    ], $headers)->assertCreated();

    // 5. Overview metrics:
    // Liquidity = 50000 + 20000.5000 - 5000.1250 - 15000.0000 = 50000.3750
    // Burn Rate = 15000.0000; Runway = 50000.3750 / 15000 = 3.33 months
    // Partners Net = 15000.3750
    $metricsService = app(AccountingMetricsService::class);
    $overviewRes = $this->getJson('/api/v1/tenant/accounting/overview', $headers)
        ->assertOk()
        ->assertJsonPath('data.total_liquidity', '50000.3750')
        ->assertJsonPath('data.burn_rate', '15000.0000')
        ->assertJsonPath('data.runway_months', '3.33')
        ->assertJsonPath('data.partners_net_balance', '15000.3750')
        ->assertJsonPath('data.ledger_balanced', true);

    expect(Cache::has($metricsService->cacheKey($tenant->id)))->toBeTrue();

    // Posting another entry immediately invalidates Redis metrics cache
    $this->postJson('/api/v1/tenant/accounting/journals', [
        'entry_date' => $today,
        'description' => 'Small utility expense',
        'post_immediately' => true,
        'lines' => [
            ['account_id' => $rentAcc->id, 'debit' => '100.0000', 'credit' => '0.0000'],
            ['account_id' => $bankAccountId, 'debit' => '0.0000', 'credit' => '100.0000'],
        ],
    ], $headers)->assertCreated();

    expect(Cache::has($metricsService->cacheKey($tenant->id)))->toBeFalse();

    // 6. Trial Balance MUST be 100% balanced at NUMERIC(18,4) precision
    $tbRes = $this->getJson('/api/v1/tenant/accounting/trial-balance', $headers)
        ->assertOk()
        ->assertJsonPath('data.is_balanced', true);

    expect($tbRes->json('data.totals.total_debit'))->toBe($tbRes->json('data.totals.total_credit'))
        ->and($tbRes->json('data.totals.debit_balance'))->toBe($tbRes->json('data.totals.credit_balance'));

    // Partner Chatter works
    $this->postJson("/api/v1/tenant/chatter/company_partner/{$partnerId}", [
        'body' => 'Partner loan agreement signed.',
    ], $headers)->assertCreated();
});
