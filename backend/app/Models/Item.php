<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Item extends Model
{
    use BelongsToTenant, HasUuids, SoftDeletes;

    public const TYPE_SERVICE = 'service';

    public const TYPE_PRODUCT = 'product';

    public const STRUCTURE_SIMPLE = 'simple';

    public const STRUCTURE_VARIABLE_PARENT = 'variable_parent';

    public const STRUCTURE_VARIANT = 'variant';

    public const STRUCTURE_COMPOSITE = 'composite';

    public const VALID_STRUCTURES = [
        self::STRUCTURE_SIMPLE,
        self::STRUCTURE_VARIABLE_PARENT,
        self::STRUCTURE_VARIANT,
        self::STRUCTURE_COMPOSITE,
    ];

    protected $table = 'items';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'category_id',
        'type',
        'item_structure',
        'parent_item_id',
        'variant_attributes',
        'is_sellable',
        'sku',
        'barcode',
        'name_ar',
        'name_en',
        'description_ar',
        'description_en',
        'unit',
        'sale_price',
        'cost_price',
        'tax_rate_id',
        'tax_inclusive',
        'revenue_account_id',
        'cogs_account_id',
        'inventory_account_id',
        'track_inventory',
        'track_batch_expiry',
        'expiry_alert_days',
        'allow_negative_stock_override',
        'current_stock',
        'reorder_level',
        'show_in_pos',
        'kitchen_station',
        'image_file_id',
        'is_active',
    ];

    protected $attributes = [
        'type' => self::TYPE_SERVICE,
        'item_structure' => self::STRUCTURE_SIMPLE,
        'variant_attributes' => '{}',
        'is_sellable' => true,
        'unit' => 'unit',
        'sale_price' => '0.0000',
        'cost_price' => '0.0000',
        'tax_inclusive' => false,
        'track_inventory' => false,
        'track_batch_expiry' => false,
        'expiry_alert_days' => 60,
        'current_stock' => '0.0000',
        'reorder_level' => '0.0000',
        'show_in_pos' => true,
        'is_active' => true,
    ];

    protected function casts(): array
    {
        return [
            'sale_price' => 'decimal:4',
            'cost_price' => 'decimal:4',
            'current_stock' => 'decimal:4',
            'reorder_level' => 'decimal:4',
            'variant_attributes' => 'array',
            'is_sellable' => 'boolean',
            'tax_inclusive' => 'boolean',
            'track_inventory' => 'boolean',
            'track_batch_expiry' => 'boolean',
            'expiry_alert_days' => 'integer',
            'allow_negative_stock_override' => 'boolean',
            'show_in_pos' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(ItemCategory::class, 'category_id');
    }

    public function taxRate(): BelongsTo
    {
        return $this->belongsTo(TaxRate::class, 'tax_rate_id');
    }

    public function revenueAccount(): BelongsTo
    {
        return $this->belongsTo(Account::class, 'revenue_account_id');
    }

    public function cogsAccount(): BelongsTo
    {
        return $this->belongsTo(Account::class, 'cogs_account_id');
    }

    public function inventoryAccount(): BelongsTo
    {
        return $this->belongsTo(Account::class, 'inventory_account_id');
    }

    public function modifierGroups(): BelongsToMany
    {
        return $this->belongsToMany(
            ItemModifierGroup::class,
            'item_modifier_group_item',
            'item_id',
            'modifier_group_id'
        )->withPivot('sort_order')->orderBy('item_modifier_group_item.sort_order');
    }

    public function inventoryMovements(): HasMany
    {
        return $this->hasMany(InventoryMovement::class, 'item_id')->orderByDesc('created_at');
    }

    public function parentItem(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_item_id');
    }

    public function variants(): HasMany
    {
        return $this->hasMany(self::class, 'parent_item_id')->orderBy('sku');
    }

    public function bundleComponents(): HasMany
    {
        return $this->hasMany(ItemBundleComponent::class, 'bundle_item_id');
    }

    public function branchStocks(): HasMany
    {
        return $this->hasMany(BranchItemStock::class, 'item_id');
    }

    public function batches(): HasMany
    {
        return $this->hasMany(ItemBatch::class, 'item_id')->orderBy('expiry_date');
    }
}
