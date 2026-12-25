<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PosOrderLine extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'pos_order_lines';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'pos_order_id',
        'line_number',
        'item_id',
        'item_name',
        'barcode',
        'quantity',
        'unit_price',
        'modifiers_json',
        'modifiers_total',
        'discount_type',
        'discount_value',
        'tax_rate_id',
        'tax_rate',
        'tax_inclusive',
        'subtotal',
        'discount_amount',
        'taxable_amount',
        'tax_amount',
        'total',
        'cost_unit_price',
        'cogs_amount',
        'kitchen_station',
        'notes',
    ];

    protected $attributes = [
        'modifiers_json' => '[]',
        'modifiers_total' => '0.0000',
        'discount_type' => 'none',
        'discount_value' => '0.0000',
        'tax_rate' => '0.0000',
        'tax_inclusive' => false,
        'subtotal' => '0.0000',
        'discount_amount' => '0.0000',
        'taxable_amount' => '0.0000',
        'tax_amount' => '0.0000',
        'total' => '0.0000',
        'cost_unit_price' => '0.0000',
        'cogs_amount' => '0.0000',
    ];

    protected function casts(): array
    {
        return [
            'line_number' => 'integer',
            'quantity' => 'decimal:4',
            'unit_price' => 'decimal:4',
            'modifiers_json' => 'array',
            'modifiers_total' => 'decimal:4',
            'discount_value' => 'decimal:4',
            'tax_rate' => 'decimal:4',
            'tax_inclusive' => 'boolean',
            'subtotal' => 'decimal:4',
            'discount_amount' => 'decimal:4',
            'taxable_amount' => 'decimal:4',
            'tax_amount' => 'decimal:4',
            'total' => 'decimal:4',
            'cost_unit_price' => 'decimal:4',
            'cogs_amount' => 'decimal:4',
        ];
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(PosOrder::class, 'pos_order_id');
    }

    public function item(): BelongsTo
    {
        return $this->belongsTo(Item::class, 'item_id');
    }

    public function taxRate(): BelongsTo
    {
        return $this->belongsTo(TaxRate::class, 'tax_rate_id');
    }
}
