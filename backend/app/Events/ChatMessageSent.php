<?php

namespace App\Events;

use App\Models\ChatMessage;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class ChatMessageSent implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    /**
     * @param  array<string, mixed>  $messagePayload
     */
    public function __construct(
        public readonly string $tenantId,
        public readonly string $channelId,
        public readonly array $messagePayload,
    ) {}

    public static function fromModel(ChatMessage $message, array $payload): self
    {
        return new self(
            tenantId: $message->tenant_id,
            channelId: $message->channel_id,
            messagePayload: $payload,
        );
    }

    public function broadcastOn(): array
    {
        return [
            new PrivateChannel("tenant.{$this->tenantId}.chat.{$this->channelId}"),
        ];
    }

    public function broadcastAs(): string
    {
        return 'chat.message.sent';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [
            'channel_id' => $this->channelId,
            'message' => $this->messagePayload,
        ];
    }
}
