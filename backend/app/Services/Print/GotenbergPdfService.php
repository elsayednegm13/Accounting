<?php

namespace App\Services\Print;

use Illuminate\Support\Facades\Http;
use RuntimeException;

class GotenbergPdfService
{
    /**
     * Convert a self-contained HTML document to PDF bytes via Gotenberg 8 Chromium API.
     */
    public function htmlToPdf(string $html, string $paperSize = 'A4', string $orientation = 'portrait'): string
    {
        $baseUrl = rtrim((string) config('services.gotenberg.url', 'http://127.0.0.1:3005'), '/');
        $timeout = max(30, (int) config('services.gotenberg.timeout', 30));

        [$paperWidth, $paperHeight, $margin] = match ($paperSize) {
            '80mm' => ['3.15', '11.69', '0.12'],
            '58mm' => ['2.28', '11.69', '0.10'],
            default => ['8.27', '11.69', '0.35'], // Standard ISO A4 in inches
        };

        $response = Http::timeout($timeout)
            ->attach('files', $html, 'index.html', ['Content-Type' => 'text/html; charset=utf-8'])
            ->post("{$baseUrl}/forms/chromium/convert/html", [
                'paperWidth' => $paperWidth,
                'paperHeight' => $paperHeight,
                'landscape' => $orientation === 'landscape' ? 'true' : 'false',
                'printBackground' => 'true',
                'preferCssPageSize' => 'false',
                'marginTop' => $margin,
                'marginBottom' => $margin,
                'marginLeft' => $margin,
                'marginRight' => $margin,
                'waitDelay' => '50ms',
            ]);

        if (! $response->successful()) {
            throw new RuntimeException(sprintf(
                'Gotenberg PDF conversion failed with HTTP %d: %s',
                $response->status(),
                mb_substr($response->body(), 0, 300)
            ));
        }

        $pdfBytes = $response->body();
        if (! str_starts_with($pdfBytes, '%PDF-')) {
            throw new RuntimeException('Gotenberg returned non-PDF binary payload.');
        }

        return $pdfBytes;
    }
}
