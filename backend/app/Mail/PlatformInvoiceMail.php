<?php

namespace App\Mail;

use App\Services\Platform\PlatformCacheService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Attachment;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class PlatformInvoiceMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    public int $tries = 3;

    /** @var list<int> */
    public array $backoff = [10, 60, 300];

    /**
     * @param  list<array<string, mixed>>  $lineItems
     */
    public function __construct(
        public readonly string $invoiceId,
        public readonly string $invoiceNumber,
        public readonly string $tenantName,
        public readonly string $issueDate,
        public readonly string $dueDate,
        public readonly string $status,
        public readonly string $currency,
        public readonly string $subtotal,
        public readonly string $taxRate,
        public readonly string $taxAmount,
        public readonly string $total,
        public readonly array $lineItems = [],
        public readonly ?string $pdfBase64 = null,
        public readonly ?string $notesAr = null,
        public readonly ?string $notesEn = null,
        public readonly ?string $paymentUrl = null,
    ) {
        $this->onQueue('mail');
    }

    public function envelope(): Envelope
    {
        $brand = app(PlatformCacheService::class)->getPublicBrandingPayload();

        return new Envelope(
            subject: "فاتورة اشتراك {$brand['name_ar']} {$this->invoiceNumber} | {$brand['name_en']} Subscription Invoice {$this->invoiceNumber}",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.platform-invoice',
            with: [
                'brand' => app(PlatformCacheService::class)->getPublicBrandingPayload(),
            ],
        );
    }

    /**
     * @return array<int, Attachment>
     */
    public function attachments(): array
    {
        if (empty($this->pdfBase64)) {
            return [];
        }

        $bytes = base64_decode($this->pdfBase64, true);
        if ($bytes === false || $bytes === '') {
            return [];
        }

        return [
            Attachment::fromData(
                fn (): string => $bytes,
                "{$this->invoiceNumber}.pdf"
            )->withMime('application/pdf'),
        ];
    }
}
