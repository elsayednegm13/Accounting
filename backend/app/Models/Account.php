<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Account extends Model
{
    use BelongsToTenant, HasUuids, SoftDeletes;

    public const TYPES = ['asset', 'liability', 'equity', 'revenue', 'expense'];

    public const SUB_TYPES = [
        'general',
        'cash',
        'bank',
        'pos_clearing',
        'receivable',
        'payable',
        'inventory',
        'inventory_in_transit',
        'inventory_loss',
        'inventory_gain',
        'vat_input',
        'vat_output',
        'vat_settlement',
        'partner_current',
        'capital',
        'retained_earnings',
        'sales_revenue',
        'pos_revenue',
        'sales_returns',
        'cogs',
        'cash_over_short',
    ];

    public const NORMAL_DEBIT = 'debit';

    public const NORMAL_CREDIT = 'credit';

    protected $table = 'accounts';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'parent_id',
        'code',
        'name_ar',
        'name_en',
        'type',
        'sub_type',
        'normal_balance',
        'is_group',
        'is_system',
        'is_active',
        'currency',
        'description_ar',
        'description_en',
    ];

    protected $attributes = [
        'sub_type' => 'general',
        'is_group' => false,
        'is_system' => false,
        'is_active' => true,
        'currency' => 'SAR',
    ];

    protected function casts(): array
    {
        return [
            'is_group' => 'boolean',
            'is_system' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    public static function defaultNormalBalanceForType(string $type): string
    {
        return in_array($type, ['asset', 'expense'], true)
            ? self::NORMAL_DEBIT
            : self::NORMAL_CREDIT;
    }

    public function parent(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_id');
    }

    public function children(): HasMany
    {
        return $this->hasMany(self::class, 'parent_id')->orderBy('code');
    }

    public function journalLines(): HasMany
    {
        return $this->hasMany(JournalEntryLine::class, 'account_id');
    }
}
