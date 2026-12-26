<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PlatformSubscription extends Model
{
    use HasUuids;

    public const CYCLE_MONTHLY = 'monthly';

    public const CYCLE_YEARLY = 'yearly';

    public const VALID_CYCLES = [
        self::CYCLE_MONTHLY,
        self::CYCLE_YEARLY,
    ];

    public const STATUS_TRIAL = 'trial';

    public const STATUS_ACTIVE = 'active';

    public const STATUS_PAST_DUE = 'past_due';

    public const STATUS_CANCELLED = 'cancelled';

    public const STATUS_EXPIRED = 'expired';

    public const VALID_STATUSES = [
        self::STATUS_TRIAL,
        self::STATUS_ACTIVE,
        self::STATUS_PAST_DUE,
        self::STATUS_CANCELLED,
        self::STATUS_EXPIRED,
    ];

    protected $table = 'platform_subscriptions';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'tenant_id',
        'plan_id',
        'billing_cycle',
        'status',
        'price_amount',
        'currency',
        'starts_at',
        'ends_at',
        'auto_renew',
        'cancelled_at',
        'notes',
        'created_by',
    ];

    protected $attributes = [
        'billing_cycle' => self::CYCLE_MONTHLY,
        'status' => self::STATUS_ACTIVE,
        'currency' => 'SAR',
        'auto_renew' => true,
    ];

    protected function casts(): array
    {
        return [
            'price_amount' => 'decimal:4',
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
            'auto_renew' => 'boolean',
            'cancelled_at' => 'datetime',
        ];
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class, 'tenant_id');
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class, 'plan_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(SuperAdmin::class, 'created_by');
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(PlatformInvoice::class, 'subscription_id');
    }
}
