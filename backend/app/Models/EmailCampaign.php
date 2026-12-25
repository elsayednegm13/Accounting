<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class EmailCampaign extends Model
{
    use HasUuids;

    public const AUDIENCES = [
        'all_tenants',
        'active_tenants',
        'trial_tenants',
        'plan',
    ];

    public const STATUS_DRAFT = 'draft';

    public const STATUS_QUEUED = 'queued';

    public const STATUS_SENDING = 'sending';

    public const STATUS_SENT = 'sent';

    public const STATUS_FAILED = 'failed';

    protected $table = 'email_campaigns';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'title',
        'subject_ar',
        'subject_en',
        'body_ar',
        'body_en',
        'audience',
        'plan_id',
        'status',
        'recipients_count',
        'sent_count',
        'failed_count',
        'created_by',
        'sent_at',
    ];

    protected $attributes = [
        'status' => self::STATUS_DRAFT,
        'recipients_count' => 0,
        'sent_count' => 0,
        'failed_count' => 0,
    ];

    protected function casts(): array
    {
        return [
            'recipients_count' => 'integer',
            'sent_count' => 'integer',
            'failed_count' => 'integer',
            'sent_at' => 'datetime',
        ];
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class, 'plan_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(SuperAdmin::class, 'created_by');
    }
}
