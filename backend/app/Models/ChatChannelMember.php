<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ChatChannelMember extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'chat_channel_members';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'channel_id',
        'user_id',
        'role',
        'last_read_at',
    ];

    protected $attributes = [
        'role' => 'member',
    ];

    protected function casts(): array
    {
        return [
            'last_read_at' => 'datetime',
        ];
    }

    public function channel(): BelongsTo
    {
        return $this->belongsTo(ChatChannel::class, 'channel_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
