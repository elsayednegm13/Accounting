<?php

namespace App\Support;

/**
 * Official Saudi Riyal Currency Symbol approved by the Saudi Central Bank (SAMA).
 * Vector geometry normalized to official viewBox "0 0 1124.14 1256.39" with `fill="currentColor"`
 * for Gotenberg 8 PDF rendering, thermal barcode labels, and print templates.
 */
final class SaudiRiyalSvg
{
    public const VIEWBOX = '0 0 1124.14 1256.39';

    public const PATH_1 = 'M699.62,1113.02h0c-20.06,44.48-33.32,92.75-38.4,143.37l424.51-90.24c20.06-44.47,33.31-92.75,38.4-143.37l-424.51,90.24Z';

    public const PATH_2 = 'M1085.73,895.8c20.06-44.47,33.32-92.75,38.4-143.37l-330.68,70.33v-135.2l292.27-62.11c20.06-44.47,33.32-92.75,38.4-143.37l-330.68,70.27V66.13c-50.67,28.45-95.67,66.32-132.25,110.99v403.35l-132.25,28.11V0c-50.67,28.44-95.67,66.32-132.25,110.99v525.69l-295.91,62.88c-20.06,44.47-33.33,92.75-38.42,143.37l334.33-71.05v170.26l-358.3,76.14c-20.06,44.47-33.32,92.75-38.4,143.37l375.04-79.7c30.53-6.35,56.77-24.4,73.83-49.24l68.78-101.97v-.02c7.14-10.55,11.3-23.27,11.3-36.97v-149.98l132.25-28.11v270.4l424.53-90.28Z';

    public static function inline(string $height = '0.92em', string $class = 'sar-symbol'): string
    {
        $safeHeight = htmlspecialchars($height, ENT_QUOTES, 'UTF-8');
        $safeClass = htmlspecialchars($class, ENT_QUOTES, 'UTF-8');

        return sprintf(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="%s" fill="currentColor" role="img" aria-label="ريال سعودي" data-currency-symbol="SAR" class="%s" style="display:inline-block;height:%s;width:auto;vertical-align:-0.12em;flex-shrink:0;"><path d="%s"/><path d="%s"/></svg>',
            self::VIEWBOX,
            $safeClass,
            $safeHeight,
            self::PATH_1,
            self::PATH_2
        );
    }

    /**
     * Format a pre-formatted numeric string with the official SAMA SVG when currency === 'SAR',
     * or with the standard uppercase currency code otherwise.
     */
    public static function formatMoneyHtml(string $formattedNumber, string $currency, string $height = '0.92em'): string
    {
        $upper = strtoupper(trim($currency ?: 'SAR'));
        $safeNum = htmlspecialchars($formattedNumber, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');

        if ($upper === 'SAR') {
            return sprintf(
                '<span class="money-sar" dir="ltr" style="display:inline-flex;align-items:baseline;gap:2.5px;direction:ltr;unicode-bidi:isolate;font-variant-numeric:tabular-nums;white-space:nowrap;"><span>%s</span>%s</span>',
                $safeNum,
                self::inline($height)
            );
        }

        return sprintf(
            '<span dir="ltr" style="display:inline-block;direction:ltr;unicode-bidi:isolate;font-variant-numeric:tabular-nums;white-space:nowrap;">%s %s</span>',
            $safeNum,
            htmlspecialchars($upper, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8')
        );
    }
}
