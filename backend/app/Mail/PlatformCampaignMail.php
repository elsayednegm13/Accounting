<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class PlatformCampaignMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly string $subjectAr,
        public readonly string $subjectEn,
        public readonly string $bodyAr,
        public readonly string $bodyEn,
        public readonly string $recipientName,
        public readonly string $tenantName,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: "{$this->subjectAr} | {$this->subjectEn}",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.platform-campaign',
        );
    }
}
