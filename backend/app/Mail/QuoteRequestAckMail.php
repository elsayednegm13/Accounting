<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class QuoteRequestAckMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    public int $tries = 3;

    /** @var list<int> */
    public array $backoff = [10, 60, 300];

    public function __construct(
        public readonly string $leadNumber,
        public readonly string $requesterName,
        public readonly ?string $companyName,
        public readonly string $autoReplyAr,
        public readonly string $autoReplyEn,
    ) {
        $this->onQueue('mail');
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: "استلمنا طلب عرض السعر ({$this->leadNumber}) | Quote Request Received ({$this->leadNumber})",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.quote-request-ack',
        );
    }
}
