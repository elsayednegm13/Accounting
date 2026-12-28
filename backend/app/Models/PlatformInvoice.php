<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PlatformInvoice extends Model
{
    use HasUuids;

    public const STATUS_DRAFT = 'draft';

    public const STATUS_ISSUED = 'issued';

    public const STATUS_PAID = 'paid';

    public const STATUS_OVERDUE = 'overdue';

    public const STATUS_VOID = 'void';

    public const VALID_STATUSES = [
        self::STATUS_DRAFT,
        self::STATUS_ISSUED,
        self::STATUS_PAID,
        self::STATUS_OVERDUE,
        self::STATUS_VOID,
    ];

    public const PURPOSE_SUBSCRIPTION = 'subscription';

    public const PURPOSE_RENEWAL = 'renewal';

    public const PURPOSE_PLAN_CHANGE = 'plan_change';

    public const PURPOSE_CUSTOM = 'custom';

    public const VALID_PURPOSES = [
        self::PURPOSE_SUBSCRIPTION,
        self::PURPOSE_RENEWAL,
        self::PURPOSE_PLAN_CHANGE,
        self::PURPOSE_CUSTOM,
    ];

    public const BANK_PENDING_REVIEW = 'pending_review';

    public const BANK_APPROVED = 'approved';

    public const BANK_REJECTED = 'rejected';

    public const VALID_BANK_STATUSES = [
        self::BANK_PENDING_REVIEW,
        self::BANK_APPROVED,
        self::BANK_REJECTED,
    ];

    protected $table = 'platform_invoices';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'invoice_number',
        'tenant_id',
        'subscription_id',
        'plan_id',
        'plan_change_request_id',
        'status',
        'invoice_purpose',
        'billing_cycle',
        'issue_date',
        'due_date',
        'paid_at',
        'currency',
        'subtotal',
        'tax_rate',
        'tax_amount',
        'total',
        'recipient_email',
        'payment_gateway_code',
        'payment_reference',
        'line_items',
        'notes_ar',
        'notes_en',
        'zatca_qr_tlv',
        'last_emailed_at',
        'reminder_count',
        'last_reminded_at',
        'bank_transfer_status',
        'bank_receipt_path',
        'bank_receipt_original_name',
        'bank_rejection_reason',
        'created_by',
    ];

    protected $hidden = [
        'bank_receipt_path',
        'payment_idempotency_key',
    ];

    protected $attributes = [
        'status' => self::STATUS_ISSUED,
        'invoice_purpose' => self::PURPOSE_SUBSCRIPTION,
        'billing_cycle' => PlatformSubscription::CYCLE_MONTHLY,
        'currency' => 'SAR',
        'tax_rate' => '15.0000',
        'line_items' => '[]',
        'reminder_count' => 0,
    ];

    protected function casts(): array
    {
        return [
            'issue_date' => 'date:Y-m-d',
            'due_date' => 'date:Y-m-d',
            'paid_at' => 'datetime',
            'last_emailed_at' => 'datetime',
            'last_reminded_at' => 'datetime',
            'bank_reviewed_at' => 'datetime',
            'reminder_count' => 'integer',
            'subtotal' => 'decimal:4',
            'tax_rate' => 'decimal:4',
            'tax_amount' => 'decimal:4',
            'total' => 'decimal:4',
            'line_items' => 'array',
        ];
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class, 'tenant_id');
    }

    public function subscription(): BelongsTo
    {
        return $this->belongsTo(PlatformSubscription::class, 'subscription_id');
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class, 'plan_id');
    }

    public function planChangeRequest(): BelongsTo
    {
        return $this->belongsTo(PlanChangeRequest::class, 'plan_change_request_id');
    }

    public function bankReviewer(): BelongsTo
    {
        return $this->belongsTo(SuperAdmin::class, 'bank_reviewed_by');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(SuperAdmin::class, 'created_by');
    }
}
