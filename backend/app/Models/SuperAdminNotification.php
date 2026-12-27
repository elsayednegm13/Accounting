<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SuperAdminNotification extends Model
{
    use HasUuids;

    public const TYPE_NEW_LEAD = 'new_lead';

    public const TYPE_NEW_TICKET = 'new_ticket';

    public const TYPE_BANK_TRANSFER_PENDING = 'bank_transfer_pending';

    public const TYPE_NEW_SUBSCRIPTION = 'new_subscription';

    public const TYPE_PAYMENT_RECEIVED = 'payment_received';

    public const TYPE_INVOICE_EMAILED = 'invoice_emailed';

    public const TYPE_PLAN_CHANGE_REQUESTED = 'plan_change_requested';

    public const TYPE_SYSTEM = 'system';

    protected $table = 'super_admin_notifications';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'super_admin_id',
        'type',
        'title_ar',
        'title_en',
        'body_ar',
        'body_en',
        'action_url',
        'data',
        'read_at',
    ];

    protected $attributes = [
        'type' => self::TYPE_SYSTEM,
        'data' => '{}',
    ];

    protected function casts(): array
    {
        return [
            'data' => 'array',
            'read_at' => 'datetime',
        ];
    }

    public function superAdmin(): BelongsTo
    {
        return $this->belongsTo(SuperAdmin::class, 'super_admin_id');
    }
}
