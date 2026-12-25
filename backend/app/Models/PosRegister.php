<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class PosRegister extends Model
{
    use BelongsToTenant, HasUuids, SoftDeletes;

    public const MODES = ['retail', 'fnb', 'hybrid'];

    protected $table = 'pos_registers';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'branch_id',
        'code',
        'name_ar',
        'name_en',
        'mode',
        'cash_treasury_account_id',
        'mada_treasury_account_id',
        'card_treasury_account_id',
        'thermal_width_mm',
        'receipt_header_ar',
        'receipt_header_en',
        'receipt_footer_ar',
        'receipt_footer_en',
        'max_cashier_discount_percent',
        'is_active',
    ];

    protected $attributes = [
        'mode' => 'retail',
        'thermal_width_mm' => 80,
        'max_cashier_discount_percent' => '5.00',
        'is_active' => true,
    ];

    protected function casts(): array
    {
        return [
            'thermal_width_mm' => 'integer',
            'max_cashier_discount_percent' => 'decimal:2',
            'is_active' => 'boolean',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function cashTreasury(): BelongsTo
    {
        return $this->belongsTo(TreasuryAccount::class, 'cash_treasury_account_id');
    }

    public function madaTreasury(): BelongsTo
    {
        return $this->belongsTo(TreasuryAccount::class, 'mada_treasury_account_id');
    }

    public function cardTreasury(): BelongsTo
    {
        return $this->belongsTo(TreasuryAccount::class, 'card_treasury_account_id');
    }

    public function sessions(): HasMany
    {
        return $this->hasMany(PosSession::class, 'register_id')->orderByDesc('opened_at');
    }

    public function openSession(): HasMany
    {
        return $this->hasMany(PosSession::class, 'register_id')->where('status', PosSession::STATUS_OPEN);
    }
}
