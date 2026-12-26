<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ContactLead extends Model
{
    use HasUuids;

    public const TYPE_QUOTE_REQUEST = 'quote_request';

    public const TYPE_SALES = 'sales';

    public const TYPE_DEMO_REQUEST = 'demo_request';

    public const TYPE_SUPPORT = 'support';

    public const TYPE_GENERAL = 'general';

    public const VALID_TYPES = [
        self::TYPE_QUOTE_REQUEST,
        self::TYPE_SALES,
        self::TYPE_DEMO_REQUEST,
        self::TYPE_SUPPORT,
        self::TYPE_GENERAL,
    ];

    public const STATUS_NEW = 'new';

    public const STATUS_CONTACTED = 'contacted';

    public const STATUS_QUOTED = 'quoted';

    public const STATUS_CONVERTED = 'converted';

    public const STATUS_ARCHIVED = 'archived';

    public const VALID_STATUSES = [
        self::STATUS_NEW,
        self::STATUS_CONTACTED,
        self::STATUS_QUOTED,
        self::STATUS_CONVERTED,
        self::STATUS_ARCHIVED,
    ];

    protected $table = 'contact_leads';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'lead_number',
        'inquiry_type',
        'name',
        'email',
        'phone',
        'company_name',
        'employees_count',
        'branches_count',
        'interested_plan_id',
        'subject',
        'message',
        'status',
        'assigned_to',
        'internal_notes',
        'support_ticket_id',
        'converted_tenant_id',
        'converted_invoice_id',
        'last_replied_at',
    ];

    protected $attributes = [
        'inquiry_type' => self::TYPE_GENERAL,
        'status' => self::STATUS_NEW,
    ];

    protected function casts(): array
    {
        return [
            'branches_count' => 'integer',
            'last_replied_at' => 'datetime',
        ];
    }

    public function interestedPlan(): BelongsTo
    {
        return $this->belongsTo(Plan::class, 'interested_plan_id');
    }

    public function assignedAdmin(): BelongsTo
    {
        return $this->belongsTo(SuperAdmin::class, 'assigned_to');
    }

    public function supportTicket(): BelongsTo
    {
        return $this->belongsTo(SupportTicket::class, 'support_ticket_id');
    }

    public function convertedTenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class, 'converted_tenant_id');
    }

    public function convertedInvoice(): BelongsTo
    {
        return $this->belongsTo(PlatformInvoice::class, 'converted_invoice_id');
    }
}
