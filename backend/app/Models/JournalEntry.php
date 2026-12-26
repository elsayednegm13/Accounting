<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class JournalEntry extends Model
{
    use BelongsToTenant, HasUuids;

    public const STATUS_DRAFT = 'draft';

    public const STATUS_POSTED = 'posted';

    public const STATUS_REVERSED = 'reversed';

    public const SOURCE_TYPES = [
        'manual',
        'opening',
        'treasury_transfer',
        'partner_contribution',
        'partner_withdrawal',
        'invoice',
        'credit_note',
        'expense',
        'payment',
        'pos_session',
        'reversal',
        'stock_transfer',
        'stocktake',
        'purchase_bill',
        'purchase_return',
        'pos_cash_movement',
    ];

    protected $table = 'journal_entries';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'branch_id',
        'entry_number',
        'entry_date',
        'period_id',
        'source_type',
        'source_id',
        'status',
        'description',
        'reference',
        'currency',
        'exchange_rate',
        'total_debit',
        'total_credit',
        'idempotency_key',
        'reversed_entry_id',
        'reversal_entry_id',
        'posted_at',
        'posted_by',
        'created_by',
    ];

    protected $attributes = [
        'source_type' => 'manual',
        'status' => self::STATUS_DRAFT,
        'currency' => 'SAR',
        'exchange_rate' => '1.000000',
        'total_debit' => '0.0000',
        'total_credit' => '0.0000',
    ];

    protected function casts(): array
    {
        return [
            'entry_date' => 'date:Y-m-d',
            'exchange_rate' => 'decimal:6',
            'total_debit' => 'decimal:4',
            'total_credit' => 'decimal:4',
            'posted_at' => 'datetime',
        ];
    }

    public function period(): BelongsTo
    {
        return $this->belongsTo(AccountingPeriod::class, 'period_id');
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(JournalEntryLine::class, 'journal_entry_id')->orderBy('line_number');
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function postedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'posted_by');
    }

    public function reversedEntry(): BelongsTo
    {
        return $this->belongsTo(self::class, 'reversed_entry_id');
    }

    public function reversalEntry(): BelongsTo
    {
        return $this->belongsTo(self::class, 'reversal_entry_id');
    }
}
