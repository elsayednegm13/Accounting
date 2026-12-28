<?php

use App\Models\PlatformSetting;
use App\Models\SuperAdmin;
use App\Services\Platform\PlatformCacheService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;

function createSuperAdminForCmsTests(): SuperAdmin
{
    return SuperAdmin::query()->create([
        'name' => 'CMS Studio Admin',
        'email' => 'cms-admin@accounting.local',
        'password' => 'StrongPass123!',
        'is_active' => true,
    ]);
}

function makeValidPngUpload(string $filename = 'brand.png'): UploadedFile
{
    // Genuine 1x1 transparent PNG bytes (passes finfo + getimagesize without needing GD)
    $pngBytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=');

    return UploadedFile::fake()->createWithContent($filename, $pngBytes);
}

test('Phase 22: uploads valid PNG to logo_light, hero_image, and favicon, purges Redis cache, and serves with nosniff', function () {
    $admin = createSuperAdminForCmsTests();
    Sanctum::actingAs($admin, ['*'], 'super_admin');

    // Warm Redis cache first so we prove cache invalidation works
    $before = $this->getJson('/api/v1/public/site');
    $before->assertOk();
    expect($before->json('data.branding.logo_light_url'))->toBeNull();
    expect($before->json('data.cms.media.hero_image'))->toBeNull();

    // 1. Upload logo_light
    $logoRes = $this->post('/api/v1/super-admin/cms/media', [
        'slot' => 'logo_light',
        'file' => makeValidPngUpload('logo-light.png'),
    ], ['Accept' => 'application/json']);

    $logoRes->assertCreated();
    $logoFilename = (string) $logoRes->json('data.media.filename');
    $logoUrl = (string) $logoRes->json('data.media.url');
    expect($logoFilename)->toStartWith('logo_light-')->toEndWith('.png');
    expect(Storage::disk('public')->exists("cms-media/logo_light/{$logoFilename}"))->toBeTrue();

    // 2. Upload hero_image
    $heroRes = $this->post('/api/v1/super-admin/cms/media', [
        'slot' => 'hero_image',
        'file' => makeValidPngUpload('hero-banner.png'),
    ], ['Accept' => 'application/json']);

    $heroRes->assertCreated();
    $heroFilename = (string) $heroRes->json('data.media.filename');
    $heroUrl = (string) $heroRes->json('data.media.url');
    expect($heroFilename)->toStartWith('hero_image-')->toEndWith('.png');

    // 3. Upload favicon
    $favRes = $this->post('/api/v1/super-admin/cms/media', [
        'slot' => 'favicon',
        'file' => makeValidPngUpload('favicon.png'),
    ], ['Accept' => 'application/json']);

    $favRes->assertCreated();
    $favFilename = (string) $favRes->json('data.media.filename');
    $favUrl = (string) $favRes->json('data.media.url');
    expect($favFilename)->toStartWith('favicon-')->toEndWith('.png');

    // 4. Verify public /site reflects all three URLs immediately (Redis cache invalidated)
    $after = $this->getJson('/api/v1/public/site');
    $after->assertOk();
    expect($after->json('data.branding.logo_light_url'))->toBe($logoUrl);
    expect($after->json('data.branding.meta.logo_light_url'))->toBe($logoUrl);
    expect($after->json('data.branding.meta.logo_url'))->toBe($logoUrl);
    expect($after->json('data.branding.favicon_url'))->toBe($favUrl);
    expect($after->json('data.cms.media.hero_image'))->toBe($heroUrl);
    expect($after->json('data.cms.media'))->not->toHaveKey('storage_paths');

    // 5. Verify direct public media serving endpoint sets nosniff & immutable cache headers
    $serve = $this->get("/api/v1/public/cms-media/{$logoFilename}");
    $serve->assertOk();
    $serve->assertHeader('X-Content-Type-Options', 'nosniff');
    expect((string) $serve->headers->get('Content-Type'))->toContain('image/png');
    expect((string) $serve->headers->get('Cache-Control'))->toContain('immutable');

    // 6. Invalid / traversal-like filename returns 404
    $this->get('/api/v1/public/cms-media/not-a-valid-slot.png')->assertNotFound();
    $this->get('/api/v1/public/cms-media/..%2F.env')->assertNotFound();
});

test('Phase 22: rejects raw SVG, spoofed SVG-as-PNG, and disallowed MIME uploads with 422', function () {
    $admin = createSuperAdminForCmsTests();
    Sanctum::actingAs($admin, ['*'], 'super_admin');

    $svgPayload = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>';

    // Direct .svg upload
    $res1 = $this->post('/api/v1/super-admin/cms/media', [
        'slot' => 'logo_light',
        'file' => UploadedFile::fake()->createWithContent('xss.svg', $svgPayload),
    ], ['Accept' => 'application/json']);
    $res1->assertStatus(422);

    // SVG spoofed with .png extension
    $res2 = $this->post('/api/v1/super-admin/cms/media', [
        'slot' => 'hero_image',
        'file' => UploadedFile::fake()->createWithContent('fake.png', $svgPayload),
    ], ['Accept' => 'application/json']);
    $res2->assertStatus(422);

    // PHP / plain text payload
    $res3 = $this->post('/api/v1/super-admin/cms/media', [
        'slot' => 'favicon',
        'file' => UploadedFile::fake()->createWithContent('shell.php', '<?php echo "pwn"; ?>'),
    ], ['Accept' => 'application/json']);
    $res3->assertStatus(422);
});

