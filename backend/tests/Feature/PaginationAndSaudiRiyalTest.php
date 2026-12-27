<?php

use App\Core\Tenancy\TenantContext;
use App\Models\Contact;
use App\Models\ContactLead;
use App\Models\Item;
use App\Models\Plan;
use App\Models\PlatformInvoice;
use App\Models\SuperAdmin;
use App\Models\SupportTicket;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Inventory\BarcodeLabelService;
use App\Services\Platform\PlatformInvoicePdfService;
use App\Services\TenantHub\TenantRbacService;
use App\Support\SaudiRiyalSvg;
use Illuminate\Support\Facades\Hash;

function seedPaginationTenant(string $slug = 'page-demo'): array
{
    $tenant = Tenant::query()->create([
        'name' => 'شركة الاختبار للترقيم',
        'slug' => $slug,
        'status' => Tenant::STATUS_ACTIVE,
        'locale' => 'ar',
        'currency' => 'SAR',
        'timezone' => 'Asia/Riyadh',
        'features' => array_merge(Plan::DEFAULT_FEATURES, [
            'accounting_core' => true,
            'inventory' => true,
            'pos_retail' => true,
        ]),
    ]);

    /** @var TenantContext $ctx */
    $ctx = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);

    $owner = $ctx->runForTenant($tenant, static function () use ($tenant, $rbac, $slug): User {
        $user = User::query()->create([
            'tenant_id' => $tenant->id,
            'name' => 'مالك الاختبار',
            'email' => "owner@{$slug}.test",
            'password' => Hash::make('Password123!'),
            'locale' => 'ar',
            'is_active' => true,
        ]);
        $rbac->provisionDefaultsForCurrentTenant($tenant, $user);

        return $user;
    });

    $token = $owner->createToken('test-suite', ['tenant', "tenant:{$tenant->id}"])->plainTextToken;

    return [$tenant, $owner, $token];
}

it('embeds official SAMA Saudi Riyal SVG and anti-clipping millimeter CSS in 50x25mm and 40x30mm barcode labels and platform invoice PDF HTML', function (): void {
    [$tenant, , $token] = seedPaginationTenant('sama-svg-co');

    /** @var TenantContext $ctx */
    $ctx = app(TenantContext::class);

    $item = $ctx->runForTenant($tenant, static fn (): Item => Item::query()->create([
        'tenant_id' => $tenant->id,
        'type' => Item::TYPE_PRODUCT,
        'item_structure' => Item::STRUCTURE_SIMPLE,
        'sku' => 'SAR-ITEM-01',
        'barcode' => '6281234500011',
        'name_ar' => 'جهاز قارئ باركود احترافي طويل الاسم جداً لاختبار عدم التقطّع',
        'name_en' => 'Pro Barcode Scanner',
        'sale_price' => '1290.0000',
        'cost_price' => '900.0000',
        'tax_inclusive' => false,
        'track_inventory' => true,
        'is_active' => true,
    ]));

    $preview50 = $this->withHeaders([
        'Authorization' => "Bearer {$token}",
        'X-Tenant-Slug' => $tenant->slug,
    ])->postJson('/api/v1/tenant/inventory/barcode-labels/preview', [
        'label_size' => '50x25mm',
        'show_company_name' => true,
        'show_item_name' => true,
        'show_price' => true,
        'show_expiry' => true,
        'items' => [
            ['item_id' => $item->id, 'quantity' => 2, 'expiry_date' => '2028-12-31'],
        ],
    ]);

    $preview50->assertOk();
    $html50 = (string) $preview50->json('data.html');

    // Official SAMA Saudi Riyal SVG embedded cleanly instead of plain SAR text
    expect($html50)->toContain(SaudiRiyalSvg::VIEWBOX);
    expect($html50)->toContain('data-currency-symbol="SAR"');
    expect($html50)->toContain('aria-label="ريال سعودي"');
    expect($html50)->toContain('1,483.50');
    expect($html50)->not->toContain('1,483.50 SAR');

    // Anti-clipping millimeter CSS rules + slim preview scrollbar
    expect($html50)->toContain('flex-direction: column');
    expect($html50)->toContain('justify-content: space-between');
    expect($html50)->toContain('height: 8.5mm');
    expect($html50)->toContain('text-overflow: ellipsis');
    expect($html50)->toContain('scrollbar-width: thin');

    // 40x30mm comfortable barcode height
    /** @var BarcodeLabelService $barcodeService */
    $barcodeService = app(BarcodeLabelService::class);
    $html40 = $ctx->runForTenant($tenant, static fn (): string => $barcodeService->renderLabelsHtml($tenant, [['item_id' => $item->id, 'quantity' => 1]], [
        'label_size' => '40x30mm',
    ]));
    expect($html40)->toContain('height: 10.5mm');
    expect($html40)->toContain(SaudiRiyalSvg::VIEWBOX);

    // Platform Invoice PDF HTML embeds SAMA Saudi Riyal SVG for SAR invoices
    $invoice = PlatformInvoice::query()->create([
        'invoice_number' => 'PINV-2026-9991',
        'tenant_id' => $tenant->id,
        'status' => PlatformInvoice::STATUS_ISSUED,
        'issue_date' => now()->toDateString(),
        'due_date' => now()->addDays(14)->toDateString(),
        'currency' => 'SAR',
        'subtotal' => '449.0000',
        'tax_rate' => '15.0000',
        'tax_amount' => '67.3500',
        'total' => '516.3500',
        'recipient_email' => 'billing@sama-svg-co.test',
        'line_items' => [
            ['description_ar' => 'اشتراك باقة الأعمال', 'description_en' => 'Business Plan', 'quantity' => '1', 'unit_price' => '449.00', 'total' => '449.00'],
        ],
    ]);

    $pdfHtml = app(PlatformInvoicePdfService::class)->renderHtml($invoice);
    expect($pdfHtml)->toContain(SaudiRiyalSvg::VIEWBOX);
    expect($pdfHtml)->toContain('data-currency-symbol="SAR"');
});

