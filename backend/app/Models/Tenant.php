<?php

namespace App\Models;

use App\Services\Platform\TenantFeatureService;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Tenant extends Model
{
    use HasFactory, HasUuids, SoftDeletes;

    public const STATUS_TRIAL = 'trial';

    public const STATUS_ACTIVE = 'active';

    public const STATUS_GRACE = 'grace';

    public const STATUS_READONLY = 'readonly';

    public const STATUS_SUSPENDED = 'suspended';

    public const VALID_STATUSES = [
        self::STATUS_TRIAL,
        self::STATUS_ACTIVE,
        self::STATUS_GRACE,
        self::STATUS_READONLY,
        self::STATUS_SUSPENDED,
    ];

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'name',
        'slug',
        'custom_domain',
        'status',
        'plan_id',
        'deployment_preset',
        'trial_ends_at',
        'subscription_ends_at',
        'locale',
        'currency',
        'timezone',
        'settings',
        'features',
        'feature_overrides',
        'quota_overrides',
        'branding',
    ];

    protected $attributes = [
        'status' => self::STATUS_TRIAL,
        'deployment_preset' => 'full_suite',
        'locale' => 'ar',
        'currency' => 'SAR',
        'timezone' => 'Asia/Riyadh',
        'settings' => '{}',
        'features' => '{}',
        'feature_overrides' => '{}',
        'quota_overrides' => '{}',
        'branding' => '{}',
    ];

    protected function casts(): array
    {
        return [
            'trial_ends_at' => 'datetime',
            'subscription_ends_at' => 'datetime',
            'settings' => 'array',
            'features' => 'array',
            'feature_overrides' => 'array',
            'quota_overrides' => 'array',
            'branding' => 'array',
        ];
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class, 'plan_id');
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class, 'tenant_id');
    }

    public function supportTickets(): HasMany
    {
        return $this->hasMany(SupportTicket::class, 'tenant_id');
    }

    public function isSuspended(): bool
    {
        return $this->status === self::STATUS_SUSPENDED;
    }

    public function isReadOnly(): bool
    {
        return $this->status === self::STATUS_READONLY;
    }

    public function hasFeature(string $feature): bool
    {
        return app(TenantFeatureService::class)->hasFeature($this, $feature);
    }
}
