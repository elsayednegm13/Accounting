<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StocktakeLine extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'stocktake_lines';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'stocktake_id',
        'item_id',
        'batch_id',
        'system_qty_snapshot',
        'movement_delta_during_count',
        'expected_qty_at_post',
        'counted_qty',
        'variance_qty',
        'unit_cost',
        'variance_value',
        'notes',
    ];

    protected $attributes = [
        'system_qty_snapshot' => '0.0000',
        'movement_delta_during_count' => '0.0000',
        'expected_qty_at_post' => '0.0000',
        'variance_qty' => '0.0000',
        'unit_cost' => '0.0000',
        'variance_value' => '0.0000',
    ];

    protected function casts(): array
    {
        return [
            'system_qty_snapshot' => 'decimal:4',
            'movement_delta_during_count' => 'decimal:4',
            'expected_qty_at_post' => 'decimal:4',
            'counted_qty' => 'decimal:4',
            'variance_qty' => 'decimal:4',
            'unit_cost' => 'decimal:4',
            'variance_value' => 'decimal:4',
        ];
    }

    public function stocktake(): BelongsTo
    {
        return $this->belongsTo(Stocktake::class, 'stocktake_id');
    }

    public function item(): BelongsTo
    {
        return $this->belongsTo(Item::class, 'item_id');
    }

    public function batch(): BelongsTo
    {
        return $this->belongsTo(ItemBatch::class, 'batch_id');
    }
}
