<?php

use App\Mail\PlatformInvoiceMail;
use App\Models\PlatformInvoice;
use App\Models\SuperAdmin;
use App\Models\Tenant;
use App\Services\Platform\PlatformCacheService;
use App\Services\Platform\PlatformInvoicePdfService;
use Illuminate\Support\Facades\Cache;
use Laravel\Sanctum\Sanctum;

function createSuperAdminForPhase24(): SuperAdmin
{
    return SuperAdmin::query()->create([
        'name' => 'Accura Release Auditor',
        'email' => 'release-qa@store-accura.com',
        'password' => 'StrongPass123!',
        'is_active' => true,
    ]);
}

test('Phase 24 Pre-Launch Gate: public branding and site endpoints expose Accura Store identity, SEO, visibility, media with zero secret or internal path leakage', function () {
    $brandingRes = $this->getJson('/api/v1/public/branding');
    $brandingRes->assertOk();

    $brandingJson = (string) $brandingRes->getContent();
    expect($brandingRes->json('data.name_ar'))->toBe('أكيورا ستور');
    expect($brandingRes->json('data.name_en'))->toBe('Accura Store');
    expect($brandingRes->json('data.website_url'))->toBe('https://store-accura.com');
    expect($brandingRes->json('data.support_email'))->toBe('support@store-accura.com');
    expect($brandingJson)->not->toContain('storage_paths')
        ->and($brandingJson)->not->toContain('bank_receipt_path')
        ->and($brandingJson)->not->toContain('webhook_secret');

    $siteRes = $this->getJson('/api/v1/public/site');
    $siteRes->assertOk();

    $siteJson = (string) $siteRes->getContent();
    expect($siteRes->json('data.branding.ar.platform_name'))->toBe('أكيورا ستور');
    expect($siteRes->json('data.branding.en.platform_name'))->toBe('Accura Store');
    expect($siteRes->json('data.seo.canonical_base_url'))->toBe('https://store-accura.com');
    expect($siteRes->json('data.seo.robots_index'))->toBeTrue();
    expect($siteRes->json('data.cms.visibility'))->toBeArray()->toHaveKey('hero');
    expect($siteRes->json('data.cms.media'))->toBeArray()->toHaveKeys(['hero_image', 'og_image']);
    expect($siteJson)->not->toContain('storage_paths')
        ->and($siteJson)->not->toContain('bank_receipt_path')
        ->and($siteJson)->not->toContain('webhook_secret')
        ->and($siteJson)->not->toContain('secret_key');
});

test('Phase 24 Pre-Launch Gate: renaming platform from Super Admin propagates live after cache invalidation to /public/branding, invoice email, and invoice PDF HTML', function () {
    $admin = createSuperAdminForPhase24();
    Sanctum::actingAs($admin, ['*'], 'super_admin');

    // Warm both Redis caches before update
    $this->getJson('/api/v1/public/branding')->assertOk();
    $this->getJson('/api/v1/public/site')->assertOk();
    expect(Cache::has(PlatformCacheService::PUBLIC_BRANDING_CACHE_KEY))->toBeTrue();
    expect(Cache::has(PlatformCacheService::PUBLIC_SITE_CACHE_KEY))->toBeTrue();

    // Update platform brand identity via Super Admin CMS
    $this->putJson('/api/v1/super-admin/cms', [
        'settings' => [
            [
                'key' => 'branding',
                'group' => 'branding',
                'value_ar' => [
                    'platform_name' => 'أكيورا ستور برو',
                    'tagline' => 'منظومة الأعمال والتجزئة السحابية',
                ],
                'value_en' => [
                    'platform_name' => 'Accura Store Pro',
                    'tagline' => 'Enterprise Retail & Accounting Cloud',
                ],
                'meta' => [
                    'website_url' => 'https://store-accura.com',
                    'support_email' => 'care@store-accura.com',
                ],
            ],
        ],
    ])->assertOk();

    // Both Redis caches must be invalidated immediately upon CMS save
    expect(Cache::has(PlatformCacheService::PUBLIC_BRANDING_CACHE_KEY))->toBeFalse();
    expect(Cache::has(PlatformCacheService::PUBLIC_SITE_CACHE_KEY))->toBeFalse();

    // Subsequent public fetch reflects renamed brand immediately
    $brandingAfter = $this->getJson('/api/v1/public/branding')->assertOk();
    expect($brandingAfter->json('data.name_ar'))->toBe('أكيورا ستور برو');
    expect($brandingAfter->json('data.name_en'))->toBe('Accura Store Pro');
    expect($brandingAfter->json('data.support_email'))->toBe('care@store-accura.com');

    // Platform invoice email subject and rendered HTML reflect new brand dynamically
    $mail = new PlatformInvoiceMail(
        invoiceId: '01900000-0000-7000-8000-000000002401',
        invoiceNumber: 'PINV-2026-2401',
        tenantName: 'متجر المدار للتجزئة',
        issueDate: '2026-12-30',
        dueDate: '2027-01-13',
        status: 'issued',
        currency: 'SAR',
        subtotal: '449.0000',
        taxRate: '15.0000',
        taxAmount: '67.3500',
        total: '516.3500',
    );
    expect($mail->envelope()->subject)->toContain('أكيورا ستور برو')->toContain('Accura Store Pro');
    $renderedHtml = $mail->render();
    expect($renderedHtml)->toContain('أكيورا ستور برو')
        ->and($renderedHtml)->toContain('Accura Store Pro')
        ->and($renderedHtml)->toContain('care@store-accura.com');

    // Platform invoice PDF HTML reflects new brand dynamically
    $tenant = Tenant::query()->create([
        'name' => 'متجر المدار للتجزئة',
        'slug' => 'madar-retail-p24',
        'status' => Tenant::STATUS_ACTIVE,
        'default_currency' => 'SAR',
        'default_locale' => 'ar',
        'timezone' => 'Asia/Riyadh',
    ]);

    $invoice = PlatformInvoice::query()->create([
        'invoice_number' => 'PINV-2026-2401',
        'tenant_id' => $tenant->id,
        'status' => PlatformInvoice::STATUS_ISSUED,
        'issue_date' => '2026-12-30',
        'due_date' => '2027-01-13',
        'currency' => 'SAR',
        'subtotal' => '449.0000',
        'tax_rate' => '15.0000',
        'tax_amount' => '67.3500',
        'total' => '516.3500',
        'recipient_email' => 'owner@madar.sa',
        'line_items' => [
            [
                'description_ar' => 'باقة الأعمال الشهرية',
                'description_en' => 'Business Monthly Plan',
                'quantity' => 1,
                'unit_price' => '449.0000',
                'total' => '449.0000',
            ],
        ],
    ]);

    $pdfHtml = app(PlatformInvoicePdfService::class)->renderHtml($invoice);
    expect($pdfHtml)->toContain('أكيورا ستور برو')
        ->and($pdfHtml)->toContain('Accura Store Pro')
        ->and($pdfHtml)->toContain('care@store-accura.com');
});

