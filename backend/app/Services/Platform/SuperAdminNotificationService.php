<?php

namespace App\Services\Platform;

use App\Models\SuperAdmin;
use App\Models\SuperAdminNotification;

class SuperAdminNotificationService
{
    /**
     * Broadcast a notification to all active platform Super Admins.
     *
     * @param  array<string, mixed>  $data
     */
    public function notifyAllAdmins(
        string $type,
        string $titleAr,
        string $titleEn,
        ?string $bodyAr = null,
        ?string $bodyEn = null,
        ?string $actionUrl = null,
        array $data = []
    ): int {
        $admins = SuperAdmin::query()
            ->where('is_active', true)
            ->pluck('id');

        $count = 0;
        foreach ($admins as $adminId) {
            SuperAdminNotification::query()->create([
                'super_admin_id' => $adminId,
                'type' => $type,
                'title_ar' => $titleAr,
                'title_en' => $titleEn,
                'body_ar' => $bodyAr,
                'body_en' => $bodyEn,
                'action_url' => $actionUrl,
                'data' => $data,
            ]);
            $count++;
        }

        return $count;
    }
}
