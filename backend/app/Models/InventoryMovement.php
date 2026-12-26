<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class InventoryMovement extends Model
{
    use BelongsToTenant, HasUuids;

    public const UPDATED_AT = null;

    public const TYPES = [
        'sale',
        'credit_note_return',
        'purchase',
        'purchase_return',
        'manual_in',
        'manual_out',
        'pos_sale',
        'pos_refund',
        'transfer_out',
        'transfer_in',
        'stocktake_gain',
        'stocktake_loss',
        'bundle_component_sale',
        'bundle_component_return',
    ];

    protected $table = 'inventory_movements';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'branch_id',
        'item_id',
        'batch_id',
        'movement_type',
        'quantity_delta',
        'unit_cost',
        'total_cost',
        'stock_after',
        'avg_cost_after',
        'reference_type',
        'reference_id',
        'notes',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'quantity_delta' => 'decimal:4',
            'unit_cost' => 'decimal:4',
            'total_cost' => 'decimal:4',
            'stock_after' => 'decimal:4',
            'avg_cost_after' => 'decimal:4',
            'created_at' => 'datetime',
        ];
    }

    public function item(): BelongsTo
    {
        return $this->belongsTo(Item::class, 'item_id');
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function batch(): BelongsTo
    {
        return $this->belongsTo(ItemBatch::class, 'batch_id');
    }
}
