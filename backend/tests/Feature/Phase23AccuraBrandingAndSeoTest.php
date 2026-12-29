<?php

use App\Mail\PlatformInvoiceMail;
use App\Models\PlatformInvoice;
use App\Models\PlatformSetting;
use App\Models\SuperAdmin;
use App\Models\Tenant;
use App\Services\Platform\PlatformCacheService;
use App\Services\Platform\PlatformInvoicePdfService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;

function createSuperAdminForPhase23(): SuperAdmin
{
    return SuperAdmin::query()->create([
        'name' => 'Accura Brand Admin',
        'email' => 'brand-admin@store-accura.com',
        'password' => 'StrongPass123!',
        'is_active' => true,
    ]);
}

function makePhase23Png(string $filename = 'og-banner.png'): UploadedFile
{
    $pngBytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=');

    return UploadedFile::fake()->createWithContent($filename, $pngBytes);
}

test('Phase 23: public site and lightweight /public/branding endpoints return Accura Store defaults and full SEO config', function () {
    $brandingRes = $this->getJson('/api/v1/public/branding');
    $brandingRes->assertOk();
    expect($brandingRes->json('data.name_ar'))->toBe('أكيورا ستور');
    expect($brandingRes->json('data.name_en'))->toBe('Accura Store');
    expect($brandingRes->json('data.website_url'))->toBe('https://store-accura.com');
    expect($brandingRes->json('data.support_email'))->toBe('support@store-accura.com');
    expect($brandingRes->json('data.primary_color'))->toBe('#0F766E');

    $siteRes = $this->getJson('/api/v1/public/site');
    $siteRes->assertOk();
    expect($siteRes->json('data.branding.ar.platform_name'))->toBe('أكيورا ستور');
    expect($siteRes->json('data.branding.en.platform_name'))->toBe('Accura Store');
    expect($siteRes->json('data.seo.canonical_base_url'))->toBe('https://store-accura.com');
    expect($siteRes->json('data.seo.robots_index'))->toBeTrue();
    expect((string) $siteRes->json('data.seo.meta_title_ar'))->toContain('أكيورا ستور');
    expect((string) $siteRes->json('data.seo.meta_title_en'))->toContain('Accura Store');
});