test('Phase 22: deletes uploaded slot media, removes file from disk, and restores default null', function () {
    $admin = createSuperAdminForCmsTests();
    Sanctum::actingAs($admin, ['*'], 'super_admin');

    $upload = $this->post('/api/v1/super-admin/cms/media', [
        'slot' => 'hero_image',
        'file' => makeValidPngUpload('hero.png'),
    ], ['Accept' => 'application/json']);
    $upload->assertCreated();

    $filename = (string) $upload->json('data.media.filename');
    expect(Storage::disk('public')->exists("cms-media/hero_image/{$filename}"))->toBeTrue();

    $deleteRes = $this->deleteJson('/api/v1/super-admin/cms/media/hero_image');
    $deleteRes->assertOk();
    expect($deleteRes->json('data.url'))->toBeNull();

    expect(Storage::disk('public')->exists("cms-media/hero_image/{$filename}"))->toBeFalse();
    $this->get("/api/v1/public/cms-media/{$filename}")->assertNotFound();

    $siteRes = $this->getJson('/api/v1/public/site');
    $siteRes->assertOk();
    expect($siteRes->json('data.cms.media.hero_image'))->toBeNull();
});

test('Phase 22 (P1-10): saving CMS without branding.meta or cms_hero.highlights preserves vat_number and highlights', function () {
    $admin = createSuperAdminForCmsTests();
    Sanctum::actingAs($admin, ['*'], 'super_admin');

    $defaults = PlatformCacheService::defaultPlatformSettings();

    // Seed initial branding with custom VAT number & logo and hero with custom highlights
    PlatformSetting::query()->create([
        'key' => 'branding',
        'group' => 'branding',
        'value_ar' => $defaults['branding']['ar'],
        'value_en' => $defaults['branding']['en'],
        'meta' => array_merge($defaults['branding']['meta'], [
            'vat_number' => '310987654300003',
            'cr_number' => '1010998877',
            'logo_light_url' => 'http://localhost/api/v1/public/cms-media/logo_light-keep.png',
        ]),
        'updated_by' => $admin->id,
    ]);

    PlatformSetting::query()->create([
        'key' => 'cms_hero',
        'group' => 'cms_hero',
        'value_ar' => array_merge($defaults['cms_hero']['ar'], [
            'highlights' => ['ميزة محفوظة 1', 'ميزة محفوظة 2'],
        ]),
        'value_en' => array_merge($defaults['cms_hero']['en'], [
            'highlights' => ['Preserved Highlight 1', 'Preserved Highlight 2'],
        ]),
        'meta' => [],
        'updated_by' => $admin->id,
    ]);

    // Update branding & cms_hero WITHOUT passing vat_number, cr_number, logo_light_url, or highlights
    $updateRes = $this->putJson('/api/v1/super-admin/cms', [
        'settings' => [
            [
                'key' => 'branding',
                'group' => 'branding',
                'value_ar' => ['platform_name' => 'منصة الأعمال المحدّثة'],
                'value_en' => ['platform_name' => 'Updated Platform'],
                'meta' => ['primary_color' => '#1D4ED8'],
            ],
            [
                'key' => 'cms_hero',
                'group' => 'cms_hero',
                'value_ar' => ['title' => 'عنوان رئيسي جديد'],
                'value_en' => ['title' => 'New Main Headline'],
            ],
        ],
    ]);

    $updateRes->assertOk();

    $brandingRow = PlatformSetting::query()->where('key', 'branding')->firstOrFail();
    expect($brandingRow->meta['vat_number'])->toBe('310987654300003');
    expect($brandingRow->meta['cr_number'])->toBe('1010998877');
    expect($brandingRow->meta['logo_light_url'])->toBe('http://localhost/api/v1/public/cms-media/logo_light-keep.png');
    expect($brandingRow->meta['primary_color'])->toBe('#1D4ED8');

    $heroRow = PlatformSetting::query()->where('key', 'cms_hero')->firstOrFail();
    expect($heroRow->value_ar['title'])->toBe('عنوان رئيسي جديد');
    expect($heroRow->value_ar['highlights'])->toBe(['ميزة محفوظة 1', 'ميزة محفوظة 2']);
    expect($heroRow->value_en['highlights'])->toBe(['Preserved Highlight 1', 'Preserved Highlight 2']);
});

test('Phase 22: saving cms_layout visibility toggles immediately updates /api/v1/public/site', function () {
    $admin = createSuperAdminForCmsTests();
    Sanctum::actingAs($admin, ['*'], 'super_admin');

    // Warm cache with default visibility (all true)
    $initial = $this->getJson('/api/v1/public/site');
    $initial->assertOk();
    expect($initial->json('data.cms.visibility.pricing'))->toBeTrue();
    expect($initial->json('data.cms.visibility.faq'))->toBeTrue();

    // Hide pricing and faq sections
    $saveRes = $this->putJson('/api/v1/super-admin/cms', [
        'settings' => [
            [
                'key' => 'cms_layout',
                'group' => 'cms_layout',
                'value_ar' => ['title' => 'إعدادات ظهور الأقسام'],
                'value_en' => ['title' => 'Section Visibility'],
                'meta' => [
                    'visibility' => [
                        'pricing' => false,
                        'faq' => false,
                    ],
                ],
            ],
        ],
    ]);
    $saveRes->assertOk();

    // Confirm public endpoint reflects updated visibility immediately
    $after = $this->getJson('/api/v1/public/site');
    $after->assertOk();
    expect($after->json('data.cms.visibility.pricing'))->toBeFalse();
    expect($after->json('data.cms.visibility.faq'))->toBeFalse();
    expect($after->json('data.cms.visibility.hero'))->toBeTrue();
    expect($after->json('data.cms.visibility.sectors'))->toBeTrue();
});
