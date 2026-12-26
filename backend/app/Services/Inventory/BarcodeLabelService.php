<?php

namespace App\Services\Inventory;

use App\Models\Item;
use App\Models\Tenant;
use App\Services\Operations\LineCalculationService;
use App\Services\Print\GotenbergPdfService;

class BarcodeLabelService
{
    /**
     * Standard Code 128 bit patterns (codes 0..106) for pure-PHP offline vector SVG generation.
     *
     * @var list<string>
     */
    private const CODE128_PATTERNS = [
        '11011001100', '11001101100', '11001100110', '10010011000', '10010001100', '10001001100',
        '10011001000', '10011000100', '10001100100', '11001001000', '11001000100', '11000100100',
        '10110011100', '10011011100', '10011001110', '10111001100', '10011101100', '10011100110',
        '11001110010', '11001011100', '11001001110', '11011100100', '11001110100', '11101101110',
        '11101001100', '11100101100', '11100100110', '11101100100', '11100110100', '11100110010',
        '11011011000', '11011000110', '11000110110', '10100011000', '10001011000', '10001000110',
        '10110001000', '10001101000', '10001100010', '11010001000', '11000101000', '11000100010',
        '10110111000', '10110001110', '10001101110', '10111011000', '10111000110', '10001110110',
        '11101110110', '11010001110', '11000101110', '11011101000', '11011100010', '11011101110',
        '11101011000', '11101000110', '11100010110', '11101101000', '11101100010', '11100011010',
        '11101111010', '11001000010', '11110001010', '10100110000', '10100001100', '10010110000',
        '10010000110', '10000101100', '10000100110', '10110010000', '10110000100', '10011010000',
        '10011000010', '10000110100', '10000110010', '11000010010', '11001010000', '11110111010',
        '11000010100', '10001111010', '10100111100', '10010111100', '10010011110', '10111100100',
        '10011110100', '10011110010', '11110100100', '11110010100', '11110010010', '11011011110',
        '11011110110', '11110110110', '10101111000', '10100011110', '10001011110', '10111101000',
        '10111100010', '11110101000', '11110100010', '10111011110', '10111101110', '11101011110',
        '11110101110', '11010000100', '11010010000', '11010011100', '1100011101011',
    ];

    public function __construct(
        private readonly GotenbergPdfService $gotenbergPdf,
        private readonly LineCalculationService $calc,
    ) {}

    /**
     * Render a crisp Code 128B vector SVG barcode on pure white background with mandatory quiet zones.
     */
    public function renderCode128Svg(string $rawValue, int $height = 40): string
    {
        $clean = preg_replace('/[^\x20-\x7E]/', '', trim($rawValue)) ?: '000000';
        $codes = [104]; // Start Code B
        $checksum = 104;

        $len = strlen($clean);
        for ($i = 0; $i < $len; $i++) {
            $code = ord($clean[$i]) - 32;
            if ($code < 0 || $code > 94) {
                $code = 0;
            }
            $codes[] = $code;
            $checksum += $code * ($i + 1);
        }

        $codes[] = $checksum % 103;
        $codes[] = 106; // Stop pattern

        $bits = '';
        foreach ($codes as $c) {
            $bits .= self::CODE128_PATTERNS[$c] ?? '';
        }

        $quiet = 10;
        $totalModules = strlen($bits) + ($quiet * 2);
        $rects = '';
        $x = $quiet;
        $bitLen = strlen($bits);

        for ($i = 0; $i < $bitLen; $i++) {
            if ($bits[$i] === '1') {
                $runStart = $x;
                $runWidth = 1;
                while ($i + 1 < $bitLen && $bits[$i + 1] === '1') {
                    $i++;
                    $x++;
                    $runWidth++;
                }
                $rects .= sprintf('<rect x="%d" y="2" width="%d" height="%d" fill="#000000"/>', $runStart, $runWidth, $height);
            }
            $x++;
        }

        $svgHeight = $height + 4;

        return sprintf(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" preserveAspectRatio="none" style="width:100%%;height:%dpx;background:#ffffff;display:block;">%s</svg>',
            $totalModules,
            $svgHeight,
            $svgHeight,
            $rects
        );
    }

