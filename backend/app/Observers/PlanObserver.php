<?php

namespace App\Observers;

use App\Models\Plan;
use App\Services\Platform\PlatformCacheService;

class PlanObserver
{
    public function __construct(
        private readonly PlatformCacheService $cacheService
    ) {}

    public function saved(Plan $plan): void
    {
        $this->cacheService->forgetPublicSite();
    }

    public function deleted(Plan $plan): void
    {
        $this->cacheService->forgetPublicSite();
    }
}
