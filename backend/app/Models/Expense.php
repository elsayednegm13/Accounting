<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Expense extends Model
{
    use BelongsToTenant, HasUuids;

    public const TYPE_DIRECT = 'direct_expense';

    public const TYPE_SUPPLIER_BILL = 'supplier_bill';

    public const SOURCE_PAYABLE = 'payable';

    public const SOURCE_TREASURY = 'treasury';

    public const SOURCE_PARTNER = 'partner';

    public const STATUS_DRAFT = 'draft';

    public const STATUS_POSTED = 'posted';

    public const STATUS_PARTIALLY_PAID = 'partially_paid';

    public const STATUS_PAID = 'paid';

    protected $table = 'expenses';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'branch_id',
        'cost_center_id',
        'contact_id',
        'expense_number',
        'expense_type',
        'vendor_invoice_number',
        'expense_date',
        'due_date',
        'status',
        'payment_source',
        'treasury_account_id',
        'company_partner_id',
        'receipt_file_id',
        'currency',
        'exchange_rate',
        'subtotal',
        'tax_total',
        'total',
        'paid_amount',
        'balance_due',
        'notes',
        'journal_entry_id',
        'idempotency_key',
        'posted_at',
        'posted_by',
        'created_by',
    ];

    protected $attributes = [
        'expense_type' => self::TYPE_DIRECT,
        'status' => self::STATUS_DRAFT,
        'payment_source' => self::SOURCE_PAYABLE,
        'currency' => 'SAR',
        'exchange_rate' => '1.000000',
        'subtotal' => '0.0000',
        'tax_total' => '0.0000',
        'total' => '0.0000',
        'paid_amount' => '0.0000',
        'balance_due' => '0.0000',
    ];

    protected function casts(): array
    {
        return [
            'expense_date' => 'date:Y-m-d',
            'due_date' => 'date:Y-m-d',
            'posted_at' => 'datetime',
            'exchange_rate' => 'decimal:6',
            'subtotal' => 'decimal:4',
            'tax_total' => 'decimal:4',
            'total' => 'decimal:4',
            'paid_amount' => 'decimal:4',
            'balance_due' => 'decimal:4',
        ];
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class, 'contact_id');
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
        return $this->belongsTo(CompanyPartner::class, 'company_partner_id');
    }

    public function receiptFile(): BelongsTo
    {
        return $this->belongsTo(TenantFile::class, 'receipt_file_id');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(ExpenseLine::class, 'expense_id')->orderBy('line_number');
    }

    public function journalEntry(): BelongsTo
    {
        return $this->belongsTo(JournalEntry::class, 'journal_entry_id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class, 'expense_id')->orderByDesc('payment_date');
    }
}
