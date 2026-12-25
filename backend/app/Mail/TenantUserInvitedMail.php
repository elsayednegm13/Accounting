<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class TenantUserInvitedMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    public int $tries = 3;

    /** @var list<int> */
    public array $backoff = [10, 60, 300];

    public function __construct(
        public readonly string $tenantName,
        public readonly string $tenantSlug,
        public readonly string $userName,
        public readonly string $userEmail,
        public readonly string $invitedByName,
        public readonly string $portalUrl,
    ) {
        $this->onQueue('mail');
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: "دعوة للانضمام إلى {$this->tenantName} | You're invited to {$this->tenantName}",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.tenant-user-invited',
        );
    }
}
