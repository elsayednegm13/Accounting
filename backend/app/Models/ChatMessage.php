<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class ChatMessage extends Model
{
    use BelongsToTenant, HasUuids, SoftDeletes;

    protected $table = 'chat_messages';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'channel_id',
        'sender_id',
        'reply_to_message_id',
        'body',
        'mentions',
        'attachment_file_id',
        'edited_at',
    ];

    protected $attributes = [
        'mentions' => '[]',
    ];

    protected function casts(): array
    {
        return [
            'mentions' => 'array',
            'edited_at' => 'datetime',
        ];
    }

    public function channel(): BelongsTo
    {
        return $this->belongsTo(ChatChannel::class, 'channel_id');
    }

    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sender_id');
    }

    public function replyTo(): BelongsTo
    {
        return $this->belongsTo(self::class, 'reply_to_message_id');
    }

    public function attachment(): BelongsTo
    {
        return $this->belongsTo(TenantFile::class, 'attachment_file_id');
    }

    public function reactions(): HasMany
    {
        return $this->hasMany(ChatMessageReaction::class, 'message_id');
    }
}
