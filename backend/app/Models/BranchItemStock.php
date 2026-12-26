<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BranchItemStock extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'branch_item_stocks';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'branch_id',
        'item_id',
        'quantity',
        'reserved_quantity',
        'avg_cost',
        'reorder_level',
        'last_movement_at',
    ];

    protected $attributes = [
        'quantity' => '0.0000',
        'reserved_quantity' => '0.0000',
        'avg_cost' => '0.0000',
        'reorder_level' => '0.0000',
    ];

    protected function casts(): array
    {
        return [
            'quantity' => 'decimal:4',
            'reserved_quantity' => 'decimal:4',
            'avg_cost' => 'decimal:4',
            'reorder_level' => 'decimal:4',
            'last_movement_at' => 'datetime',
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
