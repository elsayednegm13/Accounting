<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class PlanChangeStatusMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    public int $tries = 3;

    /** @var list<int> */
    public array $backoff = [10, 60, 300];

    public function __construct(
        public readonly string $requestNumber,
        public readonly string $tenantName,
        public readonly string $planNameAr,
        public readonly string $planNameEn,
        public readonly string $status,
        public readonly ?string $reason = null,
        public readonly ?string $paymentUrl = null,
    ) {
        $this->onQueue('mail');
    }

    public function envelope(): Envelope
    {
        $titleAr = $this->status === 'rejected'
            ? "تحديث طلب تغيير الباقة {$this->requestNumber}"
            : "تم اعتماد طلب تغيير الباقة {$this->requestNumber}";
        $titleEn = $this->status === 'rejected'
            ? "Plan Change Request Update {$this->requestNumber}"
            : "Plan Change Request Approved {$this->requestNumber}";

        return new Envelope(
            subject: "{$titleAr} | {$titleEn}",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.plan-change-status',
        );
    }
}
