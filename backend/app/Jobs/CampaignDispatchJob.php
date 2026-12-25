<?php

namespace App\Jobs;

use App\Core\Tenancy\TenantContext;
use App\Models\EmailCampaign;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

class CampaignDispatchJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 2;

    public function __construct(
        public readonly string $campaignId
    ) {
        $this->onQueue('mail');
    }

    public function handle(TenantContext $tenantContext): void
    {
        /** @var EmailCampaign|null $campaign */
        $campaign = EmailCampaign::query()->find($this->campaignId);
        if ($campaign === null) {
            return;
        }

        $campaign->forceFill([
            'status' => EmailCampaign::STATUS_SENDING,
            'sent_count' => 0,
            'failed_count' => 0,
        ])->save();

        $tenantsQuery = Tenant::query()->whereNull('deleted_at');

        if ($campaign->audience === 'active_tenants') {
            $tenantsQuery->where('status', Tenant::STATUS_ACTIVE);
        } elseif ($campaign->audience === 'trial_tenants') {
            $tenantsQuery->where('status', Tenant::STATUS_TRIAL);
        } elseif ($campaign->audience === 'plan' && $campaign->plan_id !== null) {
            $tenantsQuery->where('plan_id', $campaign->plan_id);
        }

        $tenants = $tenantsQuery->get();

        /** @var list<array{email: string, name: string, tenant_name: string}> $recipients */
        $recipients = [];

        foreach ($tenants as $tenant) {
            $users = $tenantContext->runForTenant($tenant, static function (): array {
                return User::query()
                    ->where('is_active', true)
                    ->get(['email', 'name'])
                    ->map(static fn (User $u): array => [
                        'email' => $u->email,
                        'name' => $u->name,
                    ])
                    ->all();
            });

            foreach ($users as $user) {
                $recipients[] = [
                    'email' => $user['email'],
                    'name' => $user['name'],
                    'tenant_name' => $tenant->name,
                ];
            }
        }

        $campaign->forceFill([
            'recipients_count' => count($recipients),
        ])->save();

        if ($recipients === []) {
            $campaign->forceFill([
                'status' => EmailCampaign::STATUS_SENT,
                'sent_at' => now(),
            ])->save();

            return;
        }

        foreach ($recipients as $recipient) {
            SendCampaignEmailJob::dispatch(
                campaignId: $campaign->id,
                recipientEmail: $recipient['email'],
                recipientName: $recipient['name'],
                tenantName: $recipient['tenant_name'],
            );
        }
    }
}
