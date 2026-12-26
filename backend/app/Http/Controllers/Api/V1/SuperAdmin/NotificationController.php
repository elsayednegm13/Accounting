<?php

namespace App\Http\Controllers\Api\V1\SuperAdmin;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\SuperAdmin;
use App\Models\SuperAdminNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $notifications = SuperAdminNotification::query()
            ->where('super_admin_id', $admin->id)
            ->orderByDesc('created_at')
            ->limit(40)
            ->get();

        $unreadCount = SuperAdminNotification::query()
            ->where('super_admin_id', $admin->id)
            ->whereNull('read_at')
            ->count();

        return ApiResponse::success([
            'notifications' => $notifications,
            'unread_count' => $unreadCount,
        ], 'Super Admin notifications fetched.');
    }

    public function markRead(Request $request, SuperAdminNotification $notification): JsonResponse
    {
        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        if ($notification->super_admin_id !== $admin->id) {
            return ApiResponse::error('Notification not found.', 404);
        }

        if ($notification->read_at === null) {
            $notification->forceFill(['read_at' => now()])->save();
        }

        return ApiResponse::success(['notification' => $notification], 'Notification marked as read.');
    }

    public function markAllRead(Request $request): JsonResponse
    {
        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $updatedCount = SuperAdminNotification::query()
            ->where('super_admin_id', $admin->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        return ApiResponse::success(['marked_count' => $updatedCount], 'All notifications marked as read.');
    }
}
