<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CheckoutSession extends Model
{
    use HasUuids;

    public const STATUS_PENDING = 'pending';

    public const STATUS_AWAITING_BANK_APPROVAL = 'awaiting_bank_approval';

    public const STATUS_PAID = 'paid';

    public const STATUS_COMPLETED = 'completed';

    public const STATUS_FAILED = 'failed';

    public const STATUS_EXPIRED = 'expired';

    public const VALID_STATUSES = [
        self::STATUS_PENDING,
        self::STATUS_AWAITING_BANK_APPROVAL,
        self::STATUS_PAID,
        self::STATUS_COMPLETED,
        self::STATUS_FAILED,
        self::STATUS_EXPIRED,
    ];

    protected $table = 'checkout_sessions';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'session_token',
        'idempotency_key',
        'plan_id',
        'billing_cycle',
        'gateway_code',
        'status',
        'currency',
        'subtotal',
        'tax_rate',
        'tax_amount',
        'total',
        'payer_name',
        'payer_email',
        'payer_phone',
        'gateway_payment_id',
        'bank_receipt_path',
        'bank_receipt_original_name',
        'bank_reviewed_by',
        'bank_reviewed_at',
        'bank_rejection_reason',
        'onboarding_token_hash',
        'onboarding_expires_at',
        'provisioned_tenant_id',
        'platform_invoice_id',
        'expires_at',
        'meta',
    ];

    protected $hidden = [
        'onboarding_token_hash',
        'bank_receipt_path',
    ];

    protected $attributes = [
        'billing_cycle' => PlatformSubscription::CYCLE_MONTHLY,
        'status' => self::STATUS_PENDING,
        'currency' => 'SAR',
        'tax_rate' => '15.0000',
        'meta' => '{}',
    ];

    protected function casts(): array
    {
        return [
            'subtotal' => 'decimal:4',
            'tax_rate' => 'decimal:4',
            'tax_amount' => 'decimal:4',
            'total' => 'decimal:4',
            'bank_reviewed_at' => 'datetime',
            'onboarding_expires_at' => 'datetime',
            'expires_at' => 'datetime',
            'meta' => 'array',
        ];
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class, 'plan_id');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(SuperAdmin::class, 'bank_reviewed_by');
    }

    public function provisionedTenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class, 'provisioned_tenant_id');
    }

    public function platformInvoice(): BelongsTo
    {
        return $this->belongsTo(PlatformInvoice::class, 'platform_invoice_id');
    }
}
