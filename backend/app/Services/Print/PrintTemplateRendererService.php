<?php

namespace App\Services\Print;

use App\Core\Tenancy\TenantContext;
use App\Models\Invoice;
use App\Models\PrintTemplate;
use App\Models\Quote;
use App\Models\Tenant;
use App\Models\TenantFile;
use App\Support\SaudiRiyalSvg;
use chillerlan\QRCode\Common\EccLevel;
use chillerlan\QRCode\Output\QRMarkupSVG;
use chillerlan\QRCode\QRCode;
use chillerlan\QRCode\QROptions;
use Illuminate\Support\Facades\Storage;

class PrintTemplateRendererService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly PrintTemplatePresetService $presetService,
    ) {}

    public function resolveTemplate(string $documentType, ?string $templateId = null): PrintTemplate
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        if ($templateId !== null && $templateId !== '') {
            $found = PrintTemplate::query()
                ->where('id', $templateId)
                ->where('document_type', $documentType)
                ->first();
            if ($found !== null) {
                return $found;
            }
        }

        $default = PrintTemplate::query()
            ->where('document_type', $documentType)
            ->orderByDesc('is_default')
            ->orderByDesc('updated_at')
            ->first();

        if ($default !== null) {
            return $default;
        }

        $this->presetService->ensureDefaultsForCurrentTenant($tenant);

        return PrintTemplate::query()
            ->where('document_type', $documentType)
            ->orderByDesc('is_default')
            ->firstOrFail();
    }

    public function renderInvoiceHtml(Invoice $invoice, ?PrintTemplate $template = null): string
    {
        $invoice->loadMissing(['contact', 'branch', 'lines', 'originalInvoice']);
        $tpl = $template ?? $this->resolveTemplate(PrintTemplate::DOC_INVOICE_A4);

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        $schema = $this->normalizeSchema($tpl, $tenant);
        $langMode = $tpl->language_mode ?: 'bilingual';

        $isCredit = $invoice->document_type === Invoice::DOC_CREDIT_NOTE;
        $docTitleAr = $isCredit
            ? 'إشعار دائن ضريبي'
            : ($invoice->invoice_type === Invoice::TYPE_B2C ? 'فاتورة ضريبية مبسطة' : 'فاتورة ضريبية');
        $docTitleEn = $isCredit
            ? 'Tax Credit Note'
            : ($invoice->invoice_type === Invoice::TYPE_B2C ? 'Simplified Tax Invoice' : 'Tax Invoice');

        $blocksHtml = '';
        foreach ($schema['blocks'] as $block) {
            if (($block['visible'] ?? true) !== true) {
                continue;
            }
            $type = (string) ($block['type'] ?? '');
            $props = is_array($block['props'] ?? null) ? $block['props'] : [];

            $blocksHtml .= match ($type) {
                'company_header' => $this->renderCompanyHeader($tenant, $docTitleAr, $docTitleEn, $langMode, $schema['theme'], $props),
                'document_meta' => $this->renderInvoiceMeta($invoice, $langMode, $props),
                'customer_info' => $this->renderContactBox($invoice->contact, $langMode, $props),
                'items_table' => $this->renderDocumentLinesTable($invoice->lines->all(), $invoice->currency, $langMode, $schema['theme'], $props),
                'totals_and_qr' => $this->renderInvoiceTotalsAndQr($invoice, $langMode, $schema['theme'], $props),
                'bank_details' => $this->renderBankDetails($tenant, $langMode, $props),
                'stamp_and_signature' => $this->renderStampAndSignature($tpl, $langMode, $props),
                'footer_notes' => $this->renderFooterNotes($langMode, $props, $invoice->notes_ar, $invoice->notes_en),
                default => '',
            };
        }

        return $this->wrapHtmlDocument(
            title: "{$docTitleEn} — {$invoice->invoice_number}",
            langMode: $langMode,
            theme: $schema['theme'],
            bodyHtml: $blocksHtml,
        );
    }

    public function renderQuoteHtml(Quote $quote, ?PrintTemplate $template = null): string
    {
        $quote->loadMissing(['contact', 'lines']);
        $tpl = $template ?? $this->resolveTemplate(PrintTemplate::DOC_QUOTE_A4);

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        $schema = $this->normalizeSchema($tpl, $tenant);
        $langMode = $tpl->language_mode ?: 'bilingual';

        $blocksHtml = '';
        foreach ($schema['blocks'] as $block) {
            if (($block['visible'] ?? true) !== true) {
                continue;
            }
            $type = (string) ($block['type'] ?? '');
            $props = is_array($block['props'] ?? null) ? $block['props'] : [];

            $blocksHtml .= match ($type) {
                'company_header' => $this->renderCompanyHeader($tenant, 'عرض سعر', 'Quotation', $langMode, $schema['theme'], $props),
                'document_meta' => $this->renderQuoteMeta($quote, $langMode, $props),
                'customer_info' => $this->renderContactBox($quote->contact, $langMode, $props),
                'items_table' => $this->renderDocumentLinesTable($quote->lines->all(), $quote->currency, $langMode, $schema['theme'], $props),
                'totals_and_qr' => $this->renderQuoteTotals($quote, $langMode, $schema['theme']),
                'bank_details' => $this->renderBankDetails($tenant, $langMode, $props),
                'stamp_and_signature' => $this->renderStampAndSignature($tpl, $langMode, $props),
                'footer_notes' => $this->renderFooterNotes($langMode, $props, $quote->notes_ar, $quote->notes_en),
                default => '',
            };
        }

        return $this->wrapHtmlDocument(
            title: "Quotation — {$quote->quote_number}",
            langMode: $langMode,
            theme: $schema['theme'],
            bodyHtml: $blocksHtml,
        );
    }

    /**
     * Render any Financial Report array to clean print-ready Arabic/English HTML for Gotenberg PDF.
     *
     * @param  array<string, mixed>  $reportData
     */
    public function renderReportHtml(string $reportType, array $reportData, ?PrintTemplate $template = null): string
    {
        $tpl = $template ?? $this->resolveTemplate(PrintTemplate::DOC_REPORT_A4);

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        $schema = $this->normalizeSchema($tpl, $tenant);
        $langMode = $tpl->language_mode ?: 'bilingual';

        [$titleAr, $titleEn] = match ($reportType) {
            'income_statement' => ['قائمة الدخل (الأرباح والخسائر)', 'Income Statement (P&L)'],
            'balance_sheet' => ['الميزانية العمومية (المركز المالي)', 'Balance Sheet'],
            'cash_flow' => ['قائمة التدفقات النقدية', 'Cash Flow Statement'],
            'vat_return' => ['ملخص الإقرار الضريبي (ZATCA VAT)', 'ZATCA VAT Return Summary'],
            'branches_pos' => ['تقرير أداء الفروع وورديات الكاشير', 'Branches & POS Shift Performance'],
            default => ['تقرير مالي', 'Financial Report'],
        };

        $blocksHtml = '';
        foreach ($schema['blocks'] as $block) {
            if (($block['visible'] ?? true) !== true) {
                continue;
            }
            $type = (string) ($block['type'] ?? '');
            $props = is_array($block['props'] ?? null) ? $block['props'] : [];

            $blocksHtml .= match ($type) {
                'company_header' => $this->renderCompanyHeader($tenant, $titleAr, $titleEn, $langMode, $schema['theme'], $props),
                'report_tables' => $this->renderReportBody($reportType, $reportData, $langMode, $schema['theme']),
                'stamp_and_signature' => $this->renderStampAndSignature($tpl, $langMode, $props),
                'footer_notes' => $this->renderFooterNotes($langMode, $props),
                default => '',
            };
        }

        return $this->wrapHtmlDocument(
            title: "{$titleEn} — {$tenant->name}",
            langMode: $langMode,
            theme: $schema['theme'],
            bodyHtml: $blocksHtml,
        );
    }

    /**
     * Generate raw inline SVG QR code markup for a ZATCA TLV Base64 payload.
     */
    public function generateQrSvg(string $payload, int $sizePx = 136): string
    {
        $options = new QROptions([
            'outputInterface' => QRMarkupSVG::class,
            'outputBase64' => false,
            'eccLevel' => EccLevel::M,
            'addQuietzone' => true,
            'quietzoneSize' => 2,
            'svgAddXmlHeader' => false,
        ]);

        $svg = (new QRCode($options))->render($payload);

        return sprintf(
            '<div class="qr-box" style="width:%dpx;height:%dpx;">%s</div>',
            $sizePx,
            $sizePx,
            $svg
        );
    }

    /**
     * @return array{theme: array<string, mixed>, blocks: list<array<string, mixed>>}
     */
    private function normalizeSchema(PrintTemplate $tpl, Tenant $tenant): array
    {
        $raw = is_array($tpl->schema_json) ? $tpl->schema_json : [];
        $primary = (string) (data_get($raw, 'theme.primary_color') ?: data_get($tenant->branding, 'primary_color') ?: '#0F766E');

        return [
            'theme' => [
                'primary_color' => preg_match('/^#[0-9A-Fa-f]{6}$/', $primary) === 1 ? $primary : '#0F766E',
                'font_size_px' => max(9, min(18, (int) data_get($raw, 'theme.font_size_px', 12))),
                'header_align' => in_array(data_get($raw, 'theme.header_align'), ['start', 'center', 'end'], true)
                    ? (string) data_get($raw, 'theme.header_align')
                    : 'start',
                'show_borders' => (bool) data_get($raw, 'theme.show_borders', true),
            ],
            'blocks' => is_array($raw['blocks'] ?? null) ? $raw['blocks'] : [],
        ];
    }

    private function renderCompanyHeader(Tenant $tenant, string $docTitleAr, string $docTitleEn, string $langMode, array $theme, array $props): string
    {
        $nameAr = $this->esc((string) (data_get($tenant->settings, 'name_ar') ?: $tenant->name));
        $nameEn = $this->esc((string) (data_get($tenant->settings, 'name_en') ?: $tenant->name));
        $vat = $this->esc((string) (data_get($tenant->settings, 'vat_number') ?: ''));
        $cr = $this->esc((string) (data_get($tenant->settings, 'cr_number') ?: ''));
        $address = $this->esc((string) (data_get($tenant->settings, 'address') ?: data_get($tenant->settings, 'national_address.city') ?: ''));

        $logoHtml = '';
        if (($props['show_logo'] ?? true) === true) {
            $logoFileId = (string) (data_get($tenant->branding, 'logo_file_id') ?: '');
            $logoUri = $logoFileId !== '' ? $this->readPrivateImageDataUri($logoFileId) : null;
            if ($logoUri !== null) {
                $logoHtml = '<img src="'.$logoUri.'" alt="Logo" class="company-logo" />';
            }
        }

        $metaParts = [];
        if (($props['show_vat'] ?? true) === true && $vat !== '') {
            $metaParts[] = $this->label($langMode, "الرقم الضريبي: {$vat}", "VAT: {$vat}");
        }
        if (($props['show_cr'] ?? true) === true && $cr !== '') {
            $metaParts[] = $this->label($langMode, "السجل التجاري: {$cr}", "CR: {$cr}");
        }
        if (($props['show_address'] ?? true) === true && $address !== '') {
            $metaParts[] = $address;
        }

        $titleHtml = $this->label($langMode, $docTitleAr, $docTitleEn);
        $companyName = $this->label($langMode, $nameAr, $nameEn);
        $align = $theme['header_align'] === 'center' ? 'text-align:center;' : '';

        return <<<HTML
        <header class="doc-header" style="border-bottom: 2px solid {$theme['primary_color']}; {$align}">
            <div class="header-brand">
                {$logoHtml}
                <div>
                    <div class="company-name">{$companyName}</div>
                    <div class="company-meta">{$this->joinMeta($metaParts)}</div>
                </div>
            </div>
            <div class="doc-title-badge" style="background:{$theme['primary_color']};">{$titleHtml}</div>
        </header>
        HTML;
    }

    private function renderInvoiceMeta(Invoice $invoice, string $langMode, array $props): string
    {
        $rows = [
            [$this->label($langMode, 'رقم الفاتورة', 'Invoice No.'), $this->esc($invoice->invoice_number)],
            [$this->label($langMode, 'تاريخ الإصدار', 'Issue Date'), $this->esc((string) $invoice->issue_date?->format('Y-m-d'))],
            [$this->label($langMode, 'الحالة', 'Status'), $this->esc(strtoupper($invoice->status))],
        ];

        if (($props['show_due_date'] ?? true) && $invoice->due_date) {
            $rows[] = [$this->label($langMode, 'تاريخ الاستحقاق', 'Due Date'), $this->esc($invoice->due_date->format('Y-m-d'))];
        }
        if (($props['show_hijri'] ?? true) && $invoice->hijri_date) {
            $rows[] = [$this->label($langMode, 'التاريخ الهجري', 'Hijri Date'), $this->esc($invoice->hijri_date)];
        }
        if (($props['show_zatca_icv'] ?? true) && $invoice->zatca_icv !== null) {
            $rows[] = [$this->label($langMode, 'التسلسل الضريبي (ICV)', 'ZATCA ICV'), '#'.(int) $invoice->zatca_icv];
        }

        return $this->renderMetaGrid($rows);
    }

    private function renderQuoteMeta(Quote $quote, string $langMode, array $props): string
    {
        $rows = [
            [$this->label($langMode, 'رقم عرض السعر', 'Quote No.'), $this->esc($quote->quote_number)],
            [$this->label($langMode, 'تاريخ الإصدار', 'Issue Date'), $this->esc((string) $quote->issue_date?->format('Y-m-d'))],
            [$this->label($langMode, 'الحالة', 'Status'), $this->esc(strtoupper($quote->status))],
        ];

        if (($props['show_due_date'] ?? true) && $quote->expiry_date) {
            $rows[] = [$this->label($langMode, 'صالح حتى', 'Valid Until'), $this->esc($quote->expiry_date->format('Y-m-d'))];
        }

        return $this->renderMetaGrid($rows);
    }

    private function renderMetaGrid(array $rows): string
    {
        $cells = '';
        foreach ($rows as [$label, $value]) {
            $cells .= "<div class=\"meta-cell\"><span class=\"meta-label\">{$label}</span><strong class=\"meta-value num\">{$value}</strong></div>";
        }

        return "<section class=\"meta-grid\">{$cells}</section>";
    }

    private function renderContactBox(mixed $contact, string $langMode, array $props): string
    {
        if ($contact === null) {
            return '';
        }

        $name = $this->label($langMode, $this->esc((string) $contact->name_ar), $this->esc((string) $contact->name_en));
        $details = [];
        if (($props['show_vat'] ?? true) && ! empty($contact->vat_number)) {
            $details[] = $this->label($langMode, 'الرقم الضريبي للعميل: ', 'Customer VAT: ').$this->esc((string) $contact->vat_number);
        }
        if (($props['show_phone'] ?? true) && ! empty($contact->phone)) {
            $details[] = $this->label($langMode, 'الهاتف: ', 'Phone: ').$this->esc((string) $contact->phone);
        }
        if (($props['show_address'] ?? true) && is_array($contact->national_address) && ! empty($contact->national_address['city'])) {
            $details[] = $this->esc((string) $contact->national_address['city']);
        }

        $heading = $this->label($langMode, 'بيانات العميل', 'Bill To');

        return <<<HTML
        <section class="customer-box">
            <div class="box-title">{$heading}</div>
            <div class="customer-name">{$name}</div>
            <div class="customer-meta">{$this->joinMeta($details)}</div>
        </section>
        HTML;
    }

    /**
     * @param  list<mixed>  $lines
     */
    private function renderDocumentLinesTable(array $lines, string $currency, string $langMode, array $theme, array $props): string
    {
        $allowed = ['description', 'quantity', 'unit_price', 'discount', 'tax_rate', 'tax_amount', 'total'];
        $requested = is_array($props['columns'] ?? null) ? $props['columns'] : $allowed;
        $columns = array_values(array_intersect($allowed, $requested));
        if ($columns === []) {
            $columns = ['description', 'quantity', 'unit_price', 'total'];
        }

        $headers = [
            'description' => $this->label($langMode, 'البيان / الصنف', 'Description'),
            'quantity' => $this->label($langMode, 'الكمية', 'Qty'),
            'unit_price' => $this->label($langMode, 'سعر الوحدة', 'Unit Price'),
            'discount' => $this->label($langMode, 'الخصم', 'Discount'),
            'tax_rate' => $this->label($langMode, 'الضريبة %', 'VAT %'),
            'tax_amount' => $this->label($langMode, 'مبلغ الضريبة', 'VAT Amt'),
            'total' => $this->label($langMode, 'الإجمالي', 'Total'),
        ];

        $th = '';
        foreach ($columns as $col) {
            $cls = $col === 'description' ? '' : 'num';
            $th .= "<th class=\"{$cls}\">{$headers[$col]}</th>";
        }

        $tbody = '';
        foreach ($lines as $line) {
            $tds = '';
            foreach ($columns as $col) {
                $val = match ($col) {
                    'description' => $this->esc((string) $line->description),
                    'quantity' => $this->fmtNum((string) $line->quantity, 2),
                    'unit_price' => $this->fmtMoney((string) $line->unit_price, $currency),
                    'discount' => $this->fmtMoney((string) ($line->discount_amount ?? '0'), $currency),
                    'tax_rate' => $this->fmtNum((string) $line->tax_rate, 2).'%',
                    'tax_amount' => $this->fmtMoney((string) $line->tax_amount, $currency),
                    'total' => $this->fmtMoney((string) $line->total, $currency),
                    default => '',
                };
                $cls = $col === 'description' ? '' : 'num';
                $tds .= "<td class=\"{$cls}\">{$val}</td>";
            }
            $tbody .= "<tr>{$tds}</tr>";
        }

        $borderClass = ($theme['show_borders'] ?? true) ? 'bordered' : 'minimal';

        return <<<HTML
        <section class="table-wrap">
            <table class="data-table {$borderClass}">
                <thead style="background:{$theme['primary_color']};color:#ffffff;">
                    <tr>{$th}</tr>
                </thead>
                <tbody>{$tbody}</tbody>
            </table>
        </section>
        HTML;
    }

    private function renderInvoiceTotalsAndQr(Invoice $invoice, string $langMode, array $theme, array $props): string
    {
        $qrHtml = '';
        if (($props['show_qr'] ?? true) === true && ! empty($invoice->zatca_qr_tlv)) {
            $qrSize = max(96, min(200, (int) ($props['qr_size'] ?? 136)));
            $qrHtml = '<div class="qr-wrap">'.$this->generateQrSvg((string) $invoice->zatca_qr_tlv, $qrSize).'<div class="qr-caption">ZATCA TLV QR</div></div>';
        }

        $currency = $invoice->currency ?: 'SAR';
        $rows = [
            [$this->label($langMode, 'المجموع قبل الضريبة', 'Subtotal'), $this->fmtMoney((string) $invoice->subtotal, $currency), false],
            [$this->label($langMode, 'إجمالي الخصم', 'Discount'), $this->fmtMoney((string) $invoice->discount_total, $currency), false],
            [$this->label($langMode, 'المبلغ الخاضع للضريبة', 'Taxable Amount'), $this->fmtMoney((string) $invoice->taxable_amount, $currency), false],
            [$this->label($langMode, 'ضريبة القيمة المضافة', 'VAT Total'), $this->fmtMoney((string) $invoice->tax_total, $currency), false],
            [$this->label($langMode, 'الإجمالي المستحق', 'Grand Total'), $this->fmtMoney((string) $invoice->total, $currency), true],
        ];

        if (($props['show_paid_balance'] ?? true) === true) {
            $rows[] = [$this->label($langMode, 'المدفوع', 'Paid'), $this->fmtMoney((string) $invoice->paid_amount, $currency), false];
            $rows[] = [$this->label($langMode, 'المتبقي', 'Balance Due'), $this->fmtMoney((string) $invoice->balance_due, $currency), false];
        }

        return $this->renderTotalsBlock($rows, $qrHtml, $theme);
    }

    private function renderQuoteTotals(Quote $quote, string $langMode, array $theme): string
    {
        $currency = $quote->currency ?: 'SAR';
        $rows = [
            [$this->label($langMode, 'المجموع الفرعي', 'Subtotal'), $this->fmtMoney((string) $quote->subtotal, $currency), false],
            [$this->label($langMode, 'إجمالي الخصم', 'Discount'), $this->fmtMoney((string) $quote->discount_total, $currency), false],
            [$this->label($langMode, 'ضريبة القيمة المضافة', 'VAT Total'), $this->fmtMoney((string) $quote->tax_total, $currency), false],
            [$this->label($langMode, 'الإجمالي', 'Grand Total'), $this->fmtMoney((string) $quote->total, $currency), true],
        ];

        return $this->renderTotalsBlock($rows, '', $theme);
    }

    /**
     * @param  list<array{0: string, 1: string, 2: bool}>  $rows
     */
    private function renderTotalsBlock(array $rows, string $qrHtml, array $theme): string
    {
        $trs = '';
        foreach ($rows as [$label, $val, $highlight]) {
            $style = $highlight ? "font-weight:700;border-top:2px solid {$theme['primary_color']};color:{$theme['primary_color']};" : '';
            $trs .= "<tr style=\"{$style}\"><td>{$label}</td><td class=\"num\">{$val}</td></tr>";
        }

        return <<<HTML
        <section class="totals-section">
            {$qrHtml}
            <table class="totals-table"><tbody>{$trs}</tbody></table>
        </section>
        HTML;
    }

    private function renderBankDetails(Tenant $tenant, string $langMode, array $props): string
    {
        $iban = $this->esc((string) (($props['iban'] ?? '') ?: data_get($tenant->settings, 'iban', '')));
        $bankName = $this->esc((string) (($props['bank_name'] ?? '') ?: data_get($tenant->settings, 'bank_name', '')));

        if ($iban === '' && $bankName === '') {
            return '';
        }

        $title = $this->label(
            $langMode,
            $this->esc((string) ($props['title_ar'] ?? 'بيانات التحويل البنكي')),
            $this->esc((string) ($props['title_en'] ?? 'Bank Transfer Details'))
        );

        return <<<HTML
        <section class="bank-box">
            <div class="box-title">{$title}</div>
            <div>{$bankName} — <span class="num">{$iban}</span></div>
        </section>
        HTML;
    }

    private function renderStampAndSignature(PrintTemplate $tpl, string $langMode, array $props): string
    {
        $stampUri = (($props['show_stamp'] ?? true) && $tpl->stamp_file_id)
            ? $this->readPrivateImageDataUri($tpl->stamp_file_id)
            : null;
        $sigUri = (($props['show_signature'] ?? true) && $tpl->signature_file_id)
            ? $this->readPrivateImageDataUri($tpl->signature_file_id)
            : null;

        if ($stampUri === null && $sigUri === null) {
            return '';
        }

        $parts = '';
        if ($stampUri !== null) {
            $lbl = $this->label($langMode, 'الختم الرسمي', 'Company Stamp');
            $parts .= "<div class=\"sig-slot\"><img src=\"{$stampUri}\" alt=\"Stamp\" class=\"sig-img\" /><div class=\"sig-label\">{$lbl}</div></div>";
        }
        if ($sigUri !== null) {
            $lbl = $this->label($langMode, 'التوقيع المعتمد', 'Authorized Signature');
            $parts .= "<div class=\"sig-slot\"><img src=\"{$sigUri}\" alt=\"Signature\" class=\"sig-img\" /><div class=\"sig-label\">{$lbl}</div></div>";
        }

        return "<section class=\"sig-row\">{$parts}</section>";
    }

    private function renderFooterNotes(string $langMode, array $props, ?string $docNoteAr = null, ?string $docNoteEn = null): string
    {
        $ar = trim(($docNoteAr ? "{$docNoteAr}\n" : '').(string) ($props['text_ar'] ?? ''));
        $en = trim(($docNoteEn ? "{$docNoteEn}\n" : '').(string) ($props['text_en'] ?? ''));

        if ($ar === '' && $en === '') {
            return '';
        }

        $content = $this->label($langMode, nl2br($this->esc($ar)), nl2br($this->esc($en)));

        return "<footer class=\"doc-footer\">{$content}</footer>";
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function renderReportBody(string $reportType, array $data, string $langMode, array $theme): string
    {
        $currency = (string) ($data['currency'] ?? 'SAR');
        $periodLine = isset($data['as_of_date'])
            ? $this->label($langMode, "كما في تاريخ: {$data['as_of_date']}", "As of: {$data['as_of_date']}")
            : $this->label($langMode, "الفترة: {$data['from_date']} إلى {$data['to_date']}", "Period: {$data['from_date']} to {$data['to_date']}");

        $html = "<div class=\"report-period\">{$periodLine}</div>";

        if ($reportType === 'income_statement') {
            $html .= $this->renderKeyValueSection($this->label($langMode, 'الإيرادات', 'Revenues'), $data['revenues'] ?? [], 'amount', $currency, $theme, $this->label($langMode, 'إجمالي الإيرادات', 'Total Revenue'), (string) ($data['total_revenue'] ?? '0'));
            $html .= $this->renderKeyValueSection($this->label($langMode, 'تكلفة المبيعات (COGS)', 'Cost of Goods Sold'), $data['cogs_lines'] ?? [], 'amount', $currency, $theme, $this->label($langMode, 'مجمل الربح', 'Gross Profit'), (string) ($data['gross_profit'] ?? '0'));
            $html .= $this->renderKeyValueSection($this->label($langMode, 'المصروفات التشغيلية', 'Operating Expenses'), $data['operating_expenses'] ?? [], 'amount', $currency, $theme, $this->label($langMode, 'صافي الربح / الخسارة', 'Net Income'), (string) ($data['net_income'] ?? '0'));
        } elseif ($reportType === 'balance_sheet') {
            $html .= $this->renderKeyValueSection($this->label($langMode, 'الأصول', 'Assets'), $data['assets'] ?? [], 'balance', $currency, $theme, $this->label($langMode, 'إجمالي الأصول', 'Total Assets'), (string) ($data['total_assets'] ?? '0'));
            $html .= $this->renderKeyValueSection($this->label($langMode, 'الالتزامات', 'Liabilities'), $data['liabilities'] ?? [], 'balance', $currency, $theme, $this->label($langMode, 'إجمالي الالتزامات', 'Total Liabilities'), (string) ($data['total_liabilities'] ?? '0'));
            $html .= $this->renderKeyValueSection($this->label($langMode, 'حقوق الملكية', 'Equity'), $data['equity'] ?? [], 'balance', $currency, $theme, $this->label($langMode, 'إجمالي الالتزامات وحقوق الملكية', 'Total Liabilities & Equity'), (string) ($data['total_liabilities_and_equity'] ?? '0'));
        } elseif ($reportType === 'vat_return') {
            $sales = $data['sales'] ?? [];
            $purchases = $data['purchases'] ?? [];
            $summary = $data['summary'] ?? [];
            $rows = [
                [$this->label($langMode, 'المبيعات الخاضعة للنسبة الأساسية', 'Standard-Rated Sales'), $this->fmtMoney((string) data_get($sales, 'standard_rated.taxable_amount', '0'), $currency), $this->fmtMoney((string) data_get($sales, 'standard_rated.vat_amount', '0'), $currency)],
                [$this->label($langMode, 'الإشعارات الدائنة ومرتجعات الكاشير', 'Credit Notes & POS Refunds'), '-'.$this->fmtMoney((string) data_get($sales, 'credit_notes_and_refunds.taxable_amount', '0'), $currency), '-'.$this->fmtMoney((string) data_get($sales, 'credit_notes_and_refunds.vat_amount', '0'), $currency)],
                [$this->label($langMode, 'المبيعات الخاضعة لنسبة الصفر', 'Zero-Rated Sales'), $this->fmtMoney((string) data_get($sales, 'zero_rated.taxable_amount', '0'), $currency), $this->fmtMoney('0', $currency)],
                [$this->label($langMode, 'المبيعات المعفاة', 'Exempt Sales'), $this->fmtMoney((string) data_get($sales, 'exempt.taxable_amount', '0'), $currency), $this->fmtMoney('0', $currency)],
                [$this->label($langMode, 'إجمالي ضريبة المخرجات', 'Total Output VAT'), $this->fmtMoney((string) data_get($sales, 'total_taxable_amount', '0'), $currency), $this->fmtMoney((string) data_get($sales, 'total_output_vat', '0'), $currency)],
                [$this->label($langMode, 'المشتريات والمصروفات الخاضعة للضريبة', 'Standard-Rated Purchases'), $this->fmtMoney((string) data_get($purchases, 'standard_rated.taxable_amount', '0'), $currency), $this->fmtMoney((string) data_get($purchases, 'standard_rated.vat_amount', '0'), $currency)],
                [$this->label($langMode, 'إجمالي ضريبة المدخلات', 'Total Input VAT'), $this->fmtMoney((string) data_get($purchases, 'total_taxable_amount', '0'), $currency), $this->fmtMoney((string) data_get($purchases, 'total_input_vat', '0'), $currency)],
                [$this->label($langMode, 'صافي الضريبة المستحقة / المستردة', 'Net VAT Due'), '', $this->fmtMoney((string) ($summary['net_vat_due'] ?? '0'), $currency)],
            ];

            $trs = '';
            foreach ($rows as [$lbl, $base, $vat]) {
                $trs .= "<tr><td>{$lbl}</td><td class=\"num\">{$base}</td><td class=\"num\">{$vat}</td></tr>";
            }
            $h1 = $this->label($langMode, 'البند', 'Box');
            $h2 = $this->label($langMode, 'المبلغ الأساسي', 'Taxable Base');
            $h3 = $this->label($langMode, 'ضريبة القيمة المضافة', 'VAT Amount');
            $html .= "<table class=\"data-table bordered\"><thead style=\"background:{$theme['primary_color']};color:#fff;\"><tr><th>{$h1}</th><th class=\"num\">{$h2}</th><th class=\"num\">{$h3}</th></tr></thead><tbody>{$trs}</tbody></table>";
        } elseif ($reportType === 'cash_flow') {
            $rows = [
                [$this->label($langMode, 'الرصيد النقدي الافتتاحي', 'Opening Cash Balance'), $this->fmtMoney((string) ($data['opening_cash_balance'] ?? '0'), $currency)],
                [$this->label($langMode, 'صافي الأنشطة التشغيلية', 'Net Operating Cash Flow'), $this->fmtMoney((string) data_get($data, 'operating.net', '0'), $currency)],
                [$this->label($langMode, 'صافي الأنشطة الاستثمارية', 'Net Investing Cash Flow'), $this->fmtMoney((string) data_get($data, 'investing.net', '0'), $currency)],
                [$this->label($langMode, 'صافي الأنشطة التمويلية', 'Net Financing Cash Flow'), $this->fmtMoney((string) data_get($data, 'financing.net', '0'), $currency)],
                [$this->label($langMode, 'صافي التغير في النقدية', 'Net Cash Change'), $this->fmtMoney((string) ($data['net_cash_change'] ?? '0'), $currency)],
                [$this->label($langMode, 'الرصيد النقدي الختامي', 'Closing Cash Balance'), $this->fmtMoney((string) ($data['closing_cash_balance'] ?? '0'), $currency)],
            ];
            $trs = '';
            foreach ($rows as [$lbl, $amt]) {
                $trs .= "<tr><td>{$lbl}</td><td class=\"num\">{$amt}</td></tr>";
            }
            $html .= "<table class=\"data-table bordered\"><tbody>{$trs}</tbody></table>";
        } else {
            $trs = '';
            foreach (($data['branches'] ?? []) as $br) {
                $name = $this->label($langMode, $this->esc((string) $br['name_ar']), $this->esc((string) $br['name_en']));
                $trs .= '<tr><td>'.$name.'</td><td class="num">'.$this->fmtMoney((string) $br['total_revenue'], $currency).'</td><td class="num">'.$this->fmtMoney((string) $br['expenses_total'], $currency).'</td><td class="num">'.$this->fmtMoney((string) $br['net_contribution'], $currency).'</td></tr>';
            }
            $html .= "<table class=\"data-table bordered\"><thead style=\"background:{$theme['primary_color']};color:#fff;\"><tr><th>{$this->label($langMode, 'الفرع', 'Branch')}</th><th class=\"num\">{$this->label($langMode, 'الإيرادات', 'Revenue')}</th><th class=\"num\">{$this->label($langMode, 'المصروفات', 'Expenses')}</th><th class=\"num\">{$this->label($langMode, 'صافي المساهمة', 'Net')}</th></tr></thead><tbody>{$trs}</tbody></table>";
        }

        return $html;
    }

    /**
     * @param  list<array<string, mixed>>  $rows
     */
    private function renderKeyValueSection(string $title, array $rows, string $valueKey, string $currency, array $theme, string $totalLabel, string $totalValue): string
    {
        $trs = '';
        foreach ($rows as $row) {
            $name = $this->esc((string) ($row['code'] ?? '')).' — '.$this->esc((string) ($row['name_ar'] ?? '')).' / '.$this->esc((string) ($row['name_en'] ?? ''));
            $trs .= "<tr><td>{$name}</td><td class=\"num\">{$this->fmtMoney((string) ($row[$valueKey] ?? '0'), $currency)}</td></tr>";
        }
        $trs .= "<tr style=\"font-weight:700;background:#f8fafc;\"><td>{$totalLabel}</td><td class=\"num\">{$this->fmtMoney($totalValue, $currency)}</td></tr>";

        return "<h3 class=\"section-title\" style=\"color:{$theme['primary_color']};\">{$title}</h3><table class=\"data-table bordered\"><tbody>{$trs}</tbody></table>";
    }

    private function wrapHtmlDocument(string $title, string $langMode, array $theme, string $bodyHtml): string
    {
        $dir = $langMode === 'en' ? 'ltr' : 'rtl';
        $lang = $langMode === 'en' ? 'en' : 'ar';
        $fontSize = (int) $theme['font_size_px'];
        $safeTitle = $this->esc($title);

        return <<<HTML
        <!DOCTYPE html>
        <html lang="{$lang}" dir="{$dir}">
        <head>
            <meta charset="UTF-8" />
            <title>{$safeTitle}</title>
            <style>
                * { box-sizing: border-box; }
                body {
                    margin: 0;
                    padding: 16px;
                    font-family: 'Noto Sans Arabic', 'Noto Kufi Arabic', 'DejaVu Sans', sans-serif;
                    font-size: {$fontSize}px;
                    line-height: 1.55;
                    color: #0f172a;
                    background: #ffffff;
                }
                .num { font-variant-numeric: tabular-nums; direction: ltr; unicode-bidi: embed; text-align: end; }
                .doc-header { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding-bottom: 12px; margin-bottom: 14px; }
                .header-brand { display: flex; align-items: center; gap: 12px; }
                .company-logo { max-height: 54px; max-width: 140px; object-fit: contain; }
                .company-name { font-size: 1.35em; font-weight: 700; }
                .company-meta { font-size: 0.85em; color: #475569; margin-top: 2px; }
                .doc-title-badge { color: #ffffff; padding: 6px 14px; border-radius: 6px; font-weight: 700; font-size: 1.05em; white-space: nowrap; }
                .meta-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 14px; }
                .meta-cell { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 6px 10px; display: flex; flex-direction: column; gap: 2px; }
                .meta-label { font-size: 0.8em; color: #64748b; }
                .meta-value { font-size: 0.95em; text-align: start; }
                .customer-box, .bank-box { border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 12px; margin-bottom: 14px; background: #fcfcfd; }
                .box-title { font-size: 0.82em; font-weight: 700; color: #64748b; margin-bottom: 4px; }
                .customer-name { font-weight: 700; font-size: 1.05em; }
                .customer-meta { font-size: 0.86em; color: #475569; margin-top: 2px; }
                .table-wrap { margin-bottom: 14px; }
                .data-table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
                .data-table th, .data-table td { padding: 7px 8px; text-align: start; }
                .data-table.bordered th, .data-table.bordered td { border: 1px solid #e2e8f0; }
                .data-table.minimal tr { border-bottom: 1px solid #e2e8f0; }
                .totals-section { display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; margin-bottom: 14px; }
                .totals-table { min-width: 260px; border-collapse: collapse; margin-inline-start: auto; }
                .totals-table td { padding: 5px 8px; border-bottom: 1px solid #f1f5f9; }
                .qr-wrap { text-align: center; }
                .qr-box svg { width: 100%; height: 100%; display: block; }
                .qr-caption { font-size: 0.75em; color: #64748b; margin-top: 4px; }
                .sig-row { display: flex; justify-content: space-between; gap: 24px; margin: 16px 0; }
                .sig-slot { text-align: center; min-width: 140px; }
                .sig-img { max-height: 68px; max-width: 150px; object-fit: contain; }
                .sig-label { font-size: 0.82em; color: #475569; border-top: 1px dashed #cbd5e1; margin-top: 4px; padding-top: 4px; }
                .doc-footer { margin-top: 16px; padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 0.85em; color: #64748b; text-align: center; }
                .report-period { font-weight: 600; margin-bottom: 12px; color: #334155; }
                .section-title { margin: 14px 0 6px; font-size: 1.05em; }
            </style>
        </head>
        <body>
            {$bodyHtml}
        </body>
        </html>
        HTML;
    }

    private function readPrivateImageDataUri(string $fileId): ?string
    {
        $file = TenantFile::query()->find($fileId);
        if ($file === null || ! in_array($file->mime_type, ['image/png', 'image/jpeg', 'image/webp'], true)) {
            return null;
        }

        $disk = Storage::disk($file->disk ?: 'local_private');
        if (! $disk->exists($file->path)) {
            return null;
        }

        $raw = $disk->get($file->path);
        if ($raw === null || $raw === '') {
            return null;
        }

        return sprintf('data:%s;base64,%s', $file->mime_type, base64_encode($raw));
    }

    private function label(string $langMode, string $ar, string $en): string
    {
        return match ($langMode) {
            'ar' => $ar,
            'en' => $en,
            default => $ar === $en ? $ar : "{$ar} / {$en}",
        };
    }

    private function esc(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    /**
     * @param  list<string>  $parts
     */
    private function joinMeta(array $parts): string
    {
        return implode(' • ', array_filter($parts, static fn (string $v): bool => $v !== ''));
    }

    private function fmtNum(string $val, int $decimals = 2): string
    {
        $clean = is_numeric($val) ? $val : '0';
        $scaled = bcadd($clean, '0', $decimals);
        $negative = str_starts_with($scaled, '-');
        $unsigned = $negative ? substr($scaled, 1) : $scaled;
        [$intPart, $fracPart] = array_pad(explode('.', $unsigned, 2), 2, str_repeat('0', $decimals));
        $grouped = preg_replace('/\B(?=(\d{3})+(?!\d))/', ',', $intPart) ?? $intPart;
        $formatted = $decimals > 0 ? "{$grouped}.{$fracPart}" : $grouped;

        return $negative ? "-{$formatted}" : $formatted;
    }

    private function fmtMoney(string $val, string $currency): string
    {
        $decimals = in_array(strtoupper($currency), ['KWD', 'BHD', 'OMR'], true) ? 3 : 2;

        return SaudiRiyalSvg::formatMoneyHtml($this->fmtNum($val, $decimals), $currency);
    }
}
