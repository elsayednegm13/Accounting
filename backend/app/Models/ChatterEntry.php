<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ChatterEntry extends Model
{
    use BelongsToTenant, HasUuids;

    public const ENTRY_TYPES = ['note', 'activity', 'system_log'];

    public const ALLOWED_ENTITIES = [
        'branch',
        'support_ticket',
        'user',
        'invoice',
        'expense',
        'journal_entry',
        'company_partner',
        'quote',
        'contact',
        'item',
        'stock_transfer',
        'stocktake',
        'purchase_order',
        'purchase_bill',
        'purchase_return',
    ];

    protected $table = 'chatter_entries';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'entity_type',
        'entity_id',
        'author_id',
        'entry_type',
        'body',
        'attachment_file_id',
        'meta',
    ];

    protected $attributes = [
        'entry_type' => 'note',
        'meta' => '{}',
    ];

    protected function casts(): array
    {
        return [
            'meta' => 'array',
        ];
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'author_id');
    }

    public function attachment(): BelongsTo
    {
        return $this->belongsTo(TenantFile::class, 'attachment_file_id');
    }
}
