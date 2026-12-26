<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ItemBatch extends Model
{
    use BelongsToTenant, HasUuids;

    public const STATUS_ACTIVE = 'active';

    public const STATUS_DEPLETED = 'depleted';

    public const STATUS_EXPIRED = 'expired';

    public const STATUS_QUARANTINED = 'quarantined';

    public const VALID_STATUSES = [
        self::STATUS_ACTIVE,
        self::STATUS_DEPLETED,
        self::STATUS_EXPIRED,
        self::STATUS_QUARANTINED,
    ];

    protected $table = 'item_batches';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'branch_id',
        'item_id',
        'batch_number',
        'manufacture_date',
        'expiry_date',
        'quantity_received',
        'quantity_remaining',
        'unit_cost',
        'status',
        'notes',
    ];

    protected $attributes = [
        'quantity_received' => '0.0000',
        'quantity_remaining' => '0.0000',
        'unit_cost' => '0.0000',
        'status' => self::STATUS_ACTIVE,
    ];

    protected function casts(): array
    {
        return [
            'manufacture_date' => 'date:Y-m-d',
            'expiry_date' => 'date:Y-m-d',
            'quantity_received' => 'decimal:4',
            'quantity_remaining' => 'decimal:4',
            'unit_cost' => 'decimal:4',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function item(): BelongsTo
    {
        return $this->belongsTo(Item::class, 'item_id');
    }
}
