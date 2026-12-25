<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PosTable extends Model
{
    use BelongsToTenant, HasUuids;

    public const STATUSES = ['available', 'occupied', 'reserved', 'cleaning'];

    protected $table = 'pos_tables';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'branch_id',
        'dining_area_id',
        'code',
        'name_ar',
        'name_en',
        'capacity',
        'status',
        'current_order_id',
        'is_active',
    ];

    protected $attributes = [
        'capacity' => 4,
        'status' => 'available',
        'is_active' => true,
    ];

    protected function casts(): array
    {
        return [
            'capacity' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function diningArea(): BelongsTo
    {
        return $this->belongsTo(PosDiningArea::class, 'dining_area_id');
    }

    public function currentOrder(): BelongsTo
    {
        return $this->belongsTo(PosOrder::class, 'current_order_id');
    }
}
