<?php

use App\Core\Tenancy\TenantContext;
use App\Models\Account;
use App\Models\Contact;
use App\Models\Expense;
use App\Models\Invoice;
use App\Models\JournalEntry;
use App\Models\Plan;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\TreasuryAccount;
use App\Models\User;
use App\Services\Accounting\AccountingBootstrapService;
use App\Services\Accounting\ChartOfAccountsTemplateService;
use App\Services\Accounting\PartnerCurrentAccountService;
use App\Services\Operations\ZatcaQrService;
use App\Services\TenantHub\TenantRbacService;
use Carbon\CarbonImmutable;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

function createOperationsTenant(string $slug, bool $inventoryEnabled = true): array
{
    $context = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);
    $bootstrap = app(AccountingBootstrapService::class);

    $tenant = Tenant::query()->create([
        'name' => 'شركة العمليات التجارية',
        'slug' => $slug,
        'status' => Tenant::STATUS_ACTIVE,
        'currency' => 'SAR',
        'settings' => [
            'name_ar' => 'شركة العمليات التجارية',
            'name_en' => 'Operations Trading Co.',
            'vat_number' => '310123456700003',
        ],
        'features' => array_merge(Plan::DEFAULT_FEATURES, [
            'accounting_core' => true,
            'inventory' => $inventoryEnabled,
        ]),
    ]);

    $owner = $context->runForTenant($tenant, static function () use ($rbac, $bootstrap, $tenant): User {
        $user = User::query()->create([
            'name' => 'مدير العمليات',
            'email' => "owner@{$tenant->slug}.test",
            'password' => 'Password123!',
        ]);
        $rbac->provisionDefaultsForCurrentTenant($tenant, $user);
        $bootstrap->initializeForTenant($tenant, ChartOfAccountsTemplateService::TEMPLATE_RETAIL);

        return $user;
    });

    $headers = [
        'X-Tenant-Slug' => $slug,
        'Authorization' => 'Bearer '.$owner->createToken('ops-test', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken,
    ];

    return [$tenant, $owner, $headers];
}

