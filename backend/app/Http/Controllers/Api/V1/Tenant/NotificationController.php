<?php

namespace App\Http\Controllers\Api\V1\Tenant;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\TenantNotification;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user('tenant');

        $notifications = TenantNotification::query()
            ->where('user_id', $user->id)
            ->latest('created_at')
            ->limit(40)
            ->get();

        $unreadCount = TenantNotification::query()
            ->where('user_id', $user->id)
            ->whereNull('read_at')
            ->count();

        return ApiResponse::success([
            'notifications' => $notifications,
            'unread_count' => $unreadCount,
        ], 'Notifications fetched.');
    }

    public function markRead(Request $request, TenantNotification $notification): JsonResponse
    {
        /** @var User $user */
        $user = $request->user('tenant');

        if ($notification->user_id !== $user->id) {
            return ApiResponse::error('Notification not found.', 404);
        }

        if ($notification->read_at === null) {
            $notification->forceFill(['read_at' => now()])->save();
        }

        return ApiResponse::success(['notification' => $notification], 'Notification marked as read.');
    }

    public function markAllRead(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user('tenant');

        TenantNotification::query()
            ->where('user_id', $user->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        return ApiResponse::success(null, 'All notifications marked as read.');
    }
}
