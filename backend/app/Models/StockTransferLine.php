<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StockTransferLine extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'stock_transfer_lines';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'stock_transfer_id',
        'line_number',
        'item_id',
        'source_batch_id',
        'batch_number',
        'expiry_date',
        'quantity_shipped',
        'quantity_received',
        'unit_cost',
        'total_cost',
        'notes',
    ];

    protected $attributes = [
        'quantity_received' => '0.0000',
        'unit_cost' => '0.0000',
        'total_cost' => '0.0000',
    ];

    protected function casts(): array
    {
        return [
            'line_number' => 'integer',
            'expiry_date' => 'date:Y-m-d',
            'quantity_shipped' => 'decimal:4',
            'quantity_received' => 'decimal:4',
            'unit_cost' => 'decimal:4',
            'total_cost' => 'decimal:4',
        ];
    }

    public function transfer(): BelongsTo
    {
        return $this->belongsTo(StockTransfer::class, 'stock_transfer_id');
    }

    public function item(): BelongsTo
    {
        return $this->belongsTo(Item::class, 'item_id');
    }

    public function sourceBatch(): BelongsTo
    {
        return $this->belongsTo(ItemBatch::class, 'source_batch_id');
    }
}
