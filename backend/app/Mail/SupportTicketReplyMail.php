<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class SupportTicketReplyMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    public int $tries = 3;

    /** @var list<int> */
    public array $backoff = [10, 60, 300];

    public function __construct(
        public readonly string $ticketNumber,
        public readonly string $subjectLine,
        public readonly string $requesterName,
        public readonly string $responderName,
        public readonly string $replyBody,
        public readonly string $ticketStatus,
    ) {
        $this->onQueue('mail');
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: "[{$this->ticketNumber}] رد جديد على تذكرتك | New Support Reply — {$this->subjectLine}",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.support-ticket-reply',
        );
    }
}