test('Phase 23: uploads og_image slot with nosniff, rejects raw SVG, and saves SEO settings without losing VAT or highlights', function () {
    $admin = createSuperAdminForPhase23();
    Sanctum::actingAs($admin, ['*'], 'super_admin');

    $defaults = PlatformCacheService::defaultPlatformSettings();
    PlatformSetting::query()->create([
        'key' => 'branding',
        'group' => 'branding',
        'value_ar' => $defaults['branding']['ar'],
        'value_en' => $defaults['branding']['en'],
        'meta' => array_merge($defaults['branding']['meta'], [
            'vat_number' => '310777888900003',
            'cr_number' => '1010554433',
        ]),
        'updated_by' => $admin->id,
    ]);
    PlatformSetting::query()->create([
        'key' => 'cms_hero',
        'group' => 'cms_hero',
        'value_ar' => array_merge($defaults['cms_hero']['ar'], [
            'highlights' => ['ميزة أصلية 1', 'ميزة أصلية 2'],
        ]),
        'value_en' => array_merge($defaults['cms_hero']['en'], [
            'highlights' => ['Original Highlight 1', 'Original Highlight 2'],
        ]),
        'meta' => [],
        'updated_by' => $admin->id,
    ]);

    // 1. Raw SVG upload to og_image is rejected with 422
    $svgRes = $this->post('/api/v1/super-admin/cms/media', [
        'slot' => 'og_image',
        'file' => UploadedFile::fake()->createWithContent(
            'xss.svg',
            '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
        ),
    ], ['Accept' => 'application/json']);
    $svgRes->assertStatus(422);

    // 2. Valid PNG upload to og_image succeeds and serves with nosniff
    $ogRes = $this->post('/api/v1/super-admin/cms/media', [
        'slot' => 'og_image',
        'file' => makePhase23Png('accura-social.png'),
    ], ['Accept' => 'application/json']);
    $ogRes->assertCreated();
    $ogFilename = (string) $ogRes->json('data.media.filename');
    $ogUrl = (string) $ogRes->json('data.media.url');
    expect($ogFilename)->toStartWith('og_image-')->toEndWith('.png');
    expect(Storage::disk('public')->exists("cms-media/og_image/{$ogFilename}"))->toBeTrue();

    $serveRes = $this->get("/api/v1/public/cms-media/{$ogFilename}");
    $serveRes->assertOk();
    $serveRes->assertHeader('X-Content-Type-Options', 'nosniff');

    // 3. Save SEO settings through Super Admin CMS without sending branding or hero
    $saveSeo = $this->putJson('/api/v1/super-admin/cms', [
        'settings' => [
            [
                'key' => 'seo',
                'group' => 'seo',
                'value_ar' => [
                    'meta_title' => 'أكيورا ستور — الأفضل للتجزئة والمطاعم',
                    'meta_description' => 'وصف مخصص لمحركات البحث يعرض قدرات أكيورا ستور في المحاسبة والمخزون ونقاط البيع.',
                    'keywords' => 'أكيورا, محاسبة, كاشير',
                ],
                'value_en' => [
                    'meta_title' => 'Accura Store — Leading Retail & F&B ERP',
                    'meta_description' => 'Custom SEO description for Accura Store cloud accounting and POS.',
                    'keywords' => 'Accura, Accounting, POS',
                ],
                'meta' => [
                    'canonical_base_url' => 'https://store-accura.com',
                    'twitter_handle' => '@accura_sa',
                    'google_site_verification' => 'google-verify-token-999',
                    'robots_index' => false,
                ],
            ],
        ],
    ]);
    $saveSeo->assertOk();

    // 4. Public /site and /branding immediately reflect og_image and SEO config
    $publicSite = $this->getJson('/api/v1/public/site');
    $publicSite->assertOk();
    expect($publicSite->json('data.seo.meta_title_ar'))->toBe('أكيورا ستور — الأفضل للتجزئة والمطاعم');
    expect($publicSite->json('data.seo.og_image_url'))->toBe($ogUrl);
    expect($publicSite->json('data.seo.robots_index'))->toBeFalse();
    expect($publicSite->json('data.seo.google_site_verification'))->toBe('google-verify-token-999');
    expect($publicSite->json('data.seo.twitter_handle'))->toBe('@accura_sa');

    $publicBranding = $this->getJson('/api/v1/public/branding');
    $publicBranding->assertOk();
    expect($publicBranding->json('data.og_image_url'))->toBe($ogUrl);

    // 5. VAT number & hero highlights remain intact
    $brandingRow = PlatformSetting::query()->where('key', 'branding')->firstOrFail();
    $heroRow = PlatformSetting::query()->where('key', 'cms_hero')->firstOrFail();
    expect($brandingRow->meta['vat_number'])->toBe('310777888900003');
    expect($heroRow->value_ar['highlights'])->toBe(['ميزة أصلية 1', 'ميزة أصلية 2']);
});

