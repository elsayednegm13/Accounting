<?php

namespace App\Providers;

use App\Models\Plan;
use App\Models\PlatformSetting;
use App\Observers\PlanObserver;
use App\Observers\PlatformSettingObserver;
use App\Services\Platform\PlatformCacheService;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Middleware\TrustProxies;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(PlatformCacheService::class, static fn (): PlatformCacheService => new PlatformCacheService);
    }

    public function boot(): void
    {
        $trustedProxies = config('app.trusted_proxies', '*');
        if (is_string($trustedProxies) || is_array($trustedProxies)) {
            TrustProxies::at($trustedProxies);
        }

        Plan::observe(PlanObserver::class);
        PlatformSetting::observe(PlatformSettingObserver::class);

        $this->configureRateLimiters();
    }

    private function configureRateLimiters(): void
    {
        RateLimiter::for('auth-login', static function (Request $request): Limit {
            $email = strtolower(trim((string) $request->input('email', '')));

            return Limit::perMinute(10)->by($request->ip().'|'.$email);
        });

        RateLimiter::for('auth-password-reset', static function (Request $request): Limit {
            $email = strtolower(trim((string) $request->input('email', '')));

            return Limit::perMinute(5)->by($request->ip().'|'.$email);
        });

        RateLimiter::for('public-contact', static function (Request $request): Limit {
            return Limit::perMinute(5)->by((string) $request->ip());
        });

        RateLimiter::for('public-checkout', static function (Request $request): Limit {
            return Limit::perMinute(30)->by((string) $request->ip());
        });

        RateLimiter::for('pos-pin-verify', static function (Request $request): Limit {
            $actorKey = $request->user('tenant')?->id ?? 'guest';

            return Limit::perMinute(10)->by($actorKey.'|'.$request->ip());
        });

        RateLimiter::for('heavy-io', static function (Request $request): Limit {
            $actorKey = $request->user('tenant')?->id
                ?? $request->user('super_admin')?->id
                ?? 'guest';

            return Limit::perMinute(30)->by($actorKey.'|'.$request->ip());
        });
    }
}
