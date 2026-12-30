<?php

namespace App\Jobs;

use App\Mail\PlatformCampaignMail;
use App\Models\EmailCampaign;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Mail;
use Throwable;

class SendCampaignEmailJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;

    /** @var list<int> */
    public array $backoff = [10, 60, 300];

    public function __construct(
        public readonly string $campaignId,
        public readonly string $recipientEmail,
        public readonly string $recipientName,
        public readonly string $tenantName,
    ) {
        $this->onQueue('mail');
    }

    public function handle(): void
    {
        /** @var EmailCampaign|null $campaign */
        $campaign = EmailCampaign::query()->find($this->campaignId);
        if ($campaign === null) {
            return;
        }

        try {
            app(\App\Services\Platform\PlatformMailService::class)->applyRuntimeConfig();

            Mail::to($this->recipientEmail)->send(new PlatformCampaignMail(
                subjectAr: $campaign->subject_ar,
                subjectEn: $campaign->subject_en,
                bodyAr: $campaign->body_ar,
                bodyEn: $campaign->body_en,
                recipientName: $this->recipientName,
                tenantName: $this->tenantName,
            ));

            EmailCampaign::query()->whereKey($campaign->id)->increment('sent_count');
        } catch (Throwable $e) {
            EmailCampaign::query()->whereKey($campaign->id)->increment('failed_count');
            throw $e;
        } finally {
            $fresh = EmailCampaign::query()->find($campaign->id);
            if ($fresh !== null && ($fresh->sent_count + $fresh->failed_count) >= $fresh->recipients_count) {
                $finalStatus = $fresh->sent_count > 0 || $fresh->recipients_count === 0
                    ? EmailCampaign::STATUS_SENT
                    : EmailCampaign::STATUS_FAILED;

                $fresh->forceFill([
                    'status' => $finalStatus,
                    'sent_at' => $fresh->sent_at ?? now(),
                ])->save();
            }
        }
    }
}
