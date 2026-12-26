<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PurchaseOrderLine extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'purchase_order_lines';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'purchase_order_id',
        'line_number',
        'item_id',
        'description',
        'quantity',
        'received_quantity',
        'unit_cost',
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
    ];

    protected $attributes = [
        'received_quantity' => '0.0000',
        'discount_type' => 'none',
        'discount_value' => '0.0000',
        'tax_rate' => '0.0000',
        'tax_inclusive' => false,
    ];

    protected function casts(): array
    {
        return [
            'line_number' => 'integer',
            'quantity' => 'decimal:4',
            'received_quantity' => 'decimal:4',
            'unit_cost' => 'decimal:4',
            'discount_value' => 'decimal:4',
            'tax_rate' => 'decimal:4',
            'tax_inclusive' => 'boolean',
            'subtotal' => 'decimal:4',
            'discount_amount' => 'decimal:4',
            'taxable_amount' => 'decimal:4',
            'tax_amount' => 'decimal:4',
            'total' => 'decimal:4',
        ];
    }

    public function purchaseOrder(): BelongsTo
    {
        return $this->belongsTo(PurchaseOrder::class, 'purchase_order_id');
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
