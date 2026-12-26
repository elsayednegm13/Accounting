<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class StockTransfer extends Model
{
    use BelongsToTenant, HasUuids;

    public const MODE_TWO_STEP = 'two_step';

    public const MODE_INSTANT = 'instant';

    public const VALID_MODES = [
        self::MODE_TWO_STEP,
        self::MODE_INSTANT,
    ];

    public const STATUS_DRAFT = 'draft';

    public const STATUS_IN_TRANSIT = 'in_transit';

    public const STATUS_RECEIVED = 'received';

    public const STATUS_CANCELLED = 'cancelled';

    public const VALID_STATUSES = [
        self::STATUS_DRAFT,
        self::STATUS_IN_TRANSIT,
        self::STATUS_RECEIVED,
        self::STATUS_CANCELLED,
    ];

    protected $table = 'stock_transfers';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'transfer_number',
        'from_branch_id',
        'to_branch_id',
        'transfer_mode',
        'status',
        'transfer_date',
        'shipped_at',
        'shipped_by',
        'received_at',
        'received_by',
        'total_cost',
        'shipping_journal_entry_id',
        'receiving_journal_entry_id',
        'notes',
        'created_by',
    ];

    protected $attributes = [
        'transfer_mode' => self::MODE_TWO_STEP,
        'status' => self::STATUS_DRAFT,
        'total_cost' => '0.0000',
    ];

    protected function casts(): array
    {
        return [
            'transfer_date' => 'date:Y-m-d',
            'shipped_at' => 'datetime',
            'received_at' => 'datetime',
            'total_cost' => 'decimal:4',
        ];
    }

    public function fromBranch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'from_branch_id');
    }

    public function toBranch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'to_branch_id');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(StockTransferLine::class, 'stock_transfer_id')->orderBy('line_number');
    }

    public function shippingJournal(): BelongsTo
    {
        return $this->belongsTo(JournalEntry::class, 'shipping_journal_entry_id');
    }

    public function receivingJournal(): BelongsTo
    {
        return $this->belongsTo(JournalEntry::class, 'receiving_journal_entry_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
