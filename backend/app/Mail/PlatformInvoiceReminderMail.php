<?php

namespace App\Mail;

use App\Services\Platform\PlatformCacheService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class PlatformInvoiceReminderMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    public int $tries = 3;

    /** @var list<int> */
    public array $backoff = [10, 60, 300];

    public function __construct(
        public readonly string $invoiceId,
        public readonly string $invoiceNumber,
        public readonly string $tenantName,
        public readonly string $dueDate,
        public readonly string $total,
        public readonly string $currency,
        public readonly string $paymentUrl,
        public readonly bool $isOverdue = false,
        public readonly int $reminderNumber = 1,
    ) {
        $this->onQueue('mail');
    }

    public function envelope(): Envelope
    {
        $brand = app(PlatformCacheService::class)->getPublicBrandingPayload();
        $prefixAr = $this->isOverdue ? 'تذكير عاجل بسداد فاتورة متأخرة' : 'تذكير بسداد فاتورة اشتراك';
        $prefixEn = $this->isOverdue ? 'Overdue Invoice Reminder' : 'Subscription Payment Reminder';

        return new Envelope(
            subject: "{$prefixAr} {$this->invoiceNumber} ({$brand['name_ar']}) | {$prefixEn} {$this->invoiceNumber} ({$brand['name_en']})",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.platform-invoice-reminder',
            with: [
                'brand' => app(PlatformCacheService::class)->getPublicBrandingPayload(),
            ],
        );
    }
}
