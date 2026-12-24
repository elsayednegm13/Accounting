<?php

namespace App\Observers;

use App\Core\Tenancy\Exceptions\InvalidTenantSlugException;
use App\Core\Tenancy\Rules\ValidTenantSlug;
use App\Core\Tenancy\TenantCacheService;
use App\Models\Tenant;

class TenantObserver
{
    public function __construct(
        private readonly TenantCacheService $cacheService
    ) {}

    public function saving(Tenant $tenant): void
    {
        $slug = (string) $tenant->slug;

        if (ValidTenantSlug::isReserved($slug)) {
            throw InvalidTenantSlugException::reserved($slug);
        }

        if (! ValidTenantSlug::isValidFormat($slug)) {
            throw InvalidTenantSlugException::invalidFormat($slug);
        }
    }

    public function created(Tenant $tenant): void
    {
        $this->cacheService->forget($tenant);
    }

    public function updated(Tenant $tenant): void
    {
        $this->cacheService->forget(
            $tenant,
            previousSlug: $tenant->getOriginal('slug'),
            previousDomain: $tenant->getOriginal('custom_domain')
        );
    }

    public function deleted(Tenant $tenant): void
    {
        $this->cacheService->forget($tenant);
    }

    public function restored(Tenant $tenant): void
    {
        $this->cacheService->forget($tenant);
    }

    public function forceDeleted(Tenant $tenant): void
    {
        $this->cacheService->forget($tenant);
    }
}