it('returns standardized meta pagination on tenant and super-admin list endpoints and caps per_page at 100', function (): void {
    [$tenant, , $tenantToken] = seedPaginationTenant('paginated-co');

    /** @var TenantContext $ctx */
    $ctx = app(TenantContext::class);

    // Create 15 items and 12 contacts under RLS tenant context
    $ctx->runForTenant($tenant, static function () use ($tenant): void {
        for ($i = 1; $i <= 15; $i++) {
            Item::query()->create([
                'tenant_id' => $tenant->id,
                'type' => Item::TYPE_PRODUCT,
                'item_structure' => Item::STRUCTURE_SIMPLE,
                'sku' => sprintf('SKU-%03d', $i),
                'name_ar' => "منتج رقم {$i}",
                'name_en' => "Product {$i}",
                'sale_price' => '100.0000',
                'cost_price' => '50.0000',
                'is_active' => true,
            ]);
        }

        for ($i = 1; $i <= 12; $i++) {
            Contact::query()->create([
                'tenant_id' => $tenant->id,
                'type' => 'customer',
                'code' => sprintf('CUS-%03d', $i),
                'name_ar' => "عميل {$i}",
                'name_en' => "Customer {$i}",
                'is_active' => true,
            ]);
        }
    });

    $headers = [
        'Authorization' => "Bearer {$tenantToken}",
        'X-Tenant-Slug' => $tenant->slug,
    ];

    // Page 1, per_page 10 on items -> 10 items, last_page 2, total 15
    $itemsPage1 = $this->withHeaders($headers)
        ->getJson('/api/v1/tenant/operations/items?page=1&per_page=10')
        ->assertOk()
        ->assertJsonPath('data.meta.current_page', 1)
        ->assertJsonPath('data.meta.per_page', 10)
        ->assertJsonPath('data.meta.last_page', 2)
        ->assertJsonPath('data.meta.total', 15)
        ->assertJsonPath('data.meta.from', 1)
        ->assertJsonPath('data.meta.to', 10);
    expect($itemsPage1->json('data.items'))->toHaveCount(10);

    // Page 2 -> 5 items
    $itemsPage2 = $this->withHeaders($headers)
        ->getJson('/api/v1/tenant/operations/items?page=2&per_page=10')
        ->assertOk()
        ->assertJsonPath('data.meta.current_page', 2)
        ->assertJsonPath('data.meta.from', 11)
        ->assertJsonPath('data.meta.to', 15);
    expect($itemsPage2->json('data.items'))->toHaveCount(5);

    // per_page > 100 is strictly clamped to 100
    $this->withHeaders($headers)
        ->getJson('/api/v1/tenant/operations/contacts?page=1&per_page=500')
        ->assertOk()
        ->assertJsonPath('data.meta.per_page', 100)
        ->assertJsonPath('data.meta.total', 12);

    // Super Admin endpoints return meta cleanly
    $admin = SuperAdmin::query()->create([
        'name' => 'مدير المنصة',
        'email' => 'sa-pagination@accounting.test',
        'password' => Hash::make('Password123!'),
        'is_active' => true,
    ]);
    $saToken = $admin->createToken('sa-test', ['super_admin'])->plainTextToken;

    $plan = Plan::query()->create([
        'code' => 'pg-plan',
        'name_ar' => 'باقة اختبار',
        'name_en' => 'Test Plan',
        'price_monthly' => '199.0000',
        'price_yearly' => '1990.0000',
        'currency' => 'SAR',
    ]);

    for ($i = 1; $i <= 3; $i++) {
        ContactLead::query()->create([
            'lead_number' => sprintf('LD-2026-90%d', $i),
            'inquiry_type' => ContactLead::TYPE_QUOTE_REQUEST,
            'name' => "Lead {$i}",
            'email' => "lead{$i}@example.test",
            'subject' => "Quote {$i}",
            'message' => 'Testing pagination',
            'interested_plan_id' => $plan->id,
            'status' => ContactLead::STATUS_NEW,
        ]);
    }

    $ctx->runAsSuperAdmin(static function (): void {
        for ($i = 1; $i <= 3; $i++) {
            SupportTicket::query()->create([
                'ticket_number' => sprintf('TKT-2026-90%d', $i),
                'source' => SupportTicket::SOURCE_WEBSITE,
                'requester_name' => "Visitor {$i}",
                'requester_email' => "v{$i}@example.test",
                'department' => 'sales',
                'priority' => 'medium',
                'status' => 'open',
                'subject' => "Ticket {$i}",
            ]);
        }
    });

    $saHeaders = ['Authorization' => "Bearer {$saToken}"];

    $this->withHeaders($saHeaders)
        ->getJson('/api/v1/super-admin/tenants?page=1&per_page=10')
        ->assertOk()
        ->assertJsonPath('data.meta.current_page', 1)
        ->assertJsonPath('data.meta.per_page', 10)
        ->assertJsonPath('data.meta.total', 1);

    $this->withHeaders($saHeaders)
        ->getJson('/api/v1/super-admin/leads?page=1&per_page=2')
        ->assertOk()
        ->assertJsonPath('data.meta.current_page', 1)
        ->assertJsonPath('data.meta.per_page', 2)
        ->assertJsonPath('data.meta.last_page', 2)
        ->assertJsonPath('data.meta.total', 3);

    $this->withHeaders($saHeaders)
        ->getJson('/api/v1/super-admin/tickets?page=1&per_page=2')
        ->assertOk()
        ->assertJsonPath('data.meta.current_page', 1)
        ->assertJsonPath('data.meta.per_page', 2)
        ->assertJsonPath('data.meta.total', 3);

    $this->withHeaders($saHeaders)
        ->getJson('/api/v1/super-admin/invoices?page=1&per_page=10')
        ->assertOk()
        ->assertJsonPath('data.meta.current_page', 1)
        ->assertJsonPath('data.meta.per_page', 10);
});
