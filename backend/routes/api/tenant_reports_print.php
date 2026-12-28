<?php

use App\Http\Controllers\Api\V1\Tenant\Excel\ExcelController as TenantExcelController;
use App\Http\Controllers\Api\V1\Tenant\Print\DocumentPrintController as TenantDocumentPrintController;
use App\Http\Controllers\Api\V1\Tenant\Print\PrintTemplateController as TenantPrintTemplateController;
use App\Http\Controllers\Api\V1\Tenant\Reports\FinancialReportController as TenantFinancialReportController;
use Illuminate\Support\Facades\Route;

// Financial & ZATCA VAT Reports (Phase 8)
Route::prefix('reports')
    ->name('reports.')
    ->middleware('tenant.permission:reports.view')
    ->group(function (): void {
        Route::get('/income-statement', [TenantFinancialReportController::class, 'incomeStatement'])->name('income-statement');
        Route::get('/balance-sheet', [TenantFinancialReportController::class, 'balanceSheet'])->name('balance-sheet');
        Route::get('/cash-flow', [TenantFinancialReportController::class, 'cashFlow'])->name('cash-flow');
        Route::get('/vat-return', [TenantFinancialReportController::class, 'vatReturn'])->name('vat-return');
        Route::get('/branches-pos', [TenantFinancialReportController::class, 'branchesPos'])->name('branches-pos');
    });

// Drag-and-Drop Print Templates Studio (Phase 8 — Feature-gated + RLS-isolated)
Route::prefix('print-templates')
    ->name('print-templates.')
    ->middleware('tenant.feature:custom_print_templates')
    ->group(function (): void {
        Route::get('/', [TenantPrintTemplateController::class, 'index'])
            ->middleware('tenant.permission:print_templates.view')
            ->name('index');
        Route::post('/', [TenantPrintTemplateController::class, 'store'])
            ->middleware('tenant.permission:print_templates.manage')
            ->name('store');
        Route::get('/{printTemplate}', [TenantPrintTemplateController::class, 'show'])
            ->middleware('tenant.permission:print_templates.view')
            ->name('show');
        Route::put('/{printTemplate}', [TenantPrintTemplateController::class, 'update'])
            ->middleware('tenant.permission:print_templates.manage')
            ->name('update');
        Route::delete('/{printTemplate}', [TenantPrintTemplateController::class, 'destroy'])
            ->middleware('tenant.permission:print_templates.manage')
            ->name('destroy');
        Route::post('/{printTemplate}/set-default', [TenantPrintTemplateController::class, 'setDefault'])
            ->middleware('tenant.permission:print_templates.manage')
            ->name('set-default');
        Route::post('/{printTemplate}/duplicate', [TenantPrintTemplateController::class, 'duplicate'])
            ->middleware('tenant.permission:print_templates.manage')
            ->name('duplicate');
    });

// Document HTML Preview & Live Gotenberg 8 Arabic PDF Engine (Phase 8)
Route::prefix('print')
    ->name('print.')
    ->group(function (): void {
        Route::get('/invoices/{invoice}/html', [TenantDocumentPrintController::class, 'invoiceHtml'])
            ->middleware(['tenant.feature:invoicing_suite', 'tenant.permission:operations.invoices.view'])
            ->name('invoices.html');
        Route::get('/invoices/{invoice}/pdf', [TenantDocumentPrintController::class, 'invoicePdf'])
            ->middleware(['tenant.feature:invoicing_suite', 'tenant.permission:operations.invoices.view', 'throttle:heavy-io'])
            ->name('invoices.pdf');
        Route::get('/quotes/{quote}/html', [TenantDocumentPrintController::class, 'quoteHtml'])
            ->middleware(['tenant.feature:invoicing_suite', 'tenant.permission:operations.quotes.view'])
            ->name('quotes.html');
        Route::get('/quotes/{quote}/pdf', [TenantDocumentPrintController::class, 'quotePdf'])
            ->middleware(['tenant.feature:invoicing_suite', 'tenant.permission:operations.quotes.view', 'throttle:heavy-io'])
            ->name('quotes.pdf');
        Route::get('/reports/{reportType}/pdf', [TenantDocumentPrintController::class, 'reportPdf'])
            ->middleware(['tenant.permission:reports.export', 'throttle:heavy-io'])
            ->name('reports.pdf');
        Route::get('/purchase-orders/{purchaseOrder}/pdf', [TenantDocumentPrintController::class, 'purchaseOrderPdf'])
            ->middleware(['tenant.feature:inventory', 'tenant.feature:purchasing_suite', 'tenant.permission:purchasing.view', 'throttle:heavy-io'])
            ->name('purchase-orders.pdf');
        Route::get('/purchase-bills/{purchaseBill}/pdf', [TenantDocumentPrintController::class, 'purchaseBillPdf'])
            ->middleware(['tenant.feature:inventory', 'tenant.feature:purchasing_suite', 'tenant.permission:purchasing.view', 'throttle:heavy-io'])
            ->name('purchase-bills.pdf');
    });

// Smart Excel Import (Dry-Run Validation + Queue) & Styled RTL Export (Phase 8)
Route::prefix('excel')
    ->name('excel.')
    ->middleware('tenant.feature:excel_io')
    ->group(function (): void {
        Route::get('/templates/{dataset}', [TenantExcelController::class, 'downloadTemplate'])
            ->middleware('tenant.permission:excel.import')
            ->name('templates.download');
        Route::post('/import/preview', [TenantExcelController::class, 'previewImport'])
            ->middleware(['tenant.permission:excel.import', 'throttle:heavy-io'])
            ->name('import.preview');
        Route::get('/import/jobs', [TenantExcelController::class, 'listImportJobs'])
            ->middleware('tenant.permission:excel.import')
            ->name('import.jobs.index');
        Route::get('/import/jobs/{excelImportJob}', [TenantExcelController::class, 'showImportJob'])
            ->middleware('tenant.permission:excel.import')
            ->name('import.jobs.show');
        Route::post('/import/jobs/{excelImportJob}/commit', [TenantExcelController::class, 'commitImport'])
            ->middleware(['tenant.permission:excel.import', 'throttle:heavy-io'])
            ->name('import.jobs.commit');
        Route::get('/export/{dataset}', [TenantExcelController::class, 'exportDataset'])
            ->middleware(['tenant.permission:excel.export', 'throttle:heavy-io'])
            ->name('export');
    });