it('executes full catalog, quote-to-invoice, ZATCA ICV/PIH/TLV QR chain, inventory COGS, payments, credit notes, and balanced trial balance', function (): void {
    [$tenant, $owner, $headers] = createOperationsTenant('ops-full-cycle', true);
    $context = app(TenantContext::class);
    $today = now()->toDateString();

    $meta = $context->runForTenant($tenant, static fn (): array => [
        'vat15' => TaxRate::query()->where('code', 'VAT15')->firstOrFail(),
        'treasury' => TreasuryAccount::query()->firstOrFail(),
        'walk_in' => Contact::query()->where('code', 'WALK-IN')->first(),
    ]);

    // Walk-in customer automatically seeded by AccountingBootstrapService
    expect($meta['walk_in'])->not->toBeNull()
        ->and($meta['walk_in']->is_walk_in)->toBeTrue();

    // 1. Category + Modifier Group + Service Item + Tracked Product Item + Stock Adjustment
    $catRes = $this->postJson('/api/v1/tenant/operations/item-categories', [
        'code' => 'HW',
        'name_ar' => 'أجهزة ونقاط بيع',
        'name_en' => 'POS Hardware',
    ], $headers)->assertCreated();
    $catId = $catRes->json('data.category.id');

    $modRes = $this->postJson('/api/v1/tenant/operations/modifier-groups', [
        'name_ar' => 'الإضافات الاختيارية',
        'name_en' => 'Optional Add-ons',
        'selection_type' => 'multiple',
        'modifiers' => [
            ['name_ar' => 'حامل معدني', 'name_en' => 'Metal Stand', 'price_delta' => '75.0000'],
            ['name_ar' => 'بكرة ورق حراري', 'name_en' => 'Thermal Roll', 'price_delta' => '0.0000'],
        ],
    ], $headers)->assertCreated();
    $modGroupId = $modRes->json('data.modifier_group.id');

    $itemRes = $this->postJson('/api/v1/tenant/operations/items', [
        'category_id' => $catId,
        'type' => 'product',
        'sku' => 'POS-100',
        'barcode' => '6281234567890',
        'name_ar' => 'جهاز كاشير ذكي',
        'name_en' => 'Smart POS Terminal',
        'sale_price' => '1000.0000',
        'cost_price' => '500.0000',
        'tax_rate_id' => $meta['vat15']->id,
        'track_inventory' => true,
        'modifier_group_ids' => [$modGroupId],
    ], $headers)->assertCreated();
    $itemId = $itemRes->json('data.item.id');
    expect($itemRes->json('data.item.modifier_groups'))->toHaveCount(1);

    // Adjust stock +10
    $this->postJson("/api/v1/tenant/operations/items/{$itemId}/adjust-stock", [
        'movement_type' => 'manual_in',
        'quantity' => '10',
        'unit_cost' => '500',
        'notes' => 'Opening stock batch',
    ], $headers)
        ->assertCreated()
        ->assertJsonPath('data.item.current_stock', '10.0000');

    // 2. Create Customer & Quote -> Convert to B2B Invoice -> Post Invoice 1
    $custRes = $this->postJson('/api/v1/tenant/operations/contacts', [
        'type' => 'customer',
        'name_ar' => 'شركة النخبة التجارية',
        'name_en' => 'Al-Nokhbah Trading',
        'vat_number' => '310999888700003',
        'payment_terms_days' => 30,
    ], $headers)->assertCreated();
    $custId = $custRes->json('data.contact.id');

    $quoteRes = $this->postJson('/api/v1/tenant/operations/quotes', [
        'contact_id' => $custId,
        'issue_date' => $today,
        'expiry_date' => now()->addDays(14)->toDateString(),
        'lines' => [
            [
                'item_id' => $itemId,
                'description' => 'جهاز كاشير ذكي',
                'quantity' => '2',
                'unit_price' => '1000',
                'tax_rate_id' => $meta['vat15']->id,
            ],
        ],
    ], $headers)->assertCreated();
    $quoteId = $quoteRes->json('data.quote.id');
    expect($quoteRes->json('data.quote.total'))->toBe('2300.0000');

    $convertRes = $this->postJson("/api/v1/tenant/operations/quotes/{$quoteId}/convert", [
        'invoice_type' => 'b2b',
    ], $headers)->assertCreated();
    $inv1Id = $convertRes->json('data.invoice.id');
    expect($convertRes->json('data.quote.status'))->toBe('converted')
        ->and($convertRes->json('data.invoice.total'))->toBe('2300.0000');

    // Post Invoice 1 -> ZATCA ICV = 1, PIH = genesis, TLV QR, Journal + COGS + Stock deduction (10 -> 8)
    $post1Res = $this->postJson("/api/v1/tenant/operations/invoices/{$inv1Id}/post", [], $headers)->assertOk();
    $inv1 = $post1Res->json('data.invoice');
    $zatca = app(ZatcaQrService::class);

    expect($inv1['status'])->toBe('posted')
        ->and($inv1['zatca_icv'])->toBe(1)
        ->and($inv1['zatca_pih'])->toBe($zatca->genesisPreviousInvoiceHash())
        ->and($inv1['zatca_uuid'])->not->toBeEmpty()
        ->and($inv1['zatca_hash'])->not->toBeEmpty()
        ->and($inv1['zatca_decoded']['seller_name'])->toBe('شركة العمليات التجارية')
        ->and($inv1['zatca_decoded']['vat_number'])->toBe('310123456700003')
        ->and($inv1['zatca_decoded']['total_with_vat'])->toBe('2300.00')
        ->and($inv1['zatca_decoded']['vat_total'])->toBe('300.00')
        ->and($inv1['journal_entry']['status'])->toBe('posted')
        ->and($inv1['journal_entry']['total_debit'])->toBe('3300.0000') // 2300 AR + 1000 COGS
        ->and($inv1['journal_entry']['total_credit'])->toBe('3300.0000');

    // Stock deducted from 10 -> 8
    $this->getJson("/api/v1/tenant/operations/items/{$itemId}", $headers)
        ->assertOk()
        ->assertJsonPath('data.item.current_stock', '8.0000');

    // 3. Create & Post Invoice 2 -> Verify ICV = 2 and PIH chains to Invoice 1's zatca_hash
    $inv2Res = $this->postJson('/api/v1/tenant/operations/invoices', [
        'contact_id' => $custId,
        'invoice_type' => 'b2c',
        'issue_date' => $today,
        'post_immediately' => true,
        'lines' => [
            [
                'item_id' => $itemId,
                'description' => 'جهاز كاشير ذكي',
                'quantity' => '1',
                'unit_price' => '1000',
                'tax_rate_id' => $meta['vat15']->id,
            ],
        ],
    ], $headers)->assertCreated();
    $inv2 = $inv2Res->json('data.invoice');

    expect($inv2['zatca_icv'])->toBe(2)
        ->and($inv2['zatca_pih'])->toBe($inv1['zatca_hash'])
        ->and($inv2['total'])->toBe('1150.0000');

    // Stock now 7
    $this->getJson("/api/v1/tenant/operations/items/{$itemId}", $headers)
        ->assertJsonPath('data.item.current_stock', '7.0000');

    // 4. Partial Payment (1000) -> Overpayment Rejected (1500 -> 422) -> Final Payment (1300 -> paid)
    $this->postJson('/api/v1/tenant/operations/payments', [
        'direction' => 'inbound',
        'invoice_id' => $inv1Id,
        'treasury_account_id' => $meta['treasury']->id,
        'payment_method' => 'bank_transfer',
        'payment_date' => $today,
        'amount' => '1000',
        'idempotency_key' => 'pay-inv1-part1',
    ], $headers)
        ->assertCreated()
        ->assertJsonPath('data.payment.invoice.status', 'partially_paid')
        ->assertJsonPath('data.payment.invoice.balance_due', '1300.0000');

    $this->postJson('/api/v1/tenant/operations/payments', [
        'direction' => 'inbound',
        'invoice_id' => $inv1Id,
        'treasury_account_id' => $meta['treasury']->id,
        'payment_method' => 'cash',
        'payment_date' => $today,
        'amount' => '1500',
    ], $headers)->assertStatus(422);

    $this->postJson('/api/v1/tenant/operations/payments', [
        'direction' => 'inbound',
        'invoice_id' => $inv1Id,
        'treasury_account_id' => $meta['treasury']->id,
        'payment_method' => 'mada',
        'payment_date' => $today,
        'amount' => '1300',
    ], $headers)
        ->assertCreated()
        ->assertJsonPath('data.payment.invoice.status', 'paid')
        ->assertJsonPath('data.payment.invoice.balance_due', '0.0000');

    // 5. Issue & Post Full Credit Note against Invoice 2 -> ICV = 3, Stock restored (7 -> 8), Original credited
    $cnRes = $this->postJson("/api/v1/tenant/operations/invoices/{$inv2['id']}/credit-note", [
        'reason' => 'مرتجع مبيعات كامل',
        'post_immediately' => true,
    ], $headers)->assertCreated();
    $cn = $cnRes->json('data.credit_note');

    expect($cn['document_type'])->toBe('credit_note')
        ->and($cn['zatca_icv'])->toBe(3)
        ->and($cn['zatca_pih'])->toBe($inv2['zatca_hash'])
        ->and($cn['total'])->toBe('1150.0000');

    $this->getJson("/api/v1/tenant/operations/invoices/{$inv2['id']}", $headers)
        ->assertOk()
        ->assertJsonPath('data.invoice.status', 'credited')
        ->assertJsonPath('data.invoice.balance_due', '0.0000');

    $this->getJson("/api/v1/tenant/operations/items/{$itemId}", $headers)
        ->assertJsonPath('data.item.current_stock', '8.0000');

    // 6. Trial Balance MUST remain 100% balanced across all automated journals
    $this->getJson('/api/v1/tenant/accounting/trial-balance', $headers)
        ->assertOk()
        ->assertJsonPath('data.is_balanced', true);
});

