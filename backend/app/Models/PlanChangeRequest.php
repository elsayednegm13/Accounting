<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PlanChangeRequest extends Model
{
    use HasUuids;

    public const CYCLE_MONTHLY = 'monthly';

    public const CYCLE_YEARLY = 'yearly';

    public const VALID_CYCLES = [
        self::CYCLE_MONTHLY,
        self::CYCLE_YEARLY,
    ];

    public const TYPE_UPGRADE = 'upgrade';

    public const TYPE_DOWNGRADE = 'downgrade';

    public const TYPE_PRESET_SWITCH = 'preset_switch';

    public const TYPE_CUSTOM_REQUEST = 'custom_request';

    public const VALID_TYPES = [
        self::TYPE_UPGRADE,
        self::TYPE_DOWNGRADE,
        self::TYPE_PRESET_SWITCH,
        self::TYPE_CUSTOM_REQUEST,
    ];

    public const MODE_AUTO_SELF_SERVE = 'auto_self_serve';

    public const MODE_ADMIN_REVIEW = 'admin_review';

    public const VALID_MODES = [
        self::MODE_AUTO_SELF_SERVE,
        self::MODE_ADMIN_REVIEW,
    ];

    public const STATUS_PENDING = 'pending';

    public const STATUS_APPROVED_AWAITING_PAYMENT = 'approved_awaiting_payment';

    public const STATUS_COMPLETED = 'completed';

    public const STATUS_REJECTED = 'rejected';

    public const STATUS_CANCELLED = 'cancelled';

    public const VALID_STATUSES = [
        self::STATUS_PENDING,
        self::STATUS_APPROVED_AWAITING_PAYMENT,
        self::STATUS_COMPLETED,
        self::STATUS_REJECTED,
        self::STATUS_CANCELLED,
    ];

    public const OPEN_STATUSES = [
        self::STATUS_PENDING,
        self::STATUS_APPROVED_AWAITING_PAYMENT,
    ];

    protected $table = 'plan_change_requests';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'request_number',
        'tenant_id',
        'requested_by_user_id',
        'current_plan_id',
        'requested_plan_id',
        'billing_cycle',
        'change_type',
        'approval_mode',
        'status',
        'quota_conflicts',
        'custom_price_override',
        'tenant_notes',
        'admin_notes',
        'rejection_reason',
        'platform_invoice_id',
        'reviewed_by',
        'reviewed_at',
        'completed_at',
    ];

    protected $attributes = [
        'billing_cycle' => self::CYCLE_MONTHLY,
        'change_type' => self::TYPE_UPGRADE,
        'approval_mode' => self::MODE_ADMIN_REVIEW,
        'status' => self::STATUS_PENDING,
        'quota_conflicts' => '[]',
    ];

    protected function casts(): array
    {
        return [
            'quota_conflicts' => 'array',
            'custom_price_override' => 'decimal:4',
            'reviewed_at' => 'datetime',
            'completed_at' => 'datetime',
        ];
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class, 'tenant_id');
    }

    public function requestedByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'requested_by_user_id');
    }

    public function currentPlan(): BelongsTo
    {
        return $this->belongsTo(Plan::class, 'current_plan_id');
    }

    public function requestedPlan(): BelongsTo
    {
        return $this->belongsTo(Plan::class, 'requested_plan_id');
    }

    public function platformInvoice(): BelongsTo
    {
        return $this->belongsTo(PlatformInvoice::class, 'platform_invoice_id');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(SuperAdmin::class, 'reviewed_by');
    }
}