    /**
     * Build a printable HTML sheet (50x25mm, 40x30mm, or A4 grid) for barcode stickers.
     *
     * @param  list<array{item_id: string, quantity: int, expiry_date?: ?string}>  $entries
     * @param  array<string, mixed>  $options
     */
    public function renderLabelsHtml(Tenant $tenant, array $entries, array $options = []): string
    {
        $size = (string) ($options['label_size'] ?? '50x25mm');
        $showCompany = (bool) ($options['show_company_name'] ?? true);
        $showItemName = (bool) ($options['show_item_name'] ?? true);
        $showPrice = (bool) ($options['show_price'] ?? true);
        $showExpiry = (bool) ($options['show_expiry'] ?? true);

        $companyName = htmlspecialchars((string) (data_get($tenant->settings, 'name_ar') ?: $tenant->name), ENT_QUOTES, 'UTF-8');
        $currency = htmlspecialchars((string) ($tenant->currency ?: 'SAR'), ENT_QUOTES, 'UTF-8');

        $itemIds = array_values(array_unique(array_map(static fn (array $e): string => (string) $e['item_id'], $entries)));
        $itemsById = Item::query()
            ->with('taxRate:id,rate')
            ->whereIn('id', $itemIds)
            ->get()
            ->keyBy('id');

        $labelsHtml = '';
        foreach ($entries as $entry) {
            /** @var Item|null $item */
            $item = $itemsById->get((string) $entry['item_id']);
            if ($item === null) {
                continue;
            }

            $copies = max(1, min(200, (int) ($entry['quantity'] ?? 1)));
            $barcodeVal = $item->barcode ?: $item->sku;
            $svg = $this->renderCode128Svg($barcodeVal, $size === '50x25mm' ? 28 : 34);
            $safeBarcode = htmlspecialchars($barcodeVal, ENT_QUOTES, 'UTF-8');
            $safeName = htmlspecialchars($item->name_ar, ENT_QUOTES, 'UTF-8');

            // Compute VAT-inclusive display price accurately via bcmath
            $rate = (string) ($item->taxRate?->rate ?? '15.0000');
            $displayPrice = $item->tax_inclusive
                ? (string) $item->sale_price
                : $this->calc->roundHalfUp(
                    bcmul((string) $item->sale_price, bcadd('1', bcdiv($rate, '100', 8), 8), 8),
                    2
                );
            $priceStr = number_format((float) $displayPrice, 2)." {$currency}";

            $expiryStr = ! empty($entry['expiry_date'])
                ? htmlspecialchars((string) $entry['expiry_date'], ENT_QUOTES, 'UTF-8')
                : null;

            for ($c = 0; $c < $copies; $c++) {
                $companyBlock = $showCompany ? "<div class=\"co\">{$companyName}</div>" : '';
                $nameBlock = $showItemName ? "<div class=\"name\">{$safeName}</div>" : '';
                $priceBlock = $showPrice ? "<span class=\"price\">{$priceStr}</span>" : '';
                $expiryBlock = ($showExpiry && $expiryStr) ? "<span class=\"exp\">انتهاء: {$expiryStr}</span>" : '';

                $labelsHtml .= <<<HTML
                <div class="label">
                  {$companyBlock}
                  {$nameBlock}
                  <div class="bc">{$svg}</div>
                  <div class="code">{$safeBarcode}</div>
                  <div class="meta">{$priceBlock}{$expiryBlock}</div>
                </div>
HTML;
            }
        }

        $isA4 = $size === 'a4';
        $labelCss = match ($size) {
            '40x30mm' => 'width: 40mm; height: 30mm; padding: 1.8mm; page-break-after: always;',
            'a4' => 'width: 48mm; height: 28mm; padding: 2mm; border: 0.3mm dashed #cbd5e1;',
            default => 'width: 50mm; height: 25mm; padding: 1.5mm; page-break-after: always;',
        };

        $gridCss = $isA4
            ? 'display: grid; grid-template-columns: repeat(4, 1fr); gap: 3mm; padding: 6mm;'
            : 'display: block;';

        return <<<HTML
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8" />
<title>ملصقات الباركود</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: 'Noto Sans Arabic', 'Noto Kufi Arabic', 'DejaVu Sans', sans-serif;
    background: #ffffff;
    color: #000000;
  }
  .sheet { {$gridCss} }
  .label {
    {$labelCss}
    background: #ffffff;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    align-items: center;
    text-align: center;
    overflow: hidden;
  }
  .co { font-size: 7pt; font-weight: 700; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
  .name { font-size: 7.5pt; font-weight: 600; color: #000000; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
  .bc { width: 92%; background: #ffffff; padding: 1px 2px; }
  .code { font-family: monospace; font-size: 6.5pt; letter-spacing: 0.8px; color: #000000; }
  .meta { width: 100%; display: flex; justify-content: space-between; align-items: center; font-size: 7pt; font-weight: 700; }
  .price { font-variant-numeric: tabular-nums; }
  .exp { font-size: 6pt; color: #334155; font-variant-numeric: tabular-nums; }
</style>
</head>
<body>
  <div class="sheet">{$labelsHtml}</div>
</body>
</html>
HTML;
    }

    /**
     * Render printable PDF bytes via Gotenberg 8 Chromium engine.
     *
     * @param  list<array{item_id: string, quantity: int, expiry_date?: ?string}>  $entries
     * @param  array<string, mixed>  $options
     */
    public function generateLabelsPdf(Tenant $tenant, array $entries, array $options = []): string
    {
        $html = $this->renderLabelsHtml($tenant, $entries, $options);
        $size = (string) ($options['label_size'] ?? '50x25mm');

        return $this->gotenbergPdf->htmlToPdf($html, $size === 'a4' ? 'A4' : '58mm', 'portrait');
    }
}