it('posts expenses across all 3 payment sources (payable, treasury, partner pocket) with exact GL credits', function (): void {
    [$tenant, $owner, $headers] = createOperationsTenant('ops-expenses-3way', false);
    $context = app(TenantContext::class);
    $today = now()->toDateString();

    $setup = $context->runForTenant($tenant, static function () use ($owner): array {
        $partner = app(PartnerCurrentAccountService::class)->createPartner([
            'name_ar' => 'الشريك المؤسس',
            'name_en' => 'Founding Partner',
            'ownership_percentage' => '100.0000',
        ], $owner);

        return [
            'vat15' => TaxRate::query()->where('code', 'VAT15')->firstOrFail(),
            'treasury' => TreasuryAccount::query()->firstOrFail(),
            'expense_account' => Account::query()->where('type', 'expense')->where('is_group', false)->firstOrFail(),
            'ap_account' => Account::query()->where('sub_type', 'payable')->firstOrFail(),
            'partner' => $partner,
        ];
    });

    $suppRes = $this->postJson('/api/v1/tenant/operations/contacts', [
        'type' => 'supplier',
        'name_ar' => 'مورد الخدمات السحابية',
        'name_en' => 'Cloud Vendor',
        'payment_terms_days' => 30,
    ], $headers)->assertCreated();
    $suppId = $suppRes->json('data.contact.id');

    // A) Payable Supplier Bill -> credits AP (2111), status posted, balance_due = 1150 -> pay outbound -> paid
    $expPayableRes = $this->postJson('/api/v1/tenant/operations/expenses', [
        'contact_id' => $suppId,
        'expense_type' => 'supplier_bill',
        'vendor_invoice_number' => 'VND-901',
        'expense_date' => $today,
        'payment_source' => 'payable',
        'post_immediately' => true,
        'lines' => [
            ['account_id' => $setup['expense_account']->id, 'description' => 'استضافة خوادم', 'quantity' => '1', 'unit_price' => '1000', 'tax_rate_id' => $setup['vat15']->id],
        ],
    ], $headers)->assertCreated();
    $expPayable = $expPayableRes->json('data.expense');
    expect($expPayable['status'])->toBe('posted')
        ->and($expPayable['balance_due'])->toBe('1150.0000');

    // Settle payable via outbound payment
    $this->postJson('/api/v1/tenant/operations/payments', [
        'direction' => 'outbound',
        'expense_id' => $expPayable['id'],
        'treasury_account_id' => $setup['treasury']->id,
        'payment_method' => 'bank_transfer',
        'payment_date' => $today,
        'amount' => '1150',
    ], $headers)
        ->assertCreated()
        ->assertJsonPath('data.payment.expense.status', 'paid')
        ->assertJsonPath('data.payment.expense.balance_due', '0.0000');

    // B) Treasury Direct Expense -> credits Cash Safe immediately, status = paid
    $expTreasuryRes = $this->postJson('/api/v1/tenant/operations/expenses', [
        'expense_type' => 'direct_expense',
        'expense_date' => $today,
        'payment_source' => 'treasury',
        'treasury_account_id' => $setup['treasury']->id,
        'post_immediately' => true,
        'lines' => [
            ['account_id' => $setup['expense_account']->id, 'description' => 'قرطاسية مكتبية', 'quantity' => '1', 'unit_price' => '200', 'tax_rate_id' => $setup['vat15']->id],
        ],
    ], $headers)->assertCreated();
    expect($expTreasuryRes->json('data.expense.status'))->toBe('paid')
        ->and($expTreasuryRes->json('data.expense.balance_due'))->toBe('0.0000');

    // C) Partner Pocket Expense -> credits Partner Current Account immediately, status = paid
    $expPartnerRes = $this->postJson('/api/v1/tenant/operations/expenses', [
        'expense_type' => 'direct_expense',
        'expense_date' => $today,
        'payment_source' => 'partner',
        'company_partner_id' => $setup['partner']->id,
        'post_immediately' => true,
        'lines' => [
            ['account_id' => $setup['expense_account']->id, 'description' => 'رسوم حكومية مدفوعة من الشريك', 'quantity' => '1', 'unit_price' => '500', 'tax_rate' => '0'],
        ],
    ], $headers)->assertCreated();
    $expPartner = $expPartnerRes->json('data.expense');
    expect($expPartner['status'])->toBe('paid')
        ->and($expPartner['balance_due'])->toBe('0.0000');

    // Verify partner pocket journal credited partner's current_account_id
    $partnerCredited = $context->runForTenant($tenant, static function () use ($expPartner, $setup): bool {
        $je = JournalEntry::query()->with('lines')->findOrFail($expPartner['journal_entry_id']);

        return $je->lines->contains(static fn ($l): bool => $l->account_id === $setup['partner']->current_account_id && (string) $l->credit === '500.0000');
    });
    expect($partnerCredited)->toBeTrue();

    // Trial balance still balanced
    $this->getJson('/api/v1/tenant/accounting/trial-balance', $headers)
        ->assertOk()
        ->assertJsonPath('data.is_balanced', true);
});

