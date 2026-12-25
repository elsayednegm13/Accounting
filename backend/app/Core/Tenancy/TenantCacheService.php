<?php

namespace App\Core\Tenancy;

use App\Models\Tenant;
use Illuminate\Support\Facades\Cache;

class TenantCacheService
{
    public function slugCacheKey(string $slug): string
    {
        return 'tenant:slug:'.strtolower(trim($slug));
    }

    public function idCacheKey(string $id): string
    {
        return 'tenant:id:'.$id;
    }

    public function domainCacheKey(string $domain): string
    {
        return 'tenant:domain:'.strtolower(trim($domain));
    }

    public function findBySlug(string $slug): ?Tenant
    {
        $normalized = strtolower(trim($slug));
        $key = $this->slugCacheKey($normalized);

        $cached = Cache::get($key);

        if (is_array($cached)) {
            return $this->hydrateTenant($cached);
        }

        $tenant = Tenant::query()->where('slug', $normalized)->first();

        if ($tenant !== null) {
            $this->put($tenant);
        }

        return $tenant;
    }

    public function findById(string $id): ?Tenant
    {
        $key = $this->idCacheKey($id);

        $cached = Cache::get($key);

        if (is_array($cached)) {
            return $this->hydrateTenant($cached);
        }

        $tenant = Tenant::query()->find($id);

        if ($tenant !== null) {
            $this->put($tenant);
        }

        return $tenant;
    }

    public function findByCustomDomain(string $domain): ?Tenant
    {
        $normalized = strtolower(trim($domain));
        $key = $this->domainCacheKey($normalized);

        $cached = Cache::get($key);

        if (is_array($cached)) {
            return $this->hydrateTenant($cached);
        }

        $tenant = Tenant::query()->where('custom_domain', $normalized)->first();

        if ($tenant !== null) {
            $this->put($tenant);
        }

        return $tenant;
    }

    public function put(Tenant $tenant): void
    {
        $ttl = (int) config('tenancy.cache_ttl_seconds', 300);
        $rawAttributes = $tenant->getAttributes();

        Cache::put($this->slugCacheKey($tenant->slug), $rawAttributes, $ttl);
        Cache::put($this->idCacheKey($tenant->id), $rawAttributes, $ttl);

        if (! empty($tenant->custom_domain)) {
            Cache::put($this->domainCacheKey($tenant->custom_domain), $rawAttributes, $ttl);
        }
    }

    public function forget(Tenant $tenant, ?string $previousSlug = null, ?string $previousDomain = null): void
    {
        $baseDomain = strtolower(trim((string) config('tenancy.base_domain', 'localhost')));

        Cache::forget($this->slugCacheKey($tenant->slug));
        Cache::forget($this->idCacheKey($tenant->id));
        Cache::forget('caddy:ask:'.strtolower($tenant->slug).'.'.$baseDomain);

        if (! empty($tenant->custom_domain)) {
            Cache::forget($this->domainCacheKey($tenant->custom_domain));
            Cache::forget('caddy:ask:'.strtolower($tenant->custom_domain));
        }

        if ($previousSlug !== null && $previousSlug !== '' && $previousSlug !== $tenant->slug) {
            Cache::forget($this->slugCacheKey($previousSlug));
            Cache::forget('caddy:ask:'.strtolower($previousSlug).'.'.$baseDomain);
        }

        if ($previousDomain !== null && $previousDomain !== '' && $previousDomain !== $tenant->custom_domain) {
            Cache::forget($this->domainCacheKey($previousDomain));
            Cache::forget('caddy:ask:'.strtolower($previousDomain));
        }
    }

    /**
     * @param  array<string, mixed>  $rawAttributes
     */
    private function hydrateTenant(array $rawAttributes): Tenant
    {
        /** @var Tenant $tenant */
        $tenant = (new Tenant)->newFromBuilder($rawAttributes);

        return $tenant;
    }
}
