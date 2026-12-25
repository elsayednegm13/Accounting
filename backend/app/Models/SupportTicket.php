<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SupportTicket extends Model
{
    use HasUuids;

    public const SOURCE_WEBSITE = 'website';

    public const SOURCE_TENANT = 'tenant';

    public const SOURCES = [self::SOURCE_WEBSITE, self::SOURCE_TENANT];

    public const DEPARTMENTS = [
        'sales',
        'technical',
        'billing',
        'accounting_support',
        'general',
    ];

    public const PRIORITIES = [
        'low',
        'medium',
        'high',
        'urgent',
    ];

    public const STATUSES = [
        'open',
        'in_progress',
        'waiting_customer',
        'resolved',
        'closed',
    ];

    protected $table = 'support_tickets';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'ticket_number',
        'source',
        'tenant_id',
        'user_id',
        'requester_name',
        'requester_email',
        'requester_phone',
        'requester_company',
        'department',
        'priority',
        'status',
        'subject',
        'assigned_to',
        'last_reply_at',
    ];

    protected $attributes = [
        'priority' => 'medium',
        'status' => 'open',
    ];

    protected function casts(): array
    {
        return [
            'last_reply_at' => 'datetime',
        ];
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class, 'tenant_id');
    }

    public function assignedAdmin(): BelongsTo
    {
        return $this->belongsTo(SuperAdmin::class, 'assigned_to');
    }

    public function messages(): HasMany
    {
        return $this->hasMany(SupportTicketMessage::class, 'ticket_id')->orderBy('created_at');
    }
}
