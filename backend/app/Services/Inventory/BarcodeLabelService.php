<?php

namespace App\Services\Inventory;

use App\Models\Item;
use App\Models\Tenant;
use App\Services\Operations\LineCalculationService;
use App\Services\Print\GotenbergPdfService;
use App\Support\SaudiRiyalSvg;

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
    public function renderCode128Svg(string $rawValue, int $height = 40, bool $fillContainer = false): string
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
                $rects .= sprintf('<rect x="%d" y="1" width="%d" height="%d" fill="#000000"/>', $runStart, $runWidth, $height);
            }
            $x++;
        }

        $svgHeight = $height + 2;
        $heightStyle = $fillContainer ? '100%' : "{$svgHeight}px";

        return sprintf(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" preserveAspectRatio="none" style="width:100%%;height:%s;background:#ffffff;display:block;">%s</svg>',
            $totalModules,
            $svgHeight,
            $heightStyle,
            $rects
        );
    }

    /**
     * Build a printable HTML sheet (50x25mm, 40x30mm, or A4 grid) for barcode stickers.
     * Uses exact millimeter flex-column geometry to prevent any text clipping and embeds
     * the official SAMA Saudi Riyal SVG whenever currency === 'SAR'.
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
        $currency = strtoupper((string) ($tenant->currency ?: 'SAR'));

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
            $svg = $this->renderCode128Svg($barcodeVal, $size === '50x25mm' ? 28 : 34, true);
            $safeBarcode = htmlspecialchars($barcodeVal, ENT_QUOTES, 'UTF-8');
            $safeName = htmlspecialchars($item->name_ar, ENT_QUOTES, 'UTF-8');

            // Compute VAT-inclusive display price accurately via bcmath (zero float drift)
            $rate = (string) ($item->taxRate?->rate ?? '15.0000');
            $displayPrice = $item->tax_inclusive
                ? $this->calc->roundHalfUp((string) $item->sale_price, 2)
                : $this->calc->roundHalfUp(
                    bcmul((string) $item->sale_price, bcadd('1', bcdiv($rate, '100', 8), 8), 8),
                    2
                );
            $formattedNumber = $this->formatBcAmount($displayPrice, 2);
            $priceHtml = SaudiRiyalSvg::formatMoneyHtml($formattedNumber, $currency, '0.9em');

            $expiryStr = ! empty($entry['expiry_date'])
                ? htmlspecialchars((string) $entry['expiry_date'], ENT_QUOTES, 'UTF-8')
                : null;

            for ($c = 0; $c < $copies; $c++) {
                $companyBlock = $showCompany ? "<div class=\"co\">{$companyName}</div>" : '';
                $nameBlock = $showItemName ? "<div class=\"name\">{$safeName}</div>" : '';
                $priceBlock = $showPrice ? "<span class=\"price\">{$priceHtml}</span>" : '';
                $expiryBlock = ($showExpiry && $expiryStr) ? "<span class=\"exp\">انتهاء: {$expiryStr}</span>" : '';
                $footerClass = ($priceBlock !== '' && $expiryBlock !== '') ? 'meta' : 'meta meta-center';
                $footerBlock = ($priceBlock !== '' || $expiryBlock !== '')
                    ? "<div class=\"{$footerClass}\">{$priceBlock}{$expiryBlock}</div>"
                    : '';

                $labelsHtml .= <<<HTML
                <div class="label">
                  {$companyBlock}
                  {$nameBlock}
                  <div class="bc">{$svg}</div>
                  <div class="code">{$safeBarcode}</div>
                  {$footerBlock}
                </div>
HTML;
            }
        }

        $isA4 = $size === 'a4';
        $labelDimensionsCss = match ($size) {
            '40x30mm' => 'width: 40mm; height: 30mm; padding: 1.8mm 2mm; page-break-after: always;',
            'a4' => 'width: 48mm; height: 28mm; padding: 1.8mm 2mm; border: 0.3mm dashed #cbd5e1;',
            default => 'width: 50mm; height: 25mm; padding: 1.5mm 2mm; page-break-after: always;',
        };

        $barcodeHeightCss = match ($size) {
            '40x30mm' => '10.5mm',
            'a4' => '9.5mm',
            default => '8.5mm',
        };

        $sheetClass = $isA4 ? 'sheet is-a4' : 'sheet is-thermal';

        return <<<HTML
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8" />
<title>ملصقات الباركود</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; scrollbar-width: thin; scrollbar-color: rgba(148, 163, 184, 0.5) transparent; }
  ::-webkit-scrollbar { width: 6px; height: 6px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background-color: rgba(148, 163, 184, 0.5); border-radius: 9999px; }
  ::-webkit-scrollbar-thumb:hover { background-color: rgba(100, 116, 139, 0.7); }

  body {
    font-family: 'Noto Sans Arabic', 'Noto Kufi Arabic', 'DejaVu Sans', sans-serif;
    background: #ffffff;
    color: #000000;
  }

  .sheet.is-a4 {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 3mm;
    padding: 6mm;
    justify-items: center;
  }

  .sheet.is-thermal {
    display: block;
  }

  .label {
    {$labelDimensionsCss}
    background: #ffffff;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    align-items: center;
    text-align: center;
    box-sizing: border-box;
    overflow: hidden;
  }

  .co {
    flex: 0 0 auto;
    width: 100%;
    font-size: 6.5pt;
    line-height: 1.15;
    font-weight: 600;
    color: #334155;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .name {
    flex: 0 0 auto;
    width: 100%;
    font-size: 7.2pt;
    line-height: 1.15;
    font-weight: 700;
    color: #000000;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .bc {
    flex: 0 0 auto;
    height: {$barcodeHeightCss};
    width: 96%;
    max-width: 100%;
    display: flex;
    justify-content: center;
    align-items: center;
    background: #ffffff;
    overflow: hidden;
  }

  .code {
    flex: 0 0 auto;
    width: 100%;
    font-family: 'DejaVu Sans Mono', monospace;
    font-size: 6.5pt;
    line-height: 1;
    letter-spacing: 0.6px;
    color: #0f172a;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .meta {
    flex: 0 0 auto;
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1.5mm;
    font-size: 6.8pt;
    line-height: 1.1;
    font-weight: 700;
    color: #000000;
  }

  .meta.meta-center {
    justify-content: center;
  }

  .price {
    font-variant-numeric: tabular-nums;
    display: inline-flex;
    align-items: center;
  }

  .exp {
    font-size: 5.8pt;
    line-height: 1.1;
    color: #334155;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  @media screen {
    body {
      padding: 12px;
      background: #f8fafc;
    }
    .sheet.is-thermal {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
    }
    .label {
      border: 1px dashed #cbd5e1;
      border-radius: 4px;
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
    }
  }
</style>
</head>
<body>
  <div class="{$sheetClass}">{$labelsHtml}</div>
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

    private function formatBcAmount(string $val, int $decimals = 2): string
    {
        $scaled = bcadd(is_numeric($val) ? $val : '0', '0', $decimals);
        $negative = str_starts_with($scaled, '-');
        $unsigned = $negative ? substr($scaled, 1) : $scaled;
        [$intPart, $fracPart] = array_pad(explode('.', $unsigned, 2), 2, str_repeat('0', $decimals));
        $grouped = preg_replace('/\B(?=(\d{3})+(?!\d))/', ',', $intPart) ?? $intPart;
        $formatted = $decimals > 0 ? "{$grouped}.{$fracPart}" : $grouped;

        return $negative ? "-{$formatted}" : $formatted;
    }
}