test('Phase 23: renaming platform in CMS propagates live to /public/branding, emails, and PDF invoice HTML', function () {
    $admin = createSuperAdminForPhase23();
    Sanctum::actingAs($admin, ['*'], 'super_admin');

    // Warm both caches first
    $this->getJson('/api/v1/public/site')->assertOk();
    $this->getJson('/api/v1/public/branding')->assertOk();

    // Upload logo_light so PDF embeds inline base64 data URI
    $logoUpload = $this->post('/api/v1/super-admin/cms/media', [
        'slot' => 'logo_light',
        'file' => makePhase23Png('custom-brand-logo.png'),
    ], ['Accept' => 'application/json']);
    $logoUpload->assertCreated();
    $logoUrl = (string) $logoUpload->json('data.media.url');

    // Rename platform via Super Admin CMS
    $renameRes = $this->putJson('/api/v1/super-admin/cms', [
        'settings' => [
            [
                'key' => 'branding',
                'group' => 'branding',
                'value_ar' => [
                    'platform_name' => 'متجر التجربة',
                    'tagline' => 'منظومة الأعمال التجارية الذكية',
                ],
                'value_en' => [
                    'platform_name' => 'Demo Brand',
                    'tagline' => 'Smart Commerce ERP',
                ],
                'meta' => [
                    'primary_color' => '#1D4ED8',
                    'website_url' => 'https://demo-brand.example',
                    'support_email' => 'care@demo-brand.example',
                ],
            ],
        ],
    ]);
    $renameRes->assertOk();

    // 1. /api/v1/public/branding reflects the live rename immediately (cache purged)
    $brandingAfter = $this->getJson('/api/v1/public/branding');
    $brandingAfter->assertOk();
    expect($brandingAfter->json('data.name_ar'))->toBe('متجر التجربة');
    expect($brandingAfter->json('data.name_en'))->toBe('Demo Brand');
    expect($brandingAfter->json('data.logo_light_url'))->toBe($logoUrl);
    expect($brandingAfter->json('data.website_url'))->toBe('https://demo-brand.example');
    expect($brandingAfter->json('data.support_email'))->toBe('care@demo-brand.example');

    // 2. PlatformInvoiceMail renders live platform name dynamically in subject & HTML body
    $mailable = new PlatformInvoiceMail(
        invoiceId: '01900000-0000-7000-8000-000000000123',
        invoiceNumber: 'PINV-2026-0999',
        tenantName: 'شركة الرواد',
        issueDate: '2026-06-01',
        dueDate: '2026-06-15',
        status: 'issued',
        currency: 'SAR',
        subtotal: '449.0000',
        taxRate: '15.0000',
        taxAmount: '67.3500',
        total: '516.3500',
    );
    expect($mailable->envelope()->subject)->toContain('متجر التجربة');
    expect($mailable->envelope()->subject)->toContain('Demo Brand');

    $renderedEmail = $mailable->render();
    expect($renderedEmail)->toContain('متجر التجربة');
    expect($renderedEmail)->toContain('Demo Brand');
    expect($renderedEmail)->toContain('care@demo-brand.example');

    // 3. PlatformInvoicePdfService renders live platform name + embedded data-URI logo
    $tenant = Tenant::query()->create([
        'name' => 'شركة الرواد',
        'slug' => 'al-rowad-phase23',
        'status' => 'active',
        'default_currency' => 'SAR',
        'default_locale' => 'ar',
        'timezone' => 'Asia/Riyadh',
        'settings' => ['vat_number' => '310111222300003'],
    ]);

    $invoice = PlatformInvoice::query()->create([
        'invoice_number' => 'PINV-2026-0999',
        'tenant_id' => $tenant->id,
        'status' => PlatformInvoice::STATUS_ISSUED,
        'issue_date' => '2026-06-01',
        'due_date' => '2026-06-15',
        'currency' => 'SAR',
        'subtotal' => '449.0000',
        'tax_rate' => '15.0000',
        'tax_amount' => '67.3500',
        'total' => '516.3500',
        'recipient_email' => 'owner@al-rowad.sa',
        'line_items' => [
            [
                'description_ar' => 'اشتراك شهري',
                'description_en' => 'Monthly Subscription',
                'quantity' => 1,
                'unit_price' => '449.0000',
                'total' => '449.0000',
            ],
        ],
    ]);

    $pdfHtml = app(PlatformInvoicePdfService::class)->renderHtml($invoice);
    expect($pdfHtml)->toContain('متجر التجربة');
    expect($pdfHtml)->toContain('Demo Brand');
    expect($pdfHtml)->toContain('https://demo-brand.example');
    expect($pdfHtml)->toContain('data:image/png;base64,');
});