test('Phase 24 Pre-Launch Gate: CaddyTlsAskController authorizes store-accura.com platform hosts, active/trial/readonly/suspended tenants and custom domains, rejects unknown/deleted hosts with 404, and enforces X-Caddy-Ask-Secret with hash_equals', function () {
    config([
        'app.base_domain' => 'store-accura.com',
        'tenancy.base_domain' => 'store-accura.com',
        'services.caddy.ask_secret' => 'accura-caddy-secret-2026',
    ]);

    Tenant::query()->create([
        'name' => 'شركة نشطة',
        'slug' => 'alpha-active',
        'custom_domain' => 'erp.alpha-client.sa',
        'status' => Tenant::STATUS_ACTIVE,
    ]);
    Tenant::query()->create([
        'name' => 'شركة تجريبية',
        'slug' => 'beta-trial',
        'status' => Tenant::STATUS_TRIAL,
    ]);
    Tenant::query()->create([
        'name' => 'شركة قراءة فقط',
        'slug' => 'gamma-readonly',
        'status' => Tenant::STATUS_READONLY,
    ]);
    Tenant::query()->create([
        'name' => 'شركة معلّقة للسداد',
        'slug' => 'delta-suspended',
        'custom_domain' => 'books.delta-recovery.sa',
        'status' => Tenant::STATUS_SUSPENDED,
    ]);
    $deleted = Tenant::query()->create([
        'name' => 'شركة محذوفة',
        'slug' => 'omega-deleted',
        'custom_domain' => 'deleted.omega.sa',
        'status' => Tenant::STATUS_ACTIVE,
    ]);
    $deleted->delete();

    // 1. Missing or wrong X-Caddy-Ask-Secret -> 403 Forbidden
    $this->get('/api/v1/internal/caddy/ask?domain=store-accura.com')->assertForbidden();
    $this->get('/api/v1/internal/caddy/ask?domain=store-accura.com', [
        'X-Caddy-Ask-Secret' => 'wrong-secret',
    ])->assertForbidden();

    $authHeaders = ['X-Caddy-Ask-Secret' => 'accura-caddy-secret-2026'];

    // 2. Authorized platform hosts, tenant subdomains (active/trial/readonly/suspended), and custom domains -> 200 OK
    foreach ([
        'store-accura.com',
        'www.store-accura.com',
        'api.store-accura.com',
        'admin.store-accura.com',
        'superadmin.store-accura.com',
        'app.store-accura.com',
        'pos.store-accura.com',
        'ws.store-accura.com',
        'alpha-active.store-accura.com',
        'ALPHA-ACTIVE.STORE-ACCURA.COM',
        'beta-trial.store-accura.com',
        'gamma-readonly.store-accura.com',
        'delta-suspended.store-accura.com',
        'erp.alpha-client.sa',
        'books.delta-recovery.sa',
    ] as $allowedDomain) {
        $this->get('/api/v1/internal/caddy/ask?domain='.urlencode($allowedDomain), $authHeaders)
            ->assertOk();
    }

    // 3. Unauthorized, reserved non-platform, deleted, nested, or malformed domains -> 404 Not Found
    foreach ([
        '',
        'random-unregistered.store-accura.com',
        'mail.store-accura.com',
        'billing.store-accura.com',
        'omega-deleted.store-accura.com',
        'deleted.omega.sa',
        'nested.alpha-active.store-accura.com',
        'attacker-evil.com',
        'bad host name!',
    ] as $rejectedDomain) {
        $this->get('/api/v1/internal/caddy/ask?domain='.urlencode($rejectedDomain), $authHeaders)
            ->assertNotFound();
    }
});
