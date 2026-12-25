<?php

namespace App\Events;

use App\Models\TenantNotification;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class TenantNotificationCreated implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    /**
     * @param  array<string, mixed>  $notification
     */
    public function __construct(
        public readonly string $tenantId,
        public readonly string $userId,
        public readonly array $notification,
    ) {}

    public static function fromModel(TenantNotification $notification): self
    {
        return new self(
            tenantId: $notification->tenant_id,
            userId: $notification->user_id,
            notification: $notification->toArray(),
        );
    }

    public function broadcastOn(): array
    {
        return [
            new PrivateChannel("tenant.{$this->tenantId}.user.{$this->userId}"),
        ];
    }

    public function broadcastAs(): string
    {
        return 'tenant.notification.created';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [
            'notification' => $this->notification,
        ];
    }
}
