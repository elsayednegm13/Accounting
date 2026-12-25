<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class CompanyPartner extends Model
{
    use BelongsToTenant, HasUuids, SoftDeletes;

    protected $table = 'company_partners';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'name_ar',
        'name_en',
        'national_id',
        'ownership_percentage',
        'current_account_id',
        'is_active',
    ];

    protected $attributes = [
        'ownership_percentage' => '0.0000',
        'is_active' => true,
    ];

    protected function casts(): array
    {
        return [
            'ownership_percentage' => 'decimal:4',
            'is_active' => 'boolean',
        ];
    }

    public function currentAccount(): BelongsTo
    {
        return $this->belongsTo(Account::class, 'current_account_id');
    }
}
