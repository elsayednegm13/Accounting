<?php

namespace App\Providers;

use App\Models\Plan;
use App\Models\PlatformSetting;
use App\Observers\PlanObserver;
use App\Observers\PlatformSettingObserver;
use App\Services\Platform\PlatformCacheService;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(PlatformCacheService::class, static fn (): PlatformCacheService => new PlatformCacheService);
    }

    public function boot(): void
    {
        Plan::observe(PlanObserver::class);
        PlatformSetting::observe(PlatformSettingObserver::class);
    }
}
