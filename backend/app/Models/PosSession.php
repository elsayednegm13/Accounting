<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PosSession extends Model
{
    use BelongsToTenant, HasUuids;

    public const STATUS_OPEN = 'open';

    public const STATUS_CLOSED = 'closed';

    protected $table = 'pos_sessions';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'branch_id',
        'register_id',
        'session_number',
        'status',
        'opened_by',
        'closed_by',
        'opened_at',
        'closed_at',
        'opening_cash',
        'cash_in_total',
        'cash_out_total',
        'expected_cash',
        'counted_cash',
        'cash_difference',
        'gross_sales',
        'total_refunds',
        'net_sales',
        'total_tax',
        'cash_sales_total',
        'mada_sales_total',
        'card_sales_total',
        'orders_count',
        'refunds_count',
        'closing_journal_entry_id',
        'notes',
    ];

    protected $attributes = [
        'status' => self::STATUS_OPEN,
        'opening_cash' => '0.0000',
        'cash_in_total' => '0.0000',
        'cash_out_total' => '0.0000',
        'expected_cash' => '0.0000',
        'cash_difference' => '0.0000',
        'gross_sales' => '0.0000',
        'total_refunds' => '0.0000',
        'net_sales' => '0.0000',
        'total_tax' => '0.0000',
        'cash_sales_total' => '0.0000',
        'mada_sales_total' => '0.0000',
        'card_sales_total' => '0.0000',
        'orders_count' => 0,
        'refunds_count' => 0,
    ];

    protected function casts(): array
    {
        return [
            'opened_at' => 'datetime',
            'closed_at' => 'datetime',
            'opening_cash' => 'decimal:4',
            'cash_in_total' => 'decimal:4',
            'cash_out_total' => 'decimal:4',
            'expected_cash' => 'decimal:4',
            'counted_cash' => 'decimal:4',
            'cash_difference' => 'decimal:4',
            'gross_sales' => 'decimal:4',
            'total_refunds' => 'decimal:4',
            'net_sales' => 'decimal:4',
            'total_tax' => 'decimal:4',
            'cash_sales_total' => 'decimal:4',
            'mada_sales_total' => 'decimal:4',
            'card_sales_total' => 'decimal:4',
            'orders_count' => 'integer',
            'refunds_count' => 'integer',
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

    public function opener(): BelongsTo
    {
        return $this->belongsTo(User::class, 'opened_by');
    }

    public function closer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'closed_by');
    }

    public function closingJournalEntry(): BelongsTo
    {
        return $this->belongsTo(JournalEntry::class, 'closing_journal_entry_id');
    }

    public function orders(): HasMany
    {
        return $this->hasMany(PosOrder::class, 'session_id');
    }

    public function cashMovements(): HasMany
    {
        return $this->hasMany(PosCashMovement::class, 'session_id')->orderBy('created_at');
    }
}
