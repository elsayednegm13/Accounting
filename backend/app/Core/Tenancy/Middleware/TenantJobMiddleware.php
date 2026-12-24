<?php

namespace App\Core\Tenancy\Middleware;

use App\Core\Tenancy\TenantCacheService;
use App\Core\Tenancy\TenantContext;
use Closure;
use RuntimeException;

/**
 * Explicit Job Middleware for tenant-aware queued jobs.
 * Initializes TenantContext + PostgreSQL RLS prior to job execution and clears afterwards.
 */
class TenantJobMiddleware
{
    public function __construct(
        private readonly ?string $tenantId = null
    ) {}

    public function handle(object $job, Closure $next): void
    {
        /** @var TenantContext $context */
        $context = app(TenantContext::class);

        $resolvedTenantId = $this->tenantId
            ?? (property_exists($job, 'tenantId') && is_string($job->tenantId) ? $job->tenantId : null);

        if ($resolvedTenantId === null || $resolvedTenantId === '') {
            $context->clear();

            try {
                $next($job);
            } finally {
                $context->clear();
            }

            return;
        }

        /** @var TenantCacheService $cacheService */
        $cacheService = app(TenantCacheService::class);
        $tenant = $cacheService->findById($resolvedTenantId);

        if ($tenant === null) {
            $context->clear();

            throw new RuntimeException("Tenant [{$resolvedTenantId}] could not be resolved for queued job.");
        }

        $context->runForTenant($tenant, static function () use ($next, $job): void {
            $next($job);
        });
    }
}
