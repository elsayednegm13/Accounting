<?php

namespace App\Http\Controllers\Api\V1\Tenant\Print;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\Invoice;
use App\Models\PrintTemplate;
use App\Models\Quote;
use App\Services\Print\GotenbergPdfService;
use App\Services\Print\PrintTemplateRendererService;
use App\Services\Reports\FinancialReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class DocumentPrintController extends Controller
{
    public function __construct(
        private readonly PrintTemplateRendererService $renderer,
        private readonly GotenbergPdfService $pdfService,
        private readonly FinancialReportService $reportService,
    ) {}

    public function invoiceHtml(Request $request, Invoice $invoice): Response
    {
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

        $fromDate = $validated['from_date'] ?? now()->startOfYear()->toDateString();
        $toDate = $validated['to_date'] ?? now()->toDateString();
        $asOfDate = $validated['as_of_date'] ?? $toDate;
        $branchId = $validated['branch_id'] ?? null;

        $reportData = match ($reportType) {
            'income_statement' => $this->reportService->getIncomeStatement($fromDate, $toDate, $branchId),
            'balance_sheet' => $this->reportService->getBalanceSheet($asOfDate, $branchId),
            'cash_flow' => $this->reportService->getCashFlowStatement($fromDate, $toDate, $branchId),
            'vat_return' => $this->reportService->getVatReturnReport($fromDate, $toDate, $branchId),
            'branches_pos' => $this->reportService->getBranchAndPosReport($fromDate, $toDate, $branchId),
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
}
