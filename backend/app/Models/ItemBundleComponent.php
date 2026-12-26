<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ItemBundleComponent extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'item_bundle_components';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'bundle_item_id',
        'component_item_id',
        'quantity',
    ];

    protected function casts(): array
    {
        return [
            'quantity' => 'decimal:4',
        ];
    }

    public function bundleItem(): BelongsTo
    {
        return $this->belongsTo(Item::class, 'bundle_item_id');
    }

    public function componentItem(): BelongsTo
    {
        return $this->belongsTo(Item::class, 'component_item_id');
    }
}
