<?php

use App\Core\Tenancy\TenantContext;
use App\Models\Account;
use App\Models\Branch;
use App\Models\SuperAdmin;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\TreasuryAccount;
use App\Models\User;
use App\Services\Accounting\AccountingBootstrapService;
use App\Services\Accounting\ChartOfAccountsTemplateService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Support\Str;
use PhpOffice\PhpSpreadsheet\IOFactory;

it('attaches hardened security headers to API responses including HSTS on HTTPS', function (): void {
    $res = $this->getJson('/api/v1/health/live')->assertOk();

    expect($res->headers->get('X-Content-Type-Options'))->toBe('nosniff')
        ->and($res->headers->get('X-Frame-Options'))->toBe('DENY')
        ->and($res->headers->get('Referrer-Policy'))->toBe('strict-origin-when-cross-origin')
        ->and($res->headers->get('Permissions-Policy'))->toContain('camera=(self)');

    $httpsRes = $this->getJson('https://api.localhost/api/v1/health/live')->assertOk();
    expect($httpsRes->headers->get('Strict-Transport-Security'))
        ->toBe('max-age=31536000; includeSubDomains');
});

it('enforces API rate limiting (429 Too Many Requests) on public contact and POS PIN verification', function (): void {
    // 1. Public contact limiter: 5 requests / minute per IP -> 6th must return 429
    for ($i = 1; $i <= 5; $i++) {
        $this->postJson('/api/v1/public/contact', [
            'requester_name' => "Visitor {$i}",
            'requester_email' => "visitor{$i}@example.com",
            'department' => 'sales',
            'subject' => "Inquiry {$i}",
            'message' => 'Testing rate limiter boundary safely.',
        ])->assertCreated();
    }

    $this->postJson('/api/v1/public/contact', [
        'requester_name' => 'Visitor 6',
        'requester_email' => 'visitor6@example.com',
        'department' => 'sales',
        'subject' => 'Inquiry 6',
        'message' => 'Should be throttled with HTTP 429.',
    ])->assertStatus(429);

    // 2. POS PIN verify limiter: 10 requests / minute per user -> 11th must return 429
    $tenant = Tenant::query()->create([
        'name' => 'شركة اختبار الحدود',
        'slug' => 'rate-limit-pos',
        'status' => Tenant::STATUS_ACTIVE,
        'features' => ['accounting_core' => true, 'pos_retail' => true],
    ]);

    $owner = app(TenantContext::class)->runForTenant($tenant, static function () use ($tenant): User {
        $u = User::query()->create([
            'name' => 'مشرف الكاشير',
            'email' => 'owner@rate-limit-pos.test',
            'password' => 'Password123!',
        ]);
        app(TenantRbacService::class)->provisionDefaultsForCurrentTenant($tenant, $u);

        return $u;
    });

    $headers = [
        'X-Tenant-Slug' => 'rate-limit-pos',
        'Authorization' => 'Bearer '.$owner->createToken('pin-rl', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken,
    ];

    for ($i = 1; $i <= 10; $i++) {
        $this->postJson('/api/v1/tenant/pos/pin/verify', ['pin' => '0000'], $headers)->assertStatus(403);
    }

    $this->postJson('/api/v1/tenant/pos/pin/verify', ['pin' => '0000'], $headers)->assertStatus(429);
});

it('validates domains accurately for Caddy On-Demand TLS ask hook and rejects unauthorized domains', function (): void {
    config([
        'tenancy.base_domain' => 'accounting.sa',
        'tenancy.central_domains' => ['accounting.sa', 'www.accounting.sa', 'superadmin.accounting.sa', 'api.accounting.sa', 'ws.accounting.sa'],
    ]);

    Tenant::query()->create([
        'name' => 'شركة أكمي النشطة',
        'slug' => 'acme-active',
        'custom_domain' => 'erp.acme-client.sa',
        'status' => Tenant::STATUS_ACTIVE,
    ]);

    Tenant::query()->create([
        'name' => 'شركة موقوفة',
        'slug' => 'acme-suspended',
        'status' => Tenant::STATUS_SUSPENDED,
    ]);

    $deleted = Tenant::query()->create([
        'name' => 'شركة محذوفة',
        'slug' => 'acme-deleted',
        'status' => Tenant::STATUS_ACTIVE,
    ]);
    $deleted->delete();

    // Authorized central platform hosts, active/suspended tenant subdomains (for billing recovery), and verified custom domain -> 200 OK
    foreach ([
        'accounting.sa',
        'www.accounting.sa',
        'superadmin.accounting.sa',
        'api.accounting.sa',
        'ws.accounting.sa',
        'acme-active.accounting.sa',
        'ACME-ACTIVE.ACCOUNTING.SA',
        'acme-suspended.accounting.sa',
        'erp.acme-client.sa',
    ] as $allowedHost) {
        $this->get('/api/v1/internal/caddy/ask?domain='.urlencode($allowedHost))->assertOk();
    }

    // Unauthorized, reserved, nested, deleted, or malformed hosts -> 404 Not Found
    foreach ([
        '',
        'unknown-tenant.accounting.sa',
        'admin.accounting.sa',
        'mail.accounting.sa',
        'nested.acme-active.accounting.sa',
        'acme-deleted.accounting.sa',
        'evil-attacker.com',
        'not a valid host!',
    ] as $rejectedHost) {
        $this->get('/api/v1/internal/caddy/ask?domain='.urlencode($rejectedHost))->assertNotFound();
    }
});

it('reports healthy liveness and readiness probes including private storage writability', function (): void {
    $this->getJson('/api/v1/health/live')
        ->assertOk()
        ->assertJsonPath('data.status', 'alive');

    $this->getJson('/api/v1/health/ready')
        ->assertOk()
        ->assertJsonPath('data.status', 'healthy')
        ->assertJsonPath('data.services.postgres.ok', true)
        ->assertJsonPath('data.services.postgres.user', 'accounting_app')
        ->assertJsonPath('data.services.postgres.bypass_rls', false)
        ->assertJsonPath('data.services.redis.ok', true)
        ->assertJsonPath('data.services.gotenberg.ok', true)
        ->assertJsonPath('data.services.storage.ok', true);
});

it('executes the complete Golden-Path Full System E2E flow from Super Admin provisioning through ZATCA invoicing, Offline POS sync, VAT Return, Gotenberg PDF, and Excel export', function (): void {
    $today = now()->toDateString();

    // 1. Super Admin logs in, creates Enterprise Plan, and provisions a brand-new tenant (`e2e-golden-co`)
    $superAdmin = SuperAdmin::query()->create([
        'name' => 'Launch Super Admin',
        'email' => 'launch-admin@accounting.test',
        'password' => 'SuperSecret123!',
        'is_active' => true,
    ]);

    $saLogin = $this->postJson('/api/v1/super-admin/auth/login', [
        'email' => 'launch-admin@accounting.test',
        'password' => 'SuperSecret123!',
    ])->assertOk();
    $saHeaders = ['Authorization' => 'Bearer '.$saLogin->json('data.token')];

    $planRes = $this->postJson('/api/v1/super-admin/plans', [
        'code' => 'e2e-enterprise',
        'name_ar' => 'باقة الإطلاق المتكاملة',
        'name_en' => 'Launch Enterprise Plan',
        'price_monthly' => '799.0000',
        'price_yearly' => '7990.0000',
        'currency' => 'SAR',
        'trial_days' => 14,
        'quotas' => [
            'max_users' => 50,
            'max_branches' => 10,
            'max_registers' => 10,
            'max_storage_mb' => 10240,
        ],
        'features' => [
            'accounting_core' => true,
            'pos_retail' => true,
            'pos_fnb' => true,
            'inventory' => true,
            'internal_chat' => true,
            'custom_print_templates' => true,
            'excel_io' => true,
        ],
    ], $saHeaders)->assertCreated();
    $planId = $planRes->json('data.plan.id');

    $provRes = $this->postJson('/api/v1/super-admin/tenants', [
        'name' => 'شركة الإطلاق الذهبي المحدودة',
        'slug' => 'e2e-golden-co',
        'plan_id' => $planId,
        'status' => 'active',
        'currency' => 'SAR',
        'locale' => 'ar',
        'admin_name' => 'المدير التنفيذي',
        'admin_email' => 'ceo@e2e-golden-co.test',
        'admin_password' => 'GoldenPass123!',
    ], $saHeaders)->assertCreated();
    $tenantId = $provRes->json('data.tenant.id');

    // 2. Tenant Owner logs in via Tenant Guard & verifies auto-provisioned COA, branches, taxes, and 4 print templates
    $tenantLogin = $this->postJson('/api/v1/tenant/auth/login', [
        'email' => 'ceo@e2e-golden-co.test',
        'password' => 'GoldenPass123!',
    ], ['X-Tenant-Slug' => 'e2e-golden-co'])->assertOk();

    $headers = [
        'X-Tenant-Slug' => 'e2e-golden-co',
        'Authorization' => 'Bearer '.$tenantLogin->json('data.token'),
    ];

    $tenant = Tenant::query()->findOrFail($tenantId);
    // Ensure retail accounting bootstrap is initialized (idempotent) & fetch core references
    $meta = app(TenantContext::class)->runForTenant($tenant, static function () use ($tenant): array {
        app(AccountingBootstrapService::class)->initializeForTenant($tenant, ChartOfAccountsTemplateService::TEMPLATE_RETAIL);

        return [
            'branch' => Branch::query()->orderByDesc('is_main')->firstOrFail(),
            'cash_treasury' => TreasuryAccount::query()->where('type', 'cash')->firstOrFail(),
            'vat15' => TaxRate::query()->where('code', 'VAT15')->firstOrFail(),
            'expense_account' => Account::query()->where('type', 'expense')->where('is_group', false)->where('sub_type', 'general')->firstOrFail(),
        ];
    });

    $this->getJson('/api/v1/tenant/print-templates', $headers)
        ->assertOk()
        ->assertJsonCount(4, 'data.templates');

    // 3. Create Partner & fund Treasury with 100,000.0000 SAR (Partner Current Account)
    $partnerRes = $this->postJson('/api/v1/tenant/accounting/partners', [
        'name_ar' => 'المؤسس الأول',
        'name_en' => 'Lead Founder',
        'ownership_percentage' => '100.0000',
    ], $headers)->assertCreated();
    $partnerId = $partnerRes->json('data.partner.id');

    $this->postJson("/api/v1/tenant/accounting/partners/{$partnerId}/movements", [
        'direction' => 'contribution',
        'treasury_account_id' => $meta['cash_treasury']->id,
        'amount' => '100000.0000',
        'entry_date' => $today,
        'description' => 'تمويل تأسيسي للخزينة',
    ], $headers)->assertCreated();

    // 4. Create Tracked Product with Barcode + Opening Stock + B2B Customer & Supplier
    $itemRes = $this->postJson('/api/v1/tenant/operations/items', [
        'type' => 'product',
        'sku' => 'SKU-E2E-01',
        'barcode' => '6289999000011',
        'name_ar' => 'جهاز نقاط بيع ذكي برو',
        'name_en' => 'Smart POS Terminal Pro',
        'sale_price' => '500.0000',
        'cost_price' => '200.0000',
        'tax_rate_id' => $meta['vat15']->id,
        'track_inventory' => true,
        'show_in_pos' => true,
    ], $headers)->assertCreated();
    $itemId = $itemRes->json('data.item.id');

    $this->postJson("/api/v1/tenant/operations/items/{$itemId}/adjust-stock", [
        'branch_id' => $meta['branch']->id,
        'movement_type' => 'manual_in',
        'quantity' => '20',
        'unit_cost' => '200.0000',
        'notes' => 'رصيد مخزني افتتاحي',
    ], $headers)->assertCreated();

    $custRes = $this->postJson('/api/v1/tenant/operations/contacts', [
        'type' => 'customer',
        'code' => 'CUST-E2E-01',
        'name_ar' => 'شركة الرواد للحلول',
        'name_en' => 'Al-Ruwad Solutions LLC',
        'vat_number' => '310555666700003',
    ], $headers)->assertCreated();
    $customerId = $custRes->json('data.contact.id');

    $suppRes = $this->postJson('/api/v1/tenant/operations/contacts', [
        'type' => 'supplier',
        'code' => 'SUPP-E2E-01',
        'name_ar' => 'شركة البنية السحابية',
        'name_en' => 'Cloud Infra Supplier',
        'vat_number' => '310888999100003',
    ], $headers)->assertCreated();
    $supplierId = $suppRes->json('data.contact.id');

    // 5. Quote -> Convert to B2B Invoice -> Post (ZATCA ICV=1 + TLV QR) -> Full Payment Collection
    $quoteRes = $this->postJson('/api/v1/tenant/operations/quotes', [
        'branch_id' => $meta['branch']->id,
        'contact_id' => $customerId,
        'issue_date' => $today,
        'lines' => [[
            'item_id' => $itemId,
            'description' => 'جهاز نقاط بيع ذكي برو',
            'quantity' => '2',
            'unit_price' => '500.0000',
            'tax_rate_id' => $meta['vat15']->id,
        ]],
    ], $headers)->assertCreated();
    $quoteId = $quoteRes->json('data.quote.id');

    $convRes = $this->postJson("/api/v1/tenant/operations/quotes/{$quoteId}/convert", [
        'invoice_type' => 'b2b',
    ], $headers)->assertCreated();
    $invoiceId = $convRes->json('data.invoice.id');

    $postInv = $this->postJson("/api/v1/tenant/operations/invoices/{$invoiceId}/post", [], $headers)->assertOk();
    expect($postInv->json('data.invoice.zatca_icv'))->toBe(1)
        ->and($postInv->json('data.invoice.zatca_qr_tlv'))->not->toBeEmpty()
        ->and($postInv->json('data.invoice.total'))->toBe('1150.0000');

    $this->postJson('/api/v1/tenant/operations/payments', [
        'direction' => 'inbound',
        'invoice_id' => $invoiceId,
        'treasury_account_id' => $meta['cash_treasury']->id,
        'payment_method' => 'bank_transfer',
        'payment_date' => $today,
        'amount' => '1150.0000',
    ], $headers)
        ->assertCreated()
        ->assertJsonPath('data.payment.invoice.status', 'paid');

    // 6. Post Expense paid from Partner's Pocket (400 + 60 VAT = 460 SAR)
    $expRes = $this->postJson('/api/v1/tenant/operations/expenses', [
        'branch_id' => $meta['branch']->id,
        'contact_id' => $supplierId,
        'expense_type' => 'direct_expense',
        'payment_source' => 'partner',
        'company_partner_id' => $partnerId,
        'expense_date' => $today,
        'lines' => [[
            'account_id' => $meta['expense_account']->id,
            'description' => 'سيرفر استضافة سحابية شهري',
            'quantity' => '1',
            'unit_price' => '400.0000',
            'tax_rate_id' => $meta['vat15']->id,
        ]],
    ], $headers)->assertCreated();
    $expenseId = $expRes->json('data.expense.id');

    $this->postJson("/api/v1/tenant/operations/expenses/{$expenseId}/post", [], $headers)->assertOk();

    // 7. Create POS Register + Set Manager PIN + Open Shift + Offline Order Sync (with Idempotency Replay) + Close Shift (Z-Report)
    $regRes = $this->postJson('/api/v1/tenant/pos/registers', [
        'branch_id' => $meta['branch']->id,
        'code' => 'REG-E2E-01',
        'name_ar' => 'كاشير الفرع الرئيسي',
        'name_en' => 'Main Register',
        'mode' => 'hybrid',
        'cash_treasury_account_id' => $meta['cash_treasury']->id,
    ], $headers)->assertCreated();
    $registerId = $regRes->json('data.register.id');

    $this->postJson('/api/v1/tenant/pos/pin/set', ['pin' => '9944'], $headers)->assertOk();

    $sessRes = $this->postJson('/api/v1/tenant/pos/sessions/open', [
        'register_id' => $registerId,
        'opening_cash' => '1000.0000',
    ], $headers)->assertCreated();
    $sessionId = $sessRes->json('data.session.id');

    $offlineClientUuid = Str::uuid()->toString();
    $offlineIdemKey = 'e2e-offline-'.$offlineClientUuid;
    $offlineOrderPayload = [
        'orders' => [[
            'session_id' => $sessionId,
            'client_uuid' => $offlineClientUuid,
            'idempotency_key' => $offlineIdemKey,
            'offline_created_at' => now()->utc()->format('Y-m-d\TH:i:s\Z'),
            'service_type' => 'counter',
            'lines' => [[
                'item_id' => $itemId,
                'quantity' => '1',
                'unit_price' => '500.0000',
            ]],
            'payments' => [[
                'method' => 'cash',
                'amount' => '575.0000',
                'tendered_amount' => '600.0000',
            ]],
        ]],
    ];

    $syncFirst = $this->postJson('/api/v1/tenant/pos/sync/orders', $offlineOrderPayload, $headers)->assertOk();
    expect($syncFirst->json('data.summary.synced'))->toBe(1)
        ->and($syncFirst->json('data.summary.duplicate'))->toBe(0);

    // Replay identical offline payload -> strict idempotency prevents duplicate sale/inventory/VAT
    $syncReplay = $this->postJson('/api/v1/tenant/pos/sync/orders', $offlineOrderPayload, $headers)->assertOk();
    expect($syncReplay->json('data.summary.synced'))->toBe(0)
        ->and($syncReplay->json('data.summary.duplicate'))->toBe(1);

    $closeRes = $this->postJson("/api/v1/tenant/pos/sessions/{$sessionId}/close", [
        'counted_cash' => '1575.0000',
    ], $headers)->assertOk();
    expect($closeRes->json('data.session.status'))->toBe('closed')
        ->and($closeRes->json('data.session.closing_journal_entry_id'))->not->toBeNull();

    // 8. Verify ALL Financial Statements, ZATCA VAT Return, Live Gotenberg PDF, and Styled RTL Excel Export!
    $bsRes = $this->getJson("/api/v1/tenant/reports/balance-sheet?as_of_date={$today}", $headers)->assertOk();
    expect($bsRes->json('data.is_balanced'))->toBeTrue()
        ->and($bsRes->json('data.total_assets'))->toBe($bsRes->json('data.total_liabilities_and_equity'));

    $cfRes = $this->getJson("/api/v1/tenant/reports/cash-flow?from_date={$today}&to_date={$today}", $headers)->assertOk();
    expect($cfRes->json('data.is_reconciled'))->toBeTrue();

    // VAT Return: Output VAT = 150.00 (B2B invoice) + 75.00 (POS offline order) = 225.0000; Input VAT = 60.0000; Net VAT Due = 165.0000
    $vatRes = $this->getJson("/api/v1/tenant/reports/vat-return?from_date={$today}&to_date={$today}", $headers)->assertOk();
    expect($vatRes->json('data.sales.total_output_vat'))->toBe('225.0000')
        ->and($vatRes->json('data.purchases.total_input_vat'))->toBe('60.0000')
        ->and($vatRes->json('data.summary.net_vat_due'))->toBe('165.0000')
        ->and($vatRes->json('data.summary.status'))->toBe('payable');

    // Live Gotenberg 8 Arabic PDF for posted B2B invoice
    $pdfRes = $this->get("/api/v1/tenant/print/invoices/{$invoiceId}/pdf", $headers)->assertOk();
    $pdfBytes = (string) $pdfRes->getContent();
    expect($pdfRes->headers->get('Content-Type'))->toContain('application/pdf')
        ->and(str_starts_with($pdfBytes, '%PDF-'))->toBeTrue()
        ->and(strlen($pdfBytes))->toBeGreaterThan(5000);

    // Styled RTL Excel Export for ZATCA VAT Return
    $xlsxRes = $this->get("/api/v1/tenant/excel/export/vat_return?from_date={$today}&to_date={$today}&locale=ar", $headers)->assertOk();
    $xlsxBytes = (string) $xlsxRes->getContent();
    expect(str_starts_with($xlsxBytes, 'PK'))->toBeTrue();

    $tmpXlsx = tempnam(sys_get_temp_dir(), 'e2e_vat_');
    file_put_contents($tmpXlsx, $xlsxBytes);
    $wb = IOFactory::load($tmpXlsx);
    @unlink($tmpXlsx);
    expect($wb->getActiveSheet()->getRightToLeft())->toBeTrue();
    $wb->disconnectWorksheets();
});
