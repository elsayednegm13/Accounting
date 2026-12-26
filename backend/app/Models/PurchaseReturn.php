<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PurchaseReturn extends Model
{
    use BelongsToTenant, HasUuids;

    public const STATUS_DRAFT = 'draft';

    public const STATUS_POSTED = 'posted';

    public const STATUS_CANCELLED = 'cancelled';

    public const SETTLEMENT_PAYABLE_CREDIT = 'payable_credit';

    public const SETTLEMENT_TREASURY_REFUND = 'treasury_refund';

    protected $table = 'purchase_returns';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'branch_id',
        'contact_id',
        'purchase_bill_id',
        'cost_center_id',
        'return_number',
        'status',
        'settlement_mode',
        'treasury_account_id',
        'return_date',
        'currency',
        'subtotal',
        'taxable_amount',
        'tax_total',
        'total',
        'wac_cost_total',
        'cost_variance_amount',
        'journal_entry_id',
        'reason',
        'notes',
        'created_by',
        'posted_by',
        'posted_at',
    ];

    protected $attributes = [
        'status' => self::STATUS_DRAFT,
        'settlement_mode' => self::SETTLEMENT_PAYABLE_CREDIT,
        'currency' => 'SAR',
        'subtotal' => '0.0000',
        'taxable_amount' => '0.0000',
        'tax_total' => '0.0000',
        'total' => '0.0000',
        'wac_cost_total' => '0.0000',
        'cost_variance_amount' => '0.0000',
    ];

    protected function casts(): array
    {
        return [
            'return_date' => 'date:Y-m-d',
            'posted_at' => 'datetime',
            'subtotal' => 'decimal:4',
            'taxable_amount' => 'decimal:4',
            'tax_total' => 'decimal:4',
            'total' => 'decimal:4',
            'wac_cost_total' => 'decimal:4',
            'cost_variance_amount' => 'decimal:4',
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

    public function purchaseBill(): BelongsTo
    {
        return $this->belongsTo(PurchaseBill::class, 'purchase_bill_id');
    }

    public function costCenter(): BelongsTo
    {
        return $this->belongsTo(CostCenter::class, 'cost_center_id');
    }

    public function treasuryAccount(): BelongsTo
    {
        return $this->belongsTo(TreasuryAccount::class, 'treasury_account_id');
    }

    public function journalEntry(): BelongsTo
    {
        return $this->belongsTo(JournalEntry::class, 'journal_entry_id');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(PurchaseReturnLine::class, 'purchase_return_id')->orderBy('line_number');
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
