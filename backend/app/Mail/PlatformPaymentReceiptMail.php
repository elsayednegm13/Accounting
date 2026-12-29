<?php

namespace App\Mail;

use App\Services\Platform\PlatformCacheService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class PlatformPaymentReceiptMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    public int $tries = 3;

    /** @var list<int> */
    public array $backoff = [10, 60, 300];

    public function __construct(
        public readonly string $invoiceNumber,
        public readonly string $tenantName,
        public readonly string $total,
        public readonly string $currency,
        public readonly string $paidAt,
        public readonly ?string $planNameAr = null,
        public readonly ?string $planNameEn = null,
        public readonly ?string $subscriptionEndsAt = null,
        public readonly ?string $paymentReference = null,
    ) {
        $this->onQueue('mail');
    }

    public function envelope(): Envelope
    {
        $brand = app(PlatformCacheService::class)->getPublicBrandingPayload();

        return new Envelope(
            subject: "إيصال سداد وتفعيل الاشتراك {$this->invoiceNumber} — {$brand['name_ar']} | Payment Receipt {$this->invoiceNumber} — {$brand['name_en']}",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.platform-payment-receipt',
            with: [
                'brand' => app(PlatformCacheService::class)->getPublicBrandingPayload(),
            ],
        );
    }
}
