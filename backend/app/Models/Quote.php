<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Quote extends Model
{
    use BelongsToTenant, HasUuids, SoftDeletes;

    public const STATUSES = ['draft', 'sent', 'accepted', 'rejected', 'converted', 'expired'];

    protected $table = 'quotes';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'branch_id',
        'contact_id',
        'quote_number',
        'issue_date',
        'expiry_date',
        'status',
        'currency',
        'exchange_rate',
        'subtotal',
        'discount_total',
        'taxable_amount',
        'tax_total',
        'total',
        'notes_ar',
        'notes_en',
        'terms_ar',
        'terms_en',
        'converted_invoice_id',
        'created_by',
    ];

    protected $attributes = [
        'status' => 'draft',
        'currency' => 'SAR',
        'exchange_rate' => '1.000000',
        'subtotal' => '0.0000',
        'discount_total' => '0.0000',
        'taxable_amount' => '0.0000',
        'tax_total' => '0.0000',
        'total' => '0.0000',
    ];

    protected function casts(): array
    {
        return [
            'issue_date' => 'date:Y-m-d',
            'expiry_date' => 'date:Y-m-d',
            'exchange_rate' => 'decimal:6',
            'subtotal' => 'decimal:4',
            'discount_total' => 'decimal:4',
            'taxable_amount' => 'decimal:4',
            'tax_total' => 'decimal:4',
            'total' => 'decimal:4',
        ];
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class, 'contact_id');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(QuoteLine::class, 'quote_id')->orderBy('line_number');
    }

    public function convertedInvoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class, 'converted_invoice_id');
    }
}
