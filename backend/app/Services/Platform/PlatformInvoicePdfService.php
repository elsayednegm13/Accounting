<?php

namespace App\Services\Platform;

use App\Models\PlatformInvoice;
use App\Models\PlatformSetting;
use App\Services\Print\GotenbergPdfService;
use App\Support\SaudiRiyalSvg;
use chillerlan\QRCode\Common\EccLevel;
use chillerlan\QRCode\Output\QRMarkupSVG;
use chillerlan\QRCode\QRCode;
use chillerlan\QRCode\QROptions;
use Illuminate\Support\Facades\Storage;

class PlatformInvoicePdfService
{
    public function __construct(
        private readonly GotenbergPdfService $gotenbergPdf,
        private readonly PlatformCacheService $cacheService,
    ) {}

    /**
     * Render a self-contained bilingual Arabic/English A4 Tax Invoice HTML for a PlatformInvoice.
     * Uses Gotenberg's built-in Noto Sans Arabic fonts & inline SVG QR with zero external CDN dependencies.
     */
    public function renderHtml(PlatformInvoice $invoice): string
    {
        $invoice->loadMissing(['tenant', 'plan', 'subscription']);
        $brandingPayload = $this->cacheService->buildPublicBrandingPayload();
        $branding = PlatformSetting::query()->where('key', 'branding')->first();
        $footer = PlatformSetting::query()->where('key', 'cms_footer')->first();
        $mediaRow = PlatformSetting::query()->where('key', 'cms_media')->first();

        $platformNameAr = htmlspecialchars((string) $brandingPayload['name_ar'], ENT_QUOTES, 'UTF-8');
        $platformNameEn = htmlspecialchars((string) $brandingPayload['name_en'], ENT_QUOTES, 'UTF-8');
        $primaryColor = $brandingPayload['primary_color'];
        $platformVat = htmlspecialchars((string) data_get($branding?->meta, 'vat_number', '310000000000003'), ENT_QUOTES, 'UTF-8');
        $platformAddressAr = htmlspecialchars((string) data_get($footer?->value_ar, 'address', 'الرياض، المملكة العربية السعودية'), ENT_QUOTES, 'UTF-8');
        $platformEmail = htmlspecialchars((string) $brandingPayload['support_email'], ENT_QUOTES, 'UTF-8');
        $platformWebsite = htmlspecialchars((string) $brandingPayload['website_url'], ENT_QUOTES, 'UTF-8');

        $logoImgHtml = '';
        $logoStoragePath = data_get($mediaRow?->meta, 'storage_paths.logo_light');
        if (is_string($logoStoragePath) && $logoStoragePath !== '' && Storage::disk('public')->exists($logoStoragePath)) {
            $bytes = Storage::disk('public')->get($logoStoragePath);
            $ext = strtolower(pathinfo($logoStoragePath, PATHINFO_EXTENSION));
            $mime = match ($ext) {
                'jpg', 'jpeg' => 'image/jpeg',
                'webp' => 'image/webp',
                default => 'image/png',
            };
            $dataUri = 'data:'.$mime.';base64,'.base64_encode($bytes);
            $logoImgHtml = '<img src="'.$dataUri.'" alt="'.$platformNameEn.'" style="max-height:42px;max-width:140px;object-fit:contain;margin-bottom:6px;display:block;" />';
        }

        $statusLabelAr = match ($invoice->status) {
            PlatformInvoice::STATUS_PAID => 'مدفوعة',
            PlatformInvoice::STATUS_OVERDUE => 'متأخرة السداد',
            PlatformInvoice::STATUS_VOID => 'ملغاة',
            PlatformInvoice::STATUS_DRAFT => 'مسودة',
            default => 'صادرة بانتظار السداد',
        };
        $statusLabelEn = match ($invoice->status) {
            PlatformInvoice::STATUS_PAID => 'Paid',
            PlatformInvoice::STATUS_OVERDUE => 'Overdue',
            PlatformInvoice::STATUS_VOID => 'Void',
            PlatformInvoice::STATUS_DRAFT => 'Draft',
            default => 'Issued',
        };

        $qrSvg = '';
        if (! empty($invoice->zatca_qr_tlv)) {
            $options = new QROptions([
                'outputInterface' => QRMarkupSVG::class,
                'outputBase64' => false,
                'eccLevel' => EccLevel::M,
                'scale' => 4,
                'addQuietzone' => true,
            ]);
            $qrSvg = (new QRCode($options))->render($invoice->zatca_qr_tlv);
        }

        $currency = strtoupper((string) ($invoice->currency ?: 'SAR'));
        $lineRowsHtml = '';
        $items = is_array($invoice->line_items) ? $invoice->line_items : [];
        foreach ($items as $idx => $line) {
            $descAr = htmlspecialchars((string) ($line['description_ar'] ?? $line['description'] ?? 'اشتراك المنصة'), ENT_QUOTES, 'UTF-8');
            $descEn = htmlspecialchars((string) ($line['description_en'] ?? ''), ENT_QUOTES, 'UTF-8');
            $qty = number_format((float) ($line['quantity'] ?? 1), 2);
            $unitPriceHtml = SaudiRiyalSvg::formatMoneyHtml(number_format((float) ($line['unit_price'] ?? 0), 2), $currency);
            $lineTotalHtml = SaudiRiyalSvg::formatMoneyHtml(number_format((float) ($line['total'] ?? $line['subtotal'] ?? 0), 2), $currency);
            $rowNum = $idx + 1;

            $lineRowsHtml .= <<<HTML
            <tr>
                <td class="num">{$rowNum}</td>
                <td>
                    <div class="item-ar">{$descAr}</div>
                    <div class="item-en">{$descEn}</div>
                </td>
                <td class="num">{$qty}</td>
                <td class="num">{$unitPriceHtml}</td>
                <td class="num strong">{$lineTotalHtml}</td>
            </tr>
HTML;
        }

        $tenantName = htmlspecialchars((string) ($invoice->tenant?->name ?? 'Company'), ENT_QUOTES, 'UTF-8');
        $tenantVat = htmlspecialchars((string) data_get($invoice->tenant?->settings, 'vat_number', '—'), ENT_QUOTES, 'UTF-8');
        $recipientEmail = htmlspecialchars((string) $invoice->recipient_email, ENT_QUOTES, 'UTF-8');
        $invoiceNumber = htmlspecialchars((string) $invoice->invoice_number, ENT_QUOTES, 'UTF-8');
        $issueDate = $invoice->issue_date ? $invoice->issue_date->format('Y-m-d') : now()->format('Y-m-d');
        $dueDate = $invoice->due_date ? $invoice->due_date->format('Y-m-d') : $issueDate;
        $subtotalHtml = SaudiRiyalSvg::formatMoneyHtml(number_format((float) $invoice->subtotal, 2), $currency);
        $taxRateFormatted = number_format((float) $invoice->tax_rate, 0);
        $taxAmountHtml = SaudiRiyalSvg::formatMoneyHtml(number_format((float) $invoice->tax_amount, 2), $currency);
        $totalHtml = SaudiRiyalSvg::formatMoneyHtml(number_format((float) $invoice->total, 2), $currency);
        $notesAr = htmlspecialchars((string) ($invoice->notes_ar ?? ''), ENT_QUOTES, 'UTF-8');
        $notesEn = htmlspecialchars((string) ($invoice->notes_en ?? ''), ENT_QUOTES, 'UTF-8');

        return <<<HTML
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8" />
<title>{$invoiceNumber}</title>
<style>
  * { box-sizing: border-box; }
  body {
    font-family: 'Noto Sans Arabic', 'Noto Kufi Arabic', 'DejaVu Sans', sans-serif;
    color: #0f172a;
    background: #ffffff;
    margin: 0;
    padding: 20px;
    font-size: 12px;
    line-height: 1.6;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    border-bottom: 3px solid {$primaryColor};
    padding-bottom: 16px;
    margin-bottom: 20px;
  }
  .brand-title { font-size: 20px; font-weight: 700; color: {$primaryColor}; margin: 0 0 4px; }
  .brand-sub { font-size: 11px; color: #475569; margin: 0; }
  .doc-title { text-align: left; }
  .doc-title h1 { font-size: 18px; margin: 0; color: #0f172a; }
  .doc-title p { margin: 2px 0 0; color: #64748b; font-size: 11px; }
  .badge {
    display: inline-block;
    margin-top: 6px;
    padding: 3px 10px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 700;
    background: #ecfdf5;
    color: {$primaryColor};
    border: 1px solid #a7f3d0;
  }
  .grid { display: flex; gap: 16px; margin-bottom: 20px; }
  .box {
    flex: 1;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 12px 14px;
    background: #f8fafc;
  }
  .box h3 { margin: 0 0 8px; font-size: 12px; color: {$primaryColor}; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
  .meta-row { display: flex; justify-content: space-between; margin-bottom: 4px; font-size: 11px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
  th {
    background: {$primaryColor};
    color: #ffffff;
    padding: 9px 10px;
    text-align: right;
    font-size: 11px;
  }
  td { padding: 9px 10px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
  .num { text-align: left; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .strong { font-weight: 700; }
  .item-ar { font-weight: 600; }
  .item-en { font-size: 10px; color: #64748b; }
  .bottom { display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; }
  .qr-card {
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 10px;
    text-align: center;
    width: 150px;
  }
  .qr-card svg { width: 118px; height: 118px; }
  .qr-caption { font-size: 9px; color: #64748b; margin-top: 4px; }
  .totals { width: 290px; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; }
  .totals-row { display: flex; justify-content: space-between; padding: 8px 12px; border-bottom: 1px solid #e2e8f0; }
  .totals-row.grand { background: {$primaryColor}; color: #ffffff; font-weight: 700; font-size: 13px; border-bottom: none; }
  .notes { margin-top: 20px; padding: 12px; border-radius: 8px; background: #f8fafc; border: 1px solid #e2e8f0; font-size: 11px; color: #334155; }
  .footer { margin-top: 26px; text-align: center; font-size: 10px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 10px; }
</style>
</head>
<body>
  <div class="header">
    <div>
      {$logoImgHtml}
      <p class="brand-title">{$platformNameAr}</p>
      <p class="brand-sub">{$platformNameEn}</p>
      <p class="brand-sub">الرقم الضريبي / VAT No: {$platformVat}</p>
      <p class="brand-sub">{$platformAddressAr} — {$platformEmail} — {$platformWebsite}</p>
    </div>
    <div class="doc-title">
      <h1>فاتورة اشتراك ضريبية | Tax Invoice</h1>
      <p>{$invoiceNumber}</p>
      <span class="badge">{$statusLabelAr} / {$statusLabelEn}</span>
    </div>
  </div>

  <div class="grid">
    <div class="box">
      <h3>بيانات الشركة العميلة | Billed To</h3>
      <div class="meta-row"><span>اسم الشركة / Company:</span><strong>{$tenantName}</strong></div>
      <div class="meta-row"><span>البريد المسجل / Email:</span><span>{$recipientEmail}</span></div>
      <div class="meta-row"><span>الرقم الضريبي / VAT:</span><span class="num">{$tenantVat}</span></div>
    </div>
    <div class="box">
      <h3>تفاصيل الفاتورة | Invoice Details</h3>
      <div class="meta-row"><span>رقم الفاتورة / Invoice #:</span><strong class="num">{$invoiceNumber}</strong></div>
      <div class="meta-row"><span>تاريخ الإصدار / Issue Date:</span><span class="num">{$issueDate}</span></div>
      <div class="meta-row"><span>تاريخ الاستحقاق / Due Date:</span><span class="num">{$dueDate}</span></div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width: 36px;">#</th>
        <th>البيان | Description</th>
        <th class="num">الكمية | Qty</th>
        <th class="num">السعر | Price</th>
        <th class="num">الإجمالي | Total</th>
      </tr>
    </thead>
    <tbody>
      {$lineRowsHtml}
    </tbody>
  </table>

  <div class="bottom">
    <div class="qr-card">
      {$qrSvg}
      <div class="qr-caption">رمز الاستجابة الضريبي<br/>Tax Compliance QR</div>
    </div>
    <div class="totals">
      <div class="totals-row">
        <span>المجموع قبل الضريبة | Subtotal</span>
        <span class="num">{$subtotalHtml}</span>
      </div>
      <div class="totals-row">
        <span>ضريبة القيمة المضافة ({$taxRateFormatted}%) | VAT</span>
        <span class="num">{$taxAmountHtml}</span>
      </div>
      <div class="totals-row grand">
        <span>الإجمالي المستحق | Grand Total</span>
        <span class="num">{$totalHtml}</span>
      </div>
    </div>
  </div>

  <div class="notes">
    <div>{$notesAr}</div>
    <div>{$notesEn}</div>
  </div>

  <div class="footer">
    {$platformNameAr} — {$platformNameEn} • الفاتورة الصادرة إلكترونياً معتمدة ولا تتطلب توقيعاً يدوياً.
  </div>
</body>
</html>
HTML;
    }

    /**
     * Generate actual A4 PDF bytes via Gotenberg 8 Chromium engine.
     */
    public function generatePdf(PlatformInvoice $invoice): string
    {
        $html = $this->renderHtml($invoice);

        return $this->gotenbergPdf->htmlToPdf($html, 'A4', 'portrait');
    }
}
