<?php

use App\Core\Tenancy\TenantContext;
use App\Jobs\CommitExcelImportJob;
use App\Models\AuditLog;
use App\Models\Item;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Queue;
use PhpOffice\PhpSpreadsheet\IOFactory;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;

function buildXlsxBinary(array $rows): string
{
    $spreadsheet = new Spreadsheet;
    $sheet = $spreadsheet->getActiveSheet();
    $sheet->fromArray($rows, null, 'A1');
    $writer = new Xlsx($spreadsheet);
    $stream = fopen('php://temp', 'r+b');
    $writer->save($stream);
    rewind($stream);
    $binary = (string) stream_get_contents($stream);
    fclose($stream);
    $spreadsheet->disconnectWorksheets();

    return $binary;
}

it('downloads valid RTL Excel templates, enforces Dry-Run preview validation before commit, supports async queue dispatch, exports styled .xlsx files, and enforces feature flag & RLS', function (): void {
    [$tenantA, $ownerA, $headersA] = setupPhase8Tenant('p8-excel-a');
    [$tenantB, $ownerB, $headersB] = setupPhase8Tenant('p8-excel-b');
    $context = app(TenantContext::class);

    // 1. Download Items Excel template -> verify valid PK zip/.xlsx signature & 2 RTL sheets
    $tplRes = $this->get('/api/v1/tenant/excel/templates/items?locale=ar', $headersA)->assertOk();
    $tplBytes = (string) $tplRes->getContent();
    expect(str_starts_with($tplBytes, 'PK'))->toBeTrue();

    $tmpPath = tempnam(sys_get_temp_dir(), 'tpl_');
    file_put_contents($tmpPath, $tplBytes);
    $loadedTpl = IOFactory::load($tmpPath);
    @unlink($tmpPath);
    expect($loadedTpl->getSheetCount())->toBe(2)
        ->and($loadedTpl->getSheet(0)->getRightToLeft())->toBeTrue();
    $loadedTpl->disconnectWorksheets();

    // 2. Build .xlsx with 2 valid items + 1 invalid item (negative sale_price & missing SKU) -> Dry-Run Preview
    $importBytes = buildXlsxBinary([
        ['sku', 'name_ar', 'name_en', 'type', 'sale_price', 'cost_price', 'barcode', 'tax_code'],
        ['IMP-101', 'قهوة عربية فاخرة', 'Premium Arabic Coffee', 'product', '65.50', '30.00', '6281000010101', 'VAT15'],
        ['IMP-102', 'خدمة توصيل سريع', 'Express Delivery Service', 'service', '25.00', '0.00', '', 'VAT15'],
        ['', 'صنف غير صالح', 'Invalid Item', 'product', '-15.00', '0.00', '', 'VAT15'],
    ]);

    $upload = UploadedFile::fake()->createWithContent('items-batch.xlsx', $importBytes);
    $previewRes = $this->post('/api/v1/tenant/excel/import/preview', [
        'dataset' => 'items',
        'file' => $upload,
    ], $headersA)->assertCreated();

    $jobId = $previewRes->json('data.id');
    expect($previewRes->json('data.status'))->toBe('previewed')
        ->and($previewRes->json('data.total_rows'))->toBe(3)
        ->and($previewRes->json('data.valid_rows'))->toBe(2)
        ->and($previewRes->json('data.error_rows'))->toBe(1)
        ->and(count($previewRes->json('data.row_errors')))->toBeGreaterThanOrEqual(2);

    // Confirm ZERO production records were inserted during Dry-Run!
    $countAfterPreview = $context->runForTenant($tenantA, static fn (): int => Item::query()->whereIn('sku', ['IMP-101', 'IMP-102'])->count());
    expect($countAfterPreview)->toBe(0);

    // 3. Cross-tenant RLS blocks Tenant B from viewing Tenant A's import job
    $this->getJson("/api/v1/tenant/excel/import/jobs/{$jobId}", $headersB)->assertNotFound();

    // 4. Commit without skip_errors is strictly blocked (422)
    $this->postJson("/api/v1/tenant/excel/import/jobs/{$jobId}/commit", [
        'skip_errors' => false,
    ], $headersA)->assertStatus(422);

    // 5. Commit with skip_errors=true imports the 2 valid rows atomically + writes immutable audit_log
    $commitRes = $this->postJson("/api/v1/tenant/excel/import/jobs/{$jobId}/commit", [
        'skip_errors' => true,
    ], $headersA)->assertOk();

    expect($commitRes->json('data.queued'))->toBeFalse()
        ->and($commitRes->json('data.job.status'))->toBe('completed')
        ->and($commitRes->json('data.job.imported_rows'))->toBe(2)
        ->and($commitRes->json('data.job.skipped_rows'))->toBe(1);

    $importedItems = $context->runForTenant($tenantA, static fn (): array => Item::query()->whereIn('sku', ['IMP-101', 'IMP-102'])->orderBy('sku')->pluck('sale_price', 'sku')->all());
    expect($importedItems)->toBe([
        'IMP-101' => '65.5000',
        'IMP-102' => '25.0000',
    ]);

    $auditExists = $context->runForTenant($tenantA, static fn (): bool => AuditLog::query()
        ->where('event', 'excel.import.committed')
        ->where('auditable_id', $jobId)
        ->exists());
    expect($auditExists)->toBeTrue();

    // 6. Verify Async Queue dispatch for Contacts import when async=true
    Queue::fake();
    $contactsBytes = buildXlsxBinary([
        ['code', 'name_ar', 'name_en', 'type', 'email', 'vat_number'],
        ['C-IMP-01', 'عميل الاستيراد', 'Imported Client', 'customer', 'client@imported.sa', '310555444300003'],
    ]);
    $contactsPreview = $this->post('/api/v1/tenant/excel/import/preview', [
        'dataset' => 'contacts',
        'file' => UploadedFile::fake()->createWithContent('contacts.xlsx', $contactsBytes),
    ], $headersA)->assertCreated();
    $contactsJobId = $contactsPreview->json('data.id');

    $this->postJson("/api/v1/tenant/excel/import/jobs/{$contactsJobId}/commit", [
        'skip_errors' => false,
        'async' => true,
    ], $headersA)->assertStatus(202);

    Queue::assertPushed(CommitExcelImportJob::class, static fn (CommitExcelImportJob $job): bool => $job->tenantId === $tenantA->id && $job->importJobId === $contactsJobId);

    // 7. Export styled RTL .xlsx datasets (items, vat_return, trial_balance) and verify via PhpSpreadsheet
    foreach (['items', 'vat_return', 'trial_balance'] as $dataset) {
        $expRes = $this->get("/api/v1/tenant/excel/export/{$dataset}?locale=ar", $headersA)->assertOk();
        $expBytes = (string) $expRes->getContent();
        expect(str_starts_with($expBytes, 'PK'))->toBeTrue();

        $expTmp = tempnam(sys_get_temp_dir(), 'exp_');
        file_put_contents($expTmp, $expBytes);
        $wb = IOFactory::load($expTmp);
        @unlink($expTmp);

        $sheet = $wb->getActiveSheet();
        expect($sheet->getRightToLeft())->toBeTrue();
        if ($dataset === 'items') {
            $values = $sheet->toArray();
            expect(count($values))->toBeGreaterThanOrEqual(3);
        }
        $wb->disconnectWorksheets();
    }

    // 8. Feature flag `excel_io = false` returns 403
    [, , $headersNoExcel] = setupPhase8Tenant('p8-no-excel', ['excel_io' => false]);
    $this->get('/api/v1/tenant/excel/export/items', $headersNoExcel)->assertForbidden();
});
