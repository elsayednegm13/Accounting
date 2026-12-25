<?php

use App\Core\Tenancy\TenantContext;
use App\Models\Branch;
use App\Models\Contact;
use App\Models\PrintTemplate;
use App\Models\TaxRate;
use App\Models\Tenant;
use Illuminate\Http\UploadedFile;

it('manages drag-and-drop print templates, generates real Gotenberg 8 Arabic PDFs with ZATCA SVG QR, enforces RLS and feature flags, and exposes thermal template to POS bootstrap', function (): void {
    [$tenantA, $ownerA, $headersA] = setupPhase8Tenant('p8-print-a');
    [$tenantB, $ownerB, $headersB] = setupPhase8Tenant('p8-print-b');
    $context = app(TenantContext::class);

    // 1. All 4 default system templates seeded automatically
    $listRes = $this->getJson('/api/v1/tenant/print-templates', $headersA)->assertOk();
    expect($listRes->json('data.templates'))->toHaveCount(4);

    // 2. Upload private PNG stamp & create a custom Invoice A4 template with reordered blocks and set as default
    $pngBytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=');
    $tmpStamp = UploadedFile::fake()->createWithContent('company-stamp.png', $pngBytes);
    $uploadRes = $this->post('/api/v1/tenant/files', [
        'file' => $tmpStamp,
        'category' => 'document',
    ], $headersA)->assertCreated();
    $stampFileId = $uploadRes->json('data.file.id');

    $customSchema = [
        'theme' => [
            'primary_color' => '#1D4ED8',
            'font_size_px' => 12,
            'header_align' => 'start',
            'show_borders' => true,
        ],
        'blocks' => [
            ['id' => 'b1', 'type' => 'company_header', 'visible' => true, 'props' => ['show_logo' => true, 'show_vat' => true, 'show_cr' => true]],
            ['id' => 'b2', 'type' => 'document_meta', 'visible' => true, 'props' => ['show_hijri' => true, 'show_due_date' => true, 'show_zatca_icv' => true]],
            ['id' => 'b3', 'type' => 'customer_info', 'visible' => true, 'props' => ['show_vat' => true, 'show_phone' => true]],
            ['id' => 'b4', 'type' => 'items_table', 'visible' => true, 'props' => ['columns' => ['description', 'quantity', 'unit_price', 'tax_amount', 'total']]],
            ['id' => 'b5', 'type' => 'totals_and_qr', 'visible' => true, 'props' => ['show_qr' => true, 'qr_size' => 140, 'show_paid_balance' => true]],
            ['id' => 'b6', 'type' => 'stamp_and_signature', 'visible' => true, 'props' => ['show_stamp' => true, 'show_signature' => false]],
            ['id' => 'b7', 'type' => 'footer_notes', 'visible' => true, 'props' => ['text_ar' => 'تذييل مخصص للفاتورة الضريبية', 'text_en' => 'Custom ZATCA Invoice Footer']],
        ],
    ];

    $createRes = $this->postJson('/api/v1/tenant/print-templates', [
        'document_type' => PrintTemplate::DOC_INVOICE_A4,
        'name_ar' => 'قالب فاتورة مخصص مع الختم',
        'name_en' => 'Custom Stamped Invoice',
        'preset_key' => 'modern_minimal',
        'paper_size' => 'A4',
        'orientation' => 'portrait',
        'language_mode' => 'bilingual',
        'is_default' => true,
        'schema_json' => $customSchema,
        'stamp_file_id' => $stampFileId,
    ], $headersA)->assertCreated();
    $customTemplateId = $createRes->json('data.id');

    // Duplicate & delete non-default copy cleanly
    $dupRes = $this->postJson("/api/v1/tenant/print-templates/{$customTemplateId}/duplicate", [], $headersA)->assertCreated();
    $copyId = $dupRes->json('data.id');
    $this->deleteJson("/api/v1/tenant/print-templates/{$copyId}", [], $headersA)->assertOk();

    // 3. Cross-tenant RLS isolation: Tenant B cannot inspect or modify Tenant A's template
    $this->getJson("/api/v1/tenant/print-templates/{$customTemplateId}", $headersB)->assertNotFound();

    // 4. Create & Post a ZATCA B2B Invoice -> inspect HTML (contains inline SVG QR & Arabic footer) + LIVE Gotenberg 8 PDF!
    $meta = $context->runForTenant($tenantA, static function (): array {
        $branch = Branch::query()->orderByDesc('is_main')->firstOrFail();
        $vat15 = TaxRate::query()->where('code', 'VAT15')->firstOrFail();
        $customer = Contact::query()->create([
            'type' => 'customer',
            'code' => 'CUST-PDF-1',
            'name_ar' => 'مؤسسة الطباعة العربية',
            'name_en' => 'Arabic Printing Est.',
            'vat_number' => '310111222300003',
        ]);

        return ['branch' => $branch, 'vat15' => $vat15, 'customer' => $customer];
    });

    $invRes = $this->postJson('/api/v1/tenant/operations/invoices', [
        'branch_id' => $meta['branch']->id,
        'contact_id' => $meta['customer']->id,
        'invoice_type' => 'b2b',
        'issue_date' => now()->toDateString(),
        'lines' => [[
            'description' => 'باقة تصميم قوالب الطباعة الاحترافية',
            'quantity' => '2',
            'unit_price' => '500.0000',
            'tax_rate_id' => $meta['vat15']->id,
        ]],
    ], $headersA)->assertCreated();
    $invoiceId = $invRes->json('data.invoice.id');
    $this->postJson("/api/v1/tenant/operations/invoices/{$invoiceId}/post", [], $headersA)->assertOk();

    $htmlRes = $this->get("/api/v1/tenant/print/invoices/{$invoiceId}/html", $headersA)->assertOk();
    $html = (string) $htmlRes->getContent();
    expect($html)->toContain('<svg')
        ->and($html)->toContain('تذييل مخصص للفاتورة الضريبية')
        ->and($html)->toContain('data:image/png;base64,');

    // Live Gotenberg 8 Chromium Arabic PDF conversion for Invoice
    $pdfRes = $this->get("/api/v1/tenant/print/invoices/{$invoiceId}/pdf", $headersA)->assertOk();
    $pdfBytes = (string) $pdfRes->getContent();
    expect($pdfRes->headers->get('Content-Type'))->toContain('application/pdf')
        ->and(str_starts_with($pdfBytes, '%PDF-'))->toBeTrue()
        ->and(strlen($pdfBytes))->toBeGreaterThan(5000);

    // Live Gotenberg 8 Chromium Arabic PDF conversion for Financial Report (VAT Return)
    $reportPdfRes = $this->get('/api/v1/tenant/print/reports/vat_return/pdf', $headersA)->assertOk();
    $reportPdfBytes = (string) $reportPdfRes->getContent();
    expect($reportPdfRes->headers->get('Content-Type'))->toContain('application/pdf')
        ->and(str_starts_with($reportPdfBytes, '%PDF-'))->toBeTrue()
        ->and(strlen($reportPdfBytes))->toBeGreaterThan(5000);

    // 5. POS bootstrap-snapshot includes default thermal_receipt_80mm template
    $posBoot = $this->getJson('/api/v1/tenant/pos/bootstrap-snapshot', $headersA)->assertOk();
    expect($posBoot->json('data.thermal_template.document_type'))->toBe(PrintTemplate::DOC_THERMAL_80MM)
        ->and($posBoot->json('data.thermal_template.is_default'))->toBeTrue();

    // 6. Feature flag disabled returns 403
    [$tenantNoPrint, , $headersNoPrint] = setupPhase8Tenant('p8-no-print', ['custom_print_templates' => false]);
    $this->getJson('/api/v1/tenant/print-templates', $headersNoPrint)->assertForbidden();
});
