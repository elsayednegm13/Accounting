<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Invoice extends Model
{
    use BelongsToTenant, HasUuids;

    public const DOC_INVOICE = 'invoice';

    public const DOC_CREDIT_NOTE = 'credit_note';

    public const TYPE_B2B = 'b2b';

    public const TYPE_B2C = 'b2c';

    public const STATUS_DRAFT = 'draft';

    public const STATUS_POSTED = 'posted';

    public const STATUS_PARTIALLY_PAID = 'partially_paid';

    public const STATUS_PAID = 'paid';

    public const STATUS_CREDITED = 'credited';

    protected $table = 'invoices';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'branch_id',
        'cost_center_id',
        'contact_id',
        'document_type',
        'invoice_type',
        'invoice_number',
        'original_invoice_id',
        'quote_id',
        'issue_date',
        'issue_time',
        'due_date',
        'hijri_date',
        'status',
        'currency',
        'exchange_rate',
        'subtotal',
        'discount_total',
        'taxable_amount',
        'tax_total',
        'total',
        'paid_amount',
        'balance_due',
        'zatca_uuid',
        'zatca_icv',
        'zatca_pih',
        'zatca_hash',
        'zatca_qr_tlv',
        'reason',
        'notes_ar',
        'notes_en',
        'journal_entry_id',
        'idempotency_key',
        'posted_at',
        'posted_by',
        'created_by',
    ];

    protected $attributes = [
        'document_type' => self::DOC_INVOICE,
        'invoice_type' => self::TYPE_B2B,
        'status' => self::STATUS_DRAFT,
        'currency' => 'SAR',
        'exchange_rate' => '1.000000',
        'subtotal' => '0.0000',
        'discount_total' => '0.0000',
        'taxable_amount' => '0.0000',
        'tax_total' => '0.0000',
        'total' => '0.0000',
        'paid_amount' => '0.0000',
        'balance_due' => '0.0000',
    ];

    protected function casts(): array
    {
        return [
            'issue_date' => 'date:Y-m-d',
            'issue_time' => 'datetime',
            'due_date' => 'date:Y-m-d',
            'posted_at' => 'datetime',
            'exchange_rate' => 'decimal:6',
            'subtotal' => 'decimal:4',
            'discount_total' => 'decimal:4',
            'taxable_amount' => 'decimal:4',
            'tax_total' => 'decimal:4',
            'total' => 'decimal:4',
            'paid_amount' => 'decimal:4',
            'balance_due' => 'decimal:4',
            'zatca_icv' => 'integer',
        ];
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class, 'contact_id');
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function costCenter(): BelongsTo
    {
        return $this->belongsTo(CostCenter::class, 'cost_center_id');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(InvoiceLine::class, 'invoice_id')->orderBy('line_number');
    }

    public function originalInvoice(): BelongsTo
    {
        return $this->belongsTo(self::class, 'original_invoice_id');
    }

    public function creditNotes(): HasMany
    {
        return $this->hasMany(self::class, 'original_invoice_id');
    }

    public function quote(): BelongsTo
    {
        return $this->belongsTo(Quote::class, 'quote_id');
    }

    public function journalEntry(): BelongsTo
    {
        return $this->belongsTo(JournalEntry::class, 'journal_entry_id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class, 'invoice_id')->orderByDesc('payment_date');
    }
}
