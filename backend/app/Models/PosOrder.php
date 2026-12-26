<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PosOrder extends Model
{
    use BelongsToTenant, HasUuids;

    public const KIND_SALE = 'sale';

    public const KIND_REFUND = 'refund';

    public const SERVICE_TYPES = ['counter', 'dine_in', 'takeaway', 'delivery'];

    public const STATUS_HELD = 'held';

    public const STATUS_COMPLETED = 'completed';

    public const STATUS_REFUNDED = 'refunded';

    public const STATUS_VOIDED = 'voided';

    protected $table = 'pos_orders';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'branch_id',
        'register_id',
        'session_id',
        'contact_id',
        'cashier_id',
        'order_number',
        'order_kind',
        'service_type',
        'table_id',
        'original_order_id',
        'status',
        'currency',
        'subtotal',
        'discount_total',
        'taxable_amount',
        'tax_total',
        'total',
        'paid_total',
        'change_amount',
        'cogs_total',
        'zatca_uuid',
        'zatca_icv',
        'zatca_pih',
        'zatca_hash',
        'zatca_qr_tlv',
        'client_uuid',
        'idempotency_key',
        'is_offline_synced',
        'offline_created_at',
        'synced_at',
        'manager_approved_by',
        'override_reason',
        'notes',
        'offline_stock_warning',
    ];

    protected $attributes = [
        'order_kind' => self::KIND_SALE,
        'service_type' => 'counter',
        'status' => self::STATUS_HELD,
        'currency' => 'SAR',
        'subtotal' => '0.0000',
        'discount_total' => '0.0000',
        'taxable_amount' => '0.0000',
        'tax_total' => '0.0000',
        'total' => '0.0000',
        'paid_total' => '0.0000',
        'change_amount' => '0.0000',
        'cogs_total' => '0.0000',
        'is_offline_synced' => false,
    ];

    protected function casts(): array
    {
        return [
            'subtotal' => 'decimal:4',
            'discount_total' => 'decimal:4',
            'taxable_amount' => 'decimal:4',
            'tax_total' => 'decimal:4',
            'total' => 'decimal:4',
            'paid_total' => 'decimal:4',
            'change_amount' => 'decimal:4',
            'cogs_total' => 'decimal:4',
            'zatca_icv' => 'integer',
            'is_offline_synced' => 'boolean',
            'offline_created_at' => 'datetime',
            'synced_at' => 'datetime',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function register(): BelongsTo
    {
        return $this->belongsTo(PosRegister::class, 'register_id');
    }

    public function session(): BelongsTo
    {
        return $this->belongsTo(PosSession::class, 'session_id');
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class, 'contact_id');
    }

    public function cashier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cashier_id');
    }

    public function managerApprover(): BelongsTo
    {
        return $this->belongsTo(User::class, 'manager_approved_by');
    }

    public function table(): BelongsTo
    {
        return $this->belongsTo(PosTable::class, 'table_id');
    }

    public function originalOrder(): BelongsTo
    {
        return $this->belongsTo(self::class, 'original_order_id');
    }

    public function refundOrders(): HasMany
    {
        return $this->hasMany(self::class, 'original_order_id');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(PosOrderLine::class, 'pos_order_id')->orderBy('line_number');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(PosOrderPayment::class, 'pos_order_id');
    }

    public function kitchenTickets(): HasMany
    {
        return $this->hasMany(PosKitchenTicket::class, 'pos_order_id');
    }
}
