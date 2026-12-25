<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ItemModifier extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'item_modifiers';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'modifier_group_id',
        'name_ar',
        'name_en',
        'price_delta',
        'is_default',
        'is_active',
    ];

    protected $attributes = [
        'price_delta' => '0.0000',
        'is_default' => false,
        'is_active' => true,
    ];

    protected function casts(): array
    {
        return [
            'price_delta' => 'decimal:4',
            'is_default' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    public function group(): BelongsTo
    {
        return $this->belongsTo(ItemModifierGroup::class, 'modifier_group_id');
    }
}
