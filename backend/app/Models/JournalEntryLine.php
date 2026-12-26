<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class JournalEntryLine extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'journal_entry_lines';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'journal_entry_id',
        'line_number',
        'account_id',
        'branch_id',
        'cost_center_id',
        'description',
        'debit',
        'credit',
        'currency',
        'exchange_rate',
        'base_debit',
        'base_credit',
        'meta',
    ];

    protected $attributes = [
        'debit' => '0.0000',
        'credit' => '0.0000',
        'currency' => 'SAR',
        'exchange_rate' => '1.000000',
        'base_debit' => '0.0000',
        'base_credit' => '0.0000',
        'meta' => '{}',
    ];

    protected function casts(): array
    {
        return [
            'line_number' => 'integer',
            'debit' => 'decimal:4',
            'credit' => 'decimal:4',
            'exchange_rate' => 'decimal:6',
            'base_debit' => 'decimal:4',
            'base_credit' => 'decimal:4',
            'meta' => 'array',
        ];
    }

    public function journalEntry(): BelongsTo
    {
        return $this->belongsTo(JournalEntry::class, 'journal_entry_id');
    }

    public function account(): BelongsTo
    {
        return $this->belongsTo(Account::class, 'account_id');
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function costCenter(): BelongsTo
    {
        return $this->belongsTo(CostCenter::class, 'cost_center_id');
    }
}
