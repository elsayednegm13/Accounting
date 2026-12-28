<?php

use App\Models\Branch;
use App\Models\ChatChannelMember;
use App\Models\User;
use App\Services\Tenancy\BranchScopeService;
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

Broadcast::channel('tenant.{tenantId}.pos.kds.{branchId}', function (User $user, string $tenantId, string $branchId): bool {
    if ($user->tenant_id !== $tenantId) {
        return false;
    }

    if (! Branch::query()->whereKey($branchId)->exists()) {
        return false;
    }

    $scope = app(BranchScopeService::class);

    return $scope->isUnrestricted($user) || in_array($branchId, $scope->allowedBranchIds($user) ?? [], true);
});

Broadcast::channel('tenant.{tenantId}.pos.tables.{branchId}', function (User $user, string $tenantId, string $branchId): bool {
    if ($user->tenant_id !== $tenantId) {
        return false;
    }

    if (! Branch::query()->whereKey($branchId)->exists()) {
        return false;
    }

    $scope = app(BranchScopeService::class);

    return $scope->isUnrestricted($user) || in_array($branchId, $scope->allowedBranchIds($user) ?? [], true);
});
