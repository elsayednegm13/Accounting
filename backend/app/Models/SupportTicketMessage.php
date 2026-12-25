<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SupportTicketMessage extends Model
{
    use HasUuids;

    public const SENDER_VISITOR = 'visitor';

    public const SENDER_TENANT_USER = 'tenant_user';

    public const SENDER_SUPER_ADMIN = 'super_admin';

    protected $table = 'support_ticket_messages';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'ticket_id',
        'tenant_id',
        'sender_type',
        'sender_id',
        'sender_name',
        'body',
        'is_internal_note',
    ];

    protected $attributes = [
        'is_internal_note' => false,
    ];

    protected function casts(): array
    {
        return [
            'is_internal_note' => 'boolean',
        ];
    }

    public function ticket(): BelongsTo
    {
        return $this->belongsTo(SupportTicket::class, 'ticket_id');
    }
}
