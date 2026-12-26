<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Stocktake extends Model
{
    use BelongsToTenant, HasUuids;

    public const SCOPE_FULL = 'full';

    public const SCOPE_CATEGORY = 'category';

    public const SCOPE_PARTIAL = 'partial';

    public const VALID_SCOPES = [
        self::SCOPE_FULL,
        self::SCOPE_CATEGORY,
        self::SCOPE_PARTIAL,
    ];

    public const STATUS_DRAFT = 'draft';

    public const STATUS_IN_PROGRESS = 'in_progress';

    public const STATUS_POSTED = 'posted';

    public const STATUS_CANCELLED = 'cancelled';

    public const VALID_STATUSES = [
        self::STATUS_DRAFT,
        self::STATUS_IN_PROGRESS,
        self::STATUS_POSTED,
        self::STATUS_CANCELLED,
    ];

    protected $table = 'stocktakes';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'branch_id',
        'stocktake_number',
        'scope',
        'category_id',
        'status',
        'snapshot_taken_at',
        'posted_at',
        'posted_by',
        'total_items_counted',
        'total_gain_value',
        'total_loss_value',
        'net_variance_value',
        'adjustment_journal_entry_id',
        'notes',
        'created_by',
    ];

    protected $attributes = [
        'scope' => self::SCOPE_FULL,
        'status' => self::STATUS_DRAFT,
        'total_items_counted' => 0,
        'total_gain_value' => '0.0000',
        'total_loss_value' => '0.0000',
        'net_variance_value' => '0.0000',
    ];

    protected function casts(): array
    {
        return [
            'snapshot_taken_at' => 'datetime',
            'posted_at' => 'datetime',
            'total_items_counted' => 'integer',
            'total_gain_value' => 'decimal:4',
            'total_loss_value' => 'decimal:4',
            'net_variance_value' => 'decimal:4',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(ItemCategory::class, 'category_id');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(StocktakeLine::class, 'stocktake_id');
    }

    public function adjustmentJournal(): BelongsTo
    {
        return $this->belongsTo(JournalEntry::class, 'adjustment_journal_entry_id');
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
