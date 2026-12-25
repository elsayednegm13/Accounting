<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class TreasuryAccount extends Model
{
    use BelongsToTenant, HasUuids, SoftDeletes;

    public const TYPES = ['cash', 'bank', 'mada_wallet'];

    protected $table = 'treasury_accounts';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'branch_id',
        'account_id',
        'type',
        'name_ar',
        'name_en',
        'bank_name',
        'iban',
        'account_number',
        'currency',
        'opening_balance',
        'is_default',
        'is_active',
    ];

    protected $attributes = [
        'type' => 'cash',
        'currency' => 'SAR',
        'opening_balance' => '0.0000',
        'is_default' => false,
        'is_active' => true,
    ];

    protected function casts(): array
    {
        return [
            'opening_balance' => 'decimal:4',
            'is_default' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function account(): BelongsTo
    {
        return $this->belongsTo(Account::class, 'account_id');
    }
}
