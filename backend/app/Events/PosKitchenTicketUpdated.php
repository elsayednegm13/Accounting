<?php

namespace App\Events;

use App\Models\PosKitchenTicket;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class PosKitchenTicketUpdated implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    /**
     * @param  array<string, mixed>  $ticket
     */
    public function __construct(
        public readonly string $tenantId,
        public readonly string $branchId,
        public readonly array $ticket,
    ) {}

    public static function fromModel(PosKitchenTicket $ticket): self
    {
        return new self(
            tenantId: $ticket->tenant_id,
            branchId: $ticket->branch_id,
            ticket: $ticket->toArray(),
        );
    }

    public function broadcastOn(): array
    {
        return [
            new PrivateChannel("tenant.{$this->tenantId}.pos.kds.{$this->branchId}"),
        ];
    }

    public function broadcastAs(): string
    {
        return 'pos.kds.ticket.updated';
    }
}
