<?php

namespace App\Core\Tenancy;

use App\Core\Audit\AuditLogger;
use App\Models\Tenant;
use App\Observers\TenantObserver;
use Illuminate\Foundation\Http\Events\RequestHandled;
use Illuminate\Queue\Events\JobExceptionOccurred;
use Illuminate\Queue\Events\JobFailed;
use Illuminate\Queue\Events\JobProcessed;
use Illuminate\Queue\Events\JobProcessing;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\ServiceProvider;

class TenancyServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(TenantContext::class, static fn (): TenantContext => new TenantContext);
        $this->app->singleton(TenantCacheService::class, static fn (): TenantCacheService => new TenantCacheService);
        $this->app->singleton(AuditLogger::class, static fn ($app): AuditLogger => new AuditLogger($app->make(TenantContext::class)));
    }

    public function boot(): void
    {
        Tenant::observe(TenantObserver::class);

        $this->registerRequestContextCleanup();
        $this->registerQueueTenantIsolation();
    }

    private function registerRequestContextCleanup(): void
    {
        Event::listen(RequestHandled::class, function (): void {
            if ($this->app->bound(TenantContext::class)) {
                try {
                    $this->app->make(TenantContext::class)->clear();
                } catch (\Throwable) {
                    // Connection may be unavailable during degraded health checks.
                }
            }
        });
    }

    private function registerQueueTenantIsolation(): void
    {
        Queue::createPayloadUsing(function (?string $connection, ?string $queue, array $payload): array {
            if (! $this->app->bound(TenantContext::class)) {
                return [];
            }

            $context = $this->app->make(TenantContext::class);

            if (! $context->hasTenant()) {
                return [];
            }

            return [
                'tenant_id' => $context->id(),
            ];
        });

        Queue::before(function (JobProcessing $event): void {
            $context = $this->app->make(TenantContext::class);
            $tenantId = $event->job->payload()['tenant_id'] ?? null;

            if (is_string($tenantId) && $tenantId !== '') {
                $tenant = $this->app->make(TenantCacheService::class)->findById($tenantId);

                if ($tenant !== null) {
                    $context->setTenant($tenant);

                    return;
                }
            }

            $context->clear();
        });

        $clearAfterJob = function (): void {
            if ($this->app->bound(TenantContext::class)) {
                $this->app->make(TenantContext::class)->clear();
            }
        };

        Queue::after(static function (JobProcessed $event) use ($clearAfterJob): void {
            $clearAfterJob();
        });

        Queue::failing(static function (JobFailed $event) use ($clearAfterJob): void {
            $clearAfterJob();
        });

        Queue::exceptionOccurred(static function (JobExceptionOccurred $event) use ($clearAfterJob): void {
            $clearAfterJob();
        });
    }
}
