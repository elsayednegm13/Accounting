<?php

namespace App\Observers;

use App\Models\PlatformSetting;
use App\Services\Platform\PlatformCacheService;

class PlatformSettingObserver
{
    public function __construct(
        private readonly PlatformCacheService $cacheService
    ) {}

    public function saved(PlatformSetting $setting): void
    {
        $this->cacheService->forgetPublicSite();
    }

    public function deleted(PlatformSetting $setting): void
    {
        $this->cacheService->forgetPublicSite();
    }
}
