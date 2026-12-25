<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PosOrderPayment extends Model
{
    use BelongsToTenant, HasUuids;

    public const METHODS = ['cash', 'mada', 'card'];

    protected $table = 'pos_order_payments';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'pos_order_id',
        'method',
        'amount',
        'tendered_amount',
        'change_amount',
        'reference',
    ];

    protected $attributes = [
        'method' => 'cash',
        'amount' => '0.0000',
        'tendered_amount' => '0.0000',
        'change_amount' => '0.0000',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:4',
            'tendered_amount' => 'decimal:4',
            'change_amount' => 'decimal:4',
        ];
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(PosOrder::class, 'pos_order_id');
    }
}
