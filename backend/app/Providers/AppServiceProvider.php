<?php

namespace App\Providers;

use App\Models\Plan;
use App\Models\PlatformSetting;
use App\Observers\PlanObserver;
use App\Observers\PlatformSettingObserver;
use App\Services\Platform\PlatformCacheService;
use App\Services\Platform\PlatformMailService;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Middleware\TrustProxies;
use Illuminate\Http\Request;
use Illuminate\Queue\Events\JobProcessing;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Throwable;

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

        $this->configureDynamicPlatformMail();
        $this->configureRateLimiters();
    }

    private function configureDynamicPlatformMail(): void
    {
        $apply = function (): void {
            if ($this->app->environment('testing')) {
                return;
            }

            try {
                $this->app->make(PlatformMailService::class)->applyRuntimeConfig();
            } catch (Throwable) {
                // Skip if database or platform_mail_configs is unavailable during bootstrap/migrations.
            }
        };

        $skipConsoleCommands = ['package:discover', 'config:cache', 'config:clear', 'route:cache', 'view:cache', 'optimize', 'migrate'];
        $consoleCommand = $_SERVER['argv'][1] ?? null;

        if (! $this->app->runningInConsole() || ! in_array($consoleCommand, $skipConsoleCommands, true)) {
            $apply();
        }

        Queue::before(static function (JobProcessing $event) use ($apply): void {
            $apply();
        });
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
