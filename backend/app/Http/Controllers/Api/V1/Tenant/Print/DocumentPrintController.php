<?php

namespace App\Http\Controllers\Api\V1\Tenant\Print;

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\Invoice;
use App\Models\PrintTemplate;
use App\Models\PurchaseBill;
use App\Models\PurchaseOrder;
use App\Models\Quote;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Print\GotenbergPdfService;
use App\Services\Print\PrintTemplateRendererService;
use App\Services\Reports\FinancialReportService;
use App\Services\Tenancy\BranchScopeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class DocumentPrintController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly PrintTemplateRendererService $renderer,
        private readonly GotenbergPdfService $pdfService,
        private readonly FinancialReportService $reportService,
        private readonly BranchScopeService $branchScope,
    ) {}

    public function invoiceHtml(Request $request, Invoice $invoice): Response
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $invoice->branch_id);

        $template = $this->renderer->resolveTemplate(
            PrintTemplate::DOC_INVOICE_A4,
            $request->query('template_id') ? (string) $request->query('template_id') : null
        );
        $html = $this->renderer->renderInvoiceHtml($invoice, $template);

        return response($html, 200, [
            'Content-Type' => 'text/html; charset=UTF-8',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function invoicePdf(Request $request, Invoice $invoice): Response
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $invoice->branch_id);

        $template = $this->renderer->resolveTemplate(
            PrintTemplate::DOC_INVOICE_A4,
            $request->query('template_id') ? (string) $request->query('template_id') : null
        );
        $html = $this->renderer->renderInvoiceHtml($invoice, $template);
        $pdfBytes = $this->pdfService->htmlToPdf($html, $template->paper_size, $template->orientation);

        $safeNumber = preg_replace('/[^A-Za-z0-9_-]/', '_', $invoice->invoice_number) ?: 'invoice';

        return response($pdfBytes, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "inline; filename=\"{$safeNumber}.pdf\"",
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function quoteHtml(Request $request, Quote $quote): Response
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $quote->branch_id);

        $template = $this->renderer->resolveTemplate(
            PrintTemplate::DOC_QUOTE_A4,
            $request->query('template_id') ? (string) $request->query('template_id') : null
        );
        $html = $this->renderer->renderQuoteHtml($quote, $template);

        return response($html, 200, [
            'Content-Type' => 'text/html; charset=UTF-8',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function quotePdf(Request $request, Quote $quote): Response
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $quote->branch_id);

        $template = $this->renderer->resolveTemplate(
            PrintTemplate::DOC_QUOTE_A4,
            $request->query('template_id') ? (string) $request->query('template_id') : null
        );
        $html = $this->renderer->renderQuoteHtml($quote, $template);
        $pdfBytes = $this->pdfService->htmlToPdf($html, $template->paper_size, $template->orientation);

        $safeNumber = preg_replace('/[^A-Za-z0-9_-]/', '_', $quote->quote_number) ?: 'quote';

        return response($pdfBytes, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "inline; filename=\"{$safeNumber}.pdf\"",
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function reportPdf(Request $request, string $reportType): Response|JsonResponse
    {
        $allowed = ['income_statement', 'balance_sheet', 'cash_flow', 'vat_return', 'branches_pos'];
        if (! in_array($reportType, $allowed, true)) {
            return ApiResponse::error("Unsupported financial report type [{$reportType}].", 422);
        }

        $validated = $request->validate([
            'from_date' => ['nullable', 'date_format:Y-m-d'],
            'to_date' => ['nullable', 'date_format:Y-m-d'],
            'as_of_date' => ['nullable', 'date_format:Y-m-d'],
            'branch_id' => ['nullable', 'uuid'],
            'template_id' => ['nullable', 'uuid'],
        ]);

        /** @var User $actor */
        $actor = $request->user('tenant');
        $scope = $this->branchScope->resolveReportBranchFilter($actor, $validated['branch_id'] ?? null);

        $fromDate = $validated['from_date'] ?? now()->startOfYear()->toDateString();
        $toDate = $validated['to_date'] ?? now()->toDateString();
        $asOfDate = $validated['as_of_date'] ?? $toDate;
        $branchId = $scope['branch_id'];
        $allowedBranchIds = $scope['allowed_branch_ids'];

        $reportData = match ($reportType) {
            'income_statement' => $this->reportService->getIncomeStatement($fromDate, $toDate, $branchId, null, $allowedBranchIds),
            'balance_sheet' => $this->reportService->getBalanceSheet($asOfDate, $branchId, $allowedBranchIds),
            'cash_flow' => $this->reportService->getCashFlowStatement($fromDate, $toDate, $branchId, $allowedBranchIds),
            'vat_return' => $this->reportService->getVatReturnReport($fromDate, $toDate, $branchId, $allowedBranchIds),
            'branches_pos' => $this->reportService->getBranchAndPosReport($fromDate, $toDate, $branchId, $allowedBranchIds),
        };

        $template = $this->renderer->resolveTemplate(
            PrintTemplate::DOC_REPORT_A4,
            $validated['template_id'] ?? null
        );
        $html = $this->renderer->renderReportHtml($reportType, $reportData, $template);
        $pdfBytes = $this->pdfService->htmlToPdf($html, $template->paper_size, $template->orientation);

        return response($pdfBytes, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "inline; filename=\"{$reportType}.pdf\"",
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function purchaseOrderPdf(Request $request, PurchaseOrder $purchaseOrder): Response
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $purchaseOrder->branch_id);

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        $purchaseOrder->load(['branch', 'contact', 'costCenter', 'lines.item']);

        $html = $this->renderPurchasingHtml(
            tenant: $tenant,
            titleAr: 'أمر شراء مخزني',
            titleEn: 'PURCHASE ORDER',
            docNumber: $purchaseOrder->po_number,
            docDate: $purchaseOrder->order_date->format('Y-m-d'),
            secondaryDateLabel: 'تاريخ التسليم المتوقع | Expected Date',
            secondaryDate: $purchaseOrder->expected_date?->format('Y-m-d') ?? '—',
            supplierName: $purchaseOrder->contact?->name_ar ?? '—',
            supplierVat: $purchaseOrder->contact?->vat_number ?? '—',
            branchName: $purchaseOrder->branch?->name_ar ?? '—',
            currency: $purchaseOrder->currency,
            subtotal: (string) $purchaseOrder->subtotal,
            discountTotal: (string) $purchaseOrder->discount_total,
            taxableAmount: (string) $purchaseOrder->taxable_amount,
            taxTotal: (string) $purchaseOrder->tax_total,
            total: (string) $purchaseOrder->total,
            notes: $purchaseOrder->notes,
            lines: $purchaseOrder->lines->map(static fn ($l): array => [
                'sku' => $l->item?->sku ?? '—',
                'description' => $l->description,
                'batch' => null,
                'quantity' => (string) $l->quantity,
                'unit_cost' => (string) $l->unit_cost,
                'tax_amount' => (string) $l->tax_amount,
                'total' => (string) $l->total,
            ])->all(),
        );

        $pdfBytes = $this->pdfService->htmlToPdf($html, 'A4', 'portrait');
        $safeNumber = preg_replace('/[^A-Za-z0-9_-]/', '_', $purchaseOrder->po_number) ?: 'purchase_order';

        return response($pdfBytes, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "inline; filename=\"{$safeNumber}.pdf\"",
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function purchaseBillPdf(Request $request, PurchaseBill $purchaseBill): Response
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $purchaseBill->branch_id);

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        $purchaseBill->load(['branch', 'contact', 'costCenter', 'lines.item', 'lines.batch']);

        $html = $this->renderPurchasingHtml(
            tenant: $tenant,
            titleAr: 'فاتورة مشتريات مخزنية',
            titleEn: 'INVENTORY PURCHASE BILL',
            docNumber: $purchaseBill->bill_number,
            docDate: $purchaseBill->bill_date->format('Y-m-d'),
            secondaryDateLabel: 'تاريخ الاستحقاق | Due Date',
            secondaryDate: $purchaseBill->due_date?->format('Y-m-d') ?? '—',
            supplierName: $purchaseBill->contact?->name_ar ?? '—',
            supplierVat: $purchaseBill->contact?->vat_number ?? '—',
            branchName: $purchaseBill->branch?->name_ar ?? '—',
            currency: $purchaseBill->currency,
            subtotal: (string) $purchaseBill->subtotal,
            discountTotal: (string) $purchaseBill->discount_total,
            taxableAmount: (string) $purchaseBill->taxable_amount,
            taxTotal: (string) $purchaseBill->tax_total,
            total: (string) $purchaseBill->total,
            notes: $purchaseBill->notes,
            lines: $purchaseBill->lines->map(static fn ($l): array => [
                'sku' => $l->item?->sku ?? '—',
                'description' => $l->description,
                'batch' => $l->batch_number ? ($l->batch_number.($l->expiry_date ? ' / '.$l->expiry_date->format('Y-m-d') : '')) : null,
                'quantity' => (string) $l->quantity,
                'unit_cost' => (string) $l->unit_cost,
                'tax_amount' => (string) $l->tax_amount,
                'total' => (string) $l->total,
            ])->all(),
        );

        $pdfBytes = $this->pdfService->htmlToPdf($html, 'A4', 'portrait');
        $safeNumber = preg_replace('/[^A-Za-z0-9_-]/', '_', $purchaseBill->bill_number) ?: 'purchase_bill';

        return response($pdfBytes, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "inline; filename=\"{$safeNumber}.pdf\"",
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /**
     * @param  list<array{sku: string, description: string, batch: ?string, quantity: string, unit_cost: string, tax_amount: string, total: string}>  $lines
     */
    private function renderPurchasingHtml(
        Tenant $tenant,
        string $titleAr,
        string $titleEn,
        string $docNumber,
        string $docDate,
        string $secondaryDateLabel,
        string $secondaryDate,
        string $supplierName,
        string $supplierVat,
        string $branchName,
        string $currency,
        string $subtotal,
        string $discountTotal,
        string $taxableAmount,
        string $taxTotal,
        string $total,
        ?string $notes,
        array $lines
    ): string {
        $rawBrandColor = (string) (data_get($tenant->branding, 'primary_color') ?: '#0F766E');
        $brandColor = preg_match('/^#[0-9A-Fa-f]{6}$/', $rawBrandColor) === 1 ? $rawBrandColor : '#0F766E';
        $companyAr = e((string) (data_get($tenant->settings, 'name_ar') ?: $tenant->name));
        $companyEn = e((string) (data_get($tenant->settings, 'name_en') ?: $tenant->name));
        $companyVat = e((string) (data_get($tenant->settings, 'vat_number') ?: '—'));

        $safeTitleAr = e($titleAr);
        $safeTitleEn = e($titleEn);
        $safeDocNumber = e($docNumber);
        $safeDocDate = e($docDate);
        $safeSecondaryDateLabel = e($secondaryDateLabel);
        $safeSecondaryDate = e($secondaryDate);
        $safeSupplierName = e($supplierName);
        $safeSupplierVat = e($supplierVat);
        $safeBranchName = e($branchName);
        $safeCurrency = e($currency);
        $safeSubtotal = e($subtotal);
        $safeDiscountTotal = e($discountTotal);
        $safeTaxableAmount = e($taxableAmount);
        $safeTaxTotal = e($taxTotal);
        $safeTotal = e($total);

        $rowsHtml = '';
        foreach ($lines as $idx => $line) {
            $batchInfo = $line['batch'] ? '<div style="font-size:10px;color:#475569;margin-top:2px;">'.e($line['batch']).'</div>' : '';
            $rowsHtml .= sprintf(
                '<tr><td>%d</td><td style="font-family:monospace;">%s</td><td>%s%s</td><td class="num">%s</td><td class="num">%s</td><td class="num">%s</td><td class="num"><strong>%s</strong></td></tr>',
                $idx + 1,
                e($line['sku']),
                e($line['description']),
                $batchInfo,
                number_format((float) $line['quantity'], 2),
                number_format((float) $line['unit_cost'], 2),
                number_format((float) $line['tax_amount'], 2),
                number_format((float) $line['total'], 2),
            );
        }

        $notesHtml = $notes
            ? '<div style="margin-top:16px;padding:10px 12px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;font-size:12px;"><strong>ملاحظات | Notes:</strong> '.e($notes).'</div>'
            : '';

        return <<<HTML
<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<style>
  body { font-family: 'Noto Sans Arabic', 'Noto Kufi Arabic', 'DejaVu Sans', sans-serif; color: #0f172a; margin: 0; padding: 20px; font-size: 12px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid {$brandColor}; padding-bottom: 14px; margin-bottom: 18px; }
  .title { font-size: 20px; font-weight: 700; color: {$brandColor}; margin: 0; }
  .subtitle { font-size: 11px; color: #64748b; margin-top: 2px; }
  .meta-grid { display: table; width: 100%; border-collapse: separate; border-spacing: 8px 0; margin-bottom: 16px; }
  .meta-box { display: table-cell; width: 50%; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; background: #f8fafc; vertical-align: top; }
  table.lines { width: 100%; border-collapse: collapse; margin-top: 10px; }
  table.lines th { background: {$brandColor}; color: #ffffff; padding: 8px; text-align: right; font-size: 11px; }
  table.lines td { border-bottom: 1px solid #e2e8f0; padding: 8px; font-size: 11px; }
  .num { text-align: left; font-variant-numeric: tabular-nums; direction: ltr; }
  .totals { width: 290px; margin-right: auto; margin-top: 16px; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; }
  .tot-row { display: flex; justify-content: space-between; padding: 4px 0; }
  .tot-grand { border-top: 2px solid {$brandColor}; margin-top: 6px; padding-top: 8px; font-weight: 700; font-size: 14px; color: {$brandColor}; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div style="font-size:17px;font-weight:700;">{$companyAr}</div>
      <div class="subtitle">{$companyEn} · الرقم الضريبي: {$companyVat}</div>
    </div>
    <div style="text-align:left;">
      <div class="title">{$safeTitleAr}</div>
      <div class="subtitle">{$safeTitleEn}</div>
      <div style="font-family:monospace;font-weight:700;margin-top:4px;">{$safeDocNumber}</div>
    </div>
  </div>
  <div class="meta-grid">
    <div class="meta-box">
      <div style="font-weight:700;margin-bottom:4px;">بيانات المورد | Supplier</div>
      <div>{$safeSupplierName}</div>
      <div class="subtitle">الرقم الضريبي: {$safeSupplierVat}</div>
      <div class="subtitle">الفرع المستلم: {$safeBranchName}</div>
    </div>
    <div class="meta-box">
      <div style="font-weight:700;margin-bottom:4px;">بيانات المستند | Document Info</div>
      <div>التاريخ | Date: <strong>{$safeDocDate}</strong></div>
      <div>{$safeSecondaryDateLabel}: <strong>{$safeSecondaryDate}</strong></div>
      <div>العملة | Currency: <strong>{$safeCurrency}</strong></div>
    </div>
  </div>
  <table class="lines">
    <thead>
      <tr>
        <th style="width:28px;">#</th>
        <th>رمز الصنف</th>
        <th>الوصف والتشغيلة</th>
        <th class="num">الكمية</th>
        <th class="num">تكلفة الوحدة</th>
        <th class="num">الضريبة</th>
        <th class="num">الإجمالي</th>
      </tr>
    </thead>
    <tbody>{$rowsHtml}</tbody>
  </table>
  <div class="totals">
    <div class="tot-row"><span>المجموع الفرعي | Subtotal</span><span class="num">{$safeSubtotal} {$safeCurrency}</span></div>
    <div class="tot-row"><span>الخصم | Discount</span><span class="num">{$safeDiscountTotal} {$safeCurrency}</span></div>
    <div class="tot-row"><span>الخاضع للضريبة | Taxable</span><span class="num">{$safeTaxableAmount} {$safeCurrency}</span></div>
    <div class="tot-row"><span>ضريبة المدخلات | Input VAT</span><span class="num">{$safeTaxTotal} {$safeCurrency}</span></div>
    <div class="tot-row tot-grand"><span>الإجمالي النهائي | Total</span><span class="num">{$safeTotal} {$safeCurrency}</span></div>
  </div>
  {$notesHtml}
</body>
</html>
HTML;
    }
}
