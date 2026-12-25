<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Contact extends Model
{
    use BelongsToTenant, HasUuids, SoftDeletes;

    public const TYPES = ['customer', 'supplier', 'both'];

    protected $table = 'contacts';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'type',
        'code',
        'name_ar',
        'name_en',
        'contact_person',
        'email',
        'phone',
        'vat_number',
        'cr_number',
        'national_address',
        'payment_terms_days',
        'receivable_account_id',
        'payable_account_id',
        'is_walk_in',
        'is_active',
        'notes',
    ];

    protected $attributes = [
        'type' => 'customer',
        'national_address' => '{}',
        'payment_terms_days' => 0,
        'is_walk_in' => false,
        'is_active' => true,
    ];

    protected function casts(): array
    {
        return [
            'national_address' => 'array',
            'payment_terms_days' => 'integer',
            'is_walk_in' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    public function receivableAccount(): BelongsTo
    {
        return $this->belongsTo(Account::class, 'receivable_account_id');
    }

    public function payableAccount(): BelongsTo
    {
        return $this->belongsTo(Account::class, 'payable_account_id');
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(Invoice::class, 'contact_id');
    }

    public function expenses(): HasMany
    {
        return $this->hasMany(Expense::class, 'contact_id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class, 'contact_id');
    }
}
