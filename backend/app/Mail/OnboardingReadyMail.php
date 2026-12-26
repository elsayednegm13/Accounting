<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class OnboardingReadyMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    public int $tries = 3;

    /** @var list<int> */
    public array $backoff = [10, 60, 300];

    public function __construct(
        public readonly string $payerName,
        public readonly string $planNameAr,
        public readonly string $planNameEn,
        public readonly string $onboardingUrl,
        public readonly string $onboardingToken,
        public readonly string $total,
        public readonly string $currency,
        public readonly string $expiresAtIso,
    ) {
        $this->onQueue('mail');
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'تم اعتماد الدفع — أكمل إنشاء حساب شركتك الآن | Payment Approved — Complete Your Setup',
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.onboarding-ready',
        );
    }
}
