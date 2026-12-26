<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PurchaseBill extends Model
{
    use BelongsToTenant, HasUuids;

    public const STATUS_DRAFT = 'draft';

    public const STATUS_POSTED = 'posted';

    public const STATUS_PARTIALLY_PAID = 'partially_paid';

    public const STATUS_PAID = 'paid';

    public const STATUS_CANCELLED = 'cancelled';

    public const SOURCE_PAYABLE = 'payable';

    public const SOURCE_TREASURY = 'treasury';

    public const SOURCE_PARTNER = 'partner';

    protected $table = 'purchase_bills';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'branch_id',
        'contact_id',
        'purchase_order_id',
        'cost_center_id',
        'bill_number',
        'supplier_invoice_number',
        'status',
        'payment_source',
        'treasury_account_id',
        'partner_id',
        'bill_date',
        'due_date',
        'currency',
        'subtotal',
        'discount_total',
        'taxable_amount',
        'tax_total',
        'total',
        'paid_amount',
        'returned_amount',
        'balance_due',
        'journal_entry_id',
        'idempotency_key',
        'notes',
        'created_by',
        'posted_by',
        'posted_at',
    ];

    protected $attributes = [
        'status' => self::STATUS_DRAFT,
        'payment_source' => self::SOURCE_PAYABLE,
        'currency' => 'SAR',
        'subtotal' => '0.0000',
        'discount_total' => '0.0000',
        'taxable_amount' => '0.0000',
        'tax_total' => '0.0000',
        'total' => '0.0000',
        'paid_amount' => '0.0000',
        'returned_amount' => '0.0000',
        'balance_due' => '0.0000',
    ];

    protected function casts(): array
    {
        return [
            'bill_date' => 'date:Y-m-d',
            'due_date' => 'date:Y-m-d',
            'posted_at' => 'datetime',
            'subtotal' => 'decimal:4',
            'discount_total' => 'decimal:4',
            'taxable_amount' => 'decimal:4',
            'tax_total' => 'decimal:4',
            'total' => 'decimal:4',
            'paid_amount' => 'decimal:4',
            'returned_amount' => 'decimal:4',
            'balance_due' => 'decimal:4',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class, 'contact_id');
    }

    public function purchaseOrder(): BelongsTo
    {
        return $this->belongsTo(PurchaseOrder::class, 'purchase_order_id');
    }

    public function costCenter(): BelongsTo
    {
        return $this->belongsTo(CostCenter::class, 'cost_center_id');
    }

    public function treasuryAccount(): BelongsTo
    {
        return $this->belongsTo(TreasuryAccount::class, 'treasury_account_id');
    }

    public function partner(): BelongsTo
    {
        return $this->belongsTo(CompanyPartner::class, 'partner_id');
    }

    public function journalEntry(): BelongsTo
    {
        return $this->belongsTo(JournalEntry::class, 'journal_entry_id');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(PurchaseBillLine::class, 'purchase_bill_id')->orderBy('line_number');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class, 'purchase_bill_id')->orderByDesc('payment_date');
    }

    public function returns(): HasMany
    {
        return $this->hasMany(PurchaseReturn::class, 'purchase_bill_id')->orderByDesc('return_date');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function poster(): BelongsTo
    {
        return $this->belongsTo(User::class, 'posted_by');
    }
}
