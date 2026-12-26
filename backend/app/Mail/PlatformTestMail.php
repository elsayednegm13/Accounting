<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class PlatformTestMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly string $senderName,
        public readonly string $driver,
        public readonly string $testedAtIso,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'رسالة اختبار لخدمة البريد الإلكتروني | Platform Email Test Verification',
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.platform-test',
        );
    }
}
