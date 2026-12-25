<?php

use App\Models\ChatChannelMember;
use App\Models\User;
use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('tenant.{tenantId}.user.{userId}', function (User $user, string $tenantId, string $userId): bool {
    return $user->tenant_id === $tenantId && $user->id === $userId;
});

Broadcast::channel('tenant.{tenantId}.chat.{channelId}', function (User $user, string $tenantId, string $channelId): bool {
    if ($user->tenant_id !== $tenantId) {
        return false;
    }

    return ChatChannelMember::query()
        ->where('channel_id', $channelId)
        ->where('user_id', $user->id)
        ->exists();
});
