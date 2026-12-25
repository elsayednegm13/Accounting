<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ItemModifierGroup extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'item_modifier_groups';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'name_ar',
        'name_en',
        'selection_type',
        'is_required',
        'min_select',
        'max_select',
        'is_active',
    ];

    protected $attributes = [
        'selection_type' => 'single',
        'is_required' => false,
        'min_select' => 0,
        'is_active' => true,
    ];

    protected function casts(): array
    {
        return [
            'is_required' => 'boolean',
            'min_select' => 'integer',
            'max_select' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    public function modifiers(): HasMany
    {
        return $this->hasMany(ItemModifier::class, 'modifier_group_id')->orderBy('name_ar');
    }
}
