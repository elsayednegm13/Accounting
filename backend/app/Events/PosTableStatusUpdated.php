<?php

namespace App\Events;

use App\Models\PosTable;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class PosTableStatusUpdated implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    /**
     * @param  array<string, mixed>  $table
     */
    public function __construct(
        public readonly string $tenantId,
        public readonly string $branchId,
        public readonly array $table,
    ) {}

    public static function fromModel(PosTable $table): self
    {
        return new self(
            tenantId: $table->tenant_id,
            branchId: $table->branch_id,
            table: $table->toArray(),
        );
    }

    public function broadcastOn(): array
    {
        return [
            new PrivateChannel("tenant.{$this->tenantId}.pos.tables.{$this->branchId}"),
        ];
    }

    public function broadcastAs(): string
    {
        return 'pos.table.updated';
    }
}
