<?php

namespace App\Mail;

use App\Services\Platform\PlatformCacheService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class TenantWelcomeMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    public int $tries = 3;

    /** @var list<int> */
    public array $backoff = [10, 60, 300];

    public function __construct(
        public readonly string $tenantName,
        public readonly string $tenantSlug,
        public readonly string $adminName,
        public readonly string $adminEmail,
        public readonly string $portalUrl,
        public readonly string $planNameAr,
        public readonly string $planNameEn,
    ) {
        $this->onQueue('mail');
    }

    public function envelope(): Envelope
    {
        $brand = app(PlatformCacheService::class)->getPublicBrandingPayload();

        return new Envelope(
            subject: "مرحباً بك في {$brand['name_ar']} | Welcome to {$this->tenantName} ({$brand['name_en']})",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.tenant-welcome',
            with: [
                'brand' => app(PlatformCacheService::class)->getPublicBrandingPayload(),
            ],
        );
    }
}
