<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TaxRate extends Model
{
    use BelongsToTenant, HasUuids;

    public const CATEGORIES = ['standard', 'zero_rated', 'exempt', 'out_of_scope'];

    public const ZATCA_CODES = ['S', 'Z', 'E', 'O'];

    public const SCOPES = ['sales', 'purchases', 'both'];

    protected $table = 'tax_rates';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'code',
        'name_ar',
        'name_en',
        'rate',
        'category',
        'zatca_code',
        'scope',
        'output_account_id',
        'input_account_id',
        'is_default',
        'is_active',
    ];

    protected $attributes = [
        'rate' => '0.0000',
        'category' => 'standard',
        'zatca_code' => 'S',
        'scope' => 'both',
        'is_default' => false,
        'is_active' => true,
    ];

    protected function casts(): array
    {
        return [
            'rate' => 'decimal:4',
            'is_default' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    public function outputAccount(): BelongsTo
    {
        return $this->belongsTo(Account::class, 'output_account_id');
    }

    public function inputAccount(): BelongsTo
    {
        return $this->belongsTo(Account::class, 'input_account_id');
    }
}
