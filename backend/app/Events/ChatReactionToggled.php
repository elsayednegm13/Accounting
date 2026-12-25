<?php

namespace App\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class ChatReactionToggled implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    /**
     * @param  list<array{emoji: string, count: int, user_ids: list<string>}>  $reactionsSummary
     */
    public function __construct(
        public readonly string $tenantId,
        public readonly string $channelId,
        public readonly string $messageId,
        public readonly string $userId,
        public readonly string $emoji,
        public readonly string $action,
        public readonly array $reactionsSummary,
    ) {}

    public function broadcastOn(): array
    {
        return [
            new PrivateChannel("tenant.{$this->tenantId}.chat.{$this->channelId}"),
        ];
    }

    public function broadcastAs(): string
    {
        return 'chat.reaction.toggled';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [
            'channel_id' => $this->channelId,
            'message_id' => $this->messageId,
            'user_id' => $this->userId,
            'emoji' => $this->emoji,
            'action' => $this->action,
            'reactions' => $this->reactionsSummary,
        ];
    }
}
