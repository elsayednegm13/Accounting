<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PurchaseReturnLine extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'purchase_return_lines';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'purchase_return_id',
        'purchase_bill_line_id',
        'line_number',
        'item_id',
        'batch_id',
        'description',
        'quantity',
        'unit_cost',
        'tax_rate_id',
        'tax_rate',
        'tax_inclusive',
        'taxable_amount',
        'tax_amount',
        'total',
        'wac_unit_cost',
        'wac_total',
    ];

    protected $attributes = [
        'tax_rate' => '0.0000',
        'tax_inclusive' => false,
        'wac_unit_cost' => '0.0000',
        'wac_total' => '0.0000',
    ];

    protected function casts(): array
    {
        return [
            'line_number' => 'integer',
            'quantity' => 'decimal:4',
            'unit_cost' => 'decimal:4',
            'tax_rate' => 'decimal:4',
            'tax_inclusive' => 'boolean',
            'taxable_amount' => 'decimal:4',
            'tax_amount' => 'decimal:4',
            'total' => 'decimal:4',
            'wac_unit_cost' => 'decimal:4',
            'wac_total' => 'decimal:4',
        ];
    }

    public function purchaseReturn(): BelongsTo
    {
        return $this->belongsTo(PurchaseReturn::class, 'purchase_return_id');
    }

    public function purchaseBillLine(): BelongsTo
    {
        return $this->belongsTo(PurchaseBillLine::class, 'purchase_bill_line_id');
    }

    public function item(): BelongsTo
    {
        return $this->belongsTo(Item::class, 'item_id');
    }

    public function batch(): BelongsTo
    {
        return $this->belongsTo(ItemBatch::class, 'batch_id');
    }

    public function taxRate(): BelongsTo
    {
        return $this->belongsTo(TaxRate::class, 'tax_rate_id');
    }
}
