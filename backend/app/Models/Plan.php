<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Plan extends Model
{
    use HasFactory, HasUuids;

    public const DEFAULT_QUOTAS = [
        'max_users' => 5,
        'max_branches' => 1,
        'max_registers' => 1,
        'max_storage_mb' => 1024,
    ];

    public const DEFAULT_FEATURES = [
        'accounting_core' => true,
        'accounting_suite' => true,
        'invoicing_suite' => true,
        'purchasing_suite' => true,
        'pos_retail' => false,
        'pos_fnb' => false,
        'inventory' => false,
        'internal_chat' => false,
        'custom_print_templates' => false,
        'excel_io' => true,
    ];

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'code',
        'preset_type',
        'name_ar',
        'name_en',
        'description_ar',
        'description_en',
        'price_monthly',
        'price_yearly',
        'currency',
        'trial_days',
        'is_public',
        'is_active',
        'sort_order',
        'quotas',
        'features',
    ];

    protected $attributes = [
        'preset_type' => 'full_suite',
        'currency' => 'SAR',
        'trial_days' => 14,
        'is_public' => true,
        'is_active' => true,
        'sort_order' => 0,
        'quotas' => '{}',
        'features' => '{}',
    ];

    protected function casts(): array
    {
        return [
            'price_monthly' => 'decimal:4',
            'price_yearly' => 'decimal:4',
            'trial_days' => 'integer',
            'is_public' => 'boolean',
            'is_active' => 'boolean',
            'sort_order' => 'integer',
            'quotas' => 'array',
            'features' => 'array',
        ];
    }

    public function tenants(): HasMany
    {
        return $this->hasMany(Tenant::class, 'plan_id');
    }
}
