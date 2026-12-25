<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PosKitchenTicket extends Model
{
    use BelongsToTenant, HasUuids;

    public const STATUSES = ['pending', 'preparing', 'ready', 'served', 'cancelled'];

    protected $table = 'pos_kitchen_tickets';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'branch_id',
        'pos_order_id',
        'ticket_number',
        'station',
        'service_type',
        'table_label',
        'status',
        'items_snapshot',
        'notes',
        'started_at',
        'ready_at',
        'served_at',
    ];

    protected $attributes = [
        'station' => 'main',
        'service_type' => 'dine_in',
        'status' => 'pending',
        'items_snapshot' => '[]',
    ];

    protected function casts(): array
    {
        return [
            'items_snapshot' => 'array',
            'started_at' => 'datetime',
            'ready_at' => 'datetime',
            'served_at' => 'datetime',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(PosOrder::class, 'pos_order_id');
    }
}