it('computes 4-bucket Aging Report accurately and enforces PostgreSQL immutability triggers on posted documents', function (): void {
    [$tenant, $owner, $headers] = createOperationsTenant('ops-aging-immutability', false);
    $context = app(TenantContext::class);
    $baseDate = CarbonImmutable::create((int) now()->format('Y'), 1, 10);

    $setup = $context->runForTenant($tenant, static fn (): array => [
        'treasury' => TreasuryAccount::query()->firstOrFail(),
        'expense_account' => Account::query()->where('type', 'expense')->where('is_group', false)->firstOrFail(),
    ]);

    $custId = $this->postJson('/api/v1/tenant/operations/contacts', [
        'type' => 'customer',
        'name_ar' => 'عميل أعمار الديون',
        'payment_terms_days' => 0,
    ], $headers)->assertCreated()->json('data.contact.id');

    // Create & post 2 invoices due on Jan 10 and Mar 20 -> evaluate Aging Report as of May 1 (ages: 111d -> 90+, 42d -> 31-60)
    $invOld = $this->postJson('/api/v1/tenant/operations/invoices', [
        'contact_id' => $custId,
        'invoice_type' => 'b2b',
        'issue_date' => $baseDate->toDateString(),
        'due_date' => $baseDate->toDateString(),
        'post_immediately' => true,
        'lines' => [['description' => 'Old invoice', 'quantity' => '1', 'unit_price' => '400', 'tax_rate' => '0']],
    ], $headers)->assertCreated()->json('data.invoice');

    $this->postJson('/api/v1/tenant/operations/invoices', [
        'contact_id' => $custId,
        'invoice_type' => 'b2b',
        'issue_date' => $baseDate->addDays(69)->toDateString(),
        'due_date' => $baseDate->addDays(69)->toDateString(),
        'post_immediately' => true,
        'lines' => [['description' => 'Mid invoice', 'quantity' => '1', 'unit_price' => '250', 'tax_rate' => '0']],
    ], $headers)->assertCreated();

    $asOf = $baseDate->addDays(111)->toDateString();
    $agingRes = $this->getJson("/api/v1/tenant/operations/contacts/aging?type=customer&as_of_date={$asOf}", $headers)->assertOk();
    expect($agingRes->json('data.totals.bucket_90_plus'))->toBe('400.0000')
        ->and($agingRes->json('data.totals.bucket_31_60'))->toBe('250.0000')
        ->and($agingRes->json('data.totals.total_due'))->toBe('650.0000');

    // Contact statement matches closing balance 650.0000
    $this->getJson("/api/v1/tenant/operations/contacts/{$custId}/statement", $headers)
        ->assertOk()
        ->assertJsonPath('data.closing_balance', '650.0000');

    // Also create a posted expense and payment to test PostgreSQL immutability triggers
    $expPosted = $this->postJson('/api/v1/tenant/operations/expenses', [
        'expense_type' => 'direct_expense',
        'expense_date' => $baseDate->toDateString(),
        'payment_source' => 'treasury',
        'treasury_account_id' => $setup['treasury']->id,
        'post_immediately' => true,
        'lines' => [['account_id' => $setup['expense_account']->id, 'description' => 'Locked expense', 'quantity' => '1', 'unit_price' => '100', 'tax_rate' => '0']],
    ], $headers)->assertCreated()->json('data.expense');

    $payment = $this->postJson('/api/v1/tenant/operations/payments', [
        'direction' => 'inbound',
        'invoice_id' => $invOld['id'],
        'treasury_account_id' => $setup['treasury']->id,
        'payment_method' => 'cash',
        'payment_date' => $baseDate->toDateString(),
        'amount' => '100',
    ], $headers)->assertCreated()->json('data.payment');

    // Direct PostgreSQL Trigger assertions (even bypassing Eloquent/API!)
    $context->setTenant($tenant);

    expect(fn () => DB::connection('pgsql')->update('UPDATE invoices SET total = 9999 WHERE id = ?', [$invOld['id']]))
        ->toThrow(QueryException::class);

    expect(fn () => DB::connection('pgsql')->delete('DELETE FROM invoices WHERE id = ?', [$invOld['id']]))
        ->toThrow(QueryException::class);

    expect(fn () => DB::connection('pgsql')->update('UPDATE invoice_lines SET unit_price = 1 WHERE invoice_id = ?', [$invOld['id']]))
        ->toThrow(QueryException::class);

    expect(fn () => DB::connection('pgsql')->update('UPDATE expenses SET total = 9999 WHERE id = ?', [$expPosted['id']]))
        ->toThrow(QueryException::class);

    expect(fn () => DB::connection('pgsql')->delete('DELETE FROM expenses WHERE id = ?', [$expPosted['id']]))
        ->toThrow(QueryException::class);

    expect(fn () => DB::connection('pgsql')->update('UPDATE payments SET amount = 9999 WHERE id = ?', [$payment['id']]))
        ->toThrow(QueryException::class);

    expect(fn () => DB::connection('pgsql')->delete('DELETE FROM payments WHERE id = ?', [$payment['id']]))
        ->toThrow(QueryException::class);

    $context->clear();
});
