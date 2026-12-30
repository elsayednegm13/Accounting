<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Base Domain & Central Domains
    |--------------------------------------------------------------------------
    */

    'base_domain' => env('TENANCY_BASE_DOMAIN', env('BASE_DOMAIN', 'localhost')),

    'central_domains' => array_values(array_filter(array_map(
        static fn (string $domain): string => strtolower(trim($domain)),
        explode(',', (string) env(
            'TENANCY_CENTRAL_DOMAINS',
            'localhost,127.0.0.1,api.localhost,superadmin.localhost,admin.localhost,app.localhost,pos.localhost,store-accura.com,www.store-accura.com,api.store-accura.com,admin.store-accura.com,superadmin.store-accura.com,app.store-accura.com,pos.store-accura.com,ws.store-accura.com'
        ))
    ))),

    /*
    |--------------------------------------------------------------------------
    | API Header Fallback for Central API Requests
    |--------------------------------------------------------------------------
    */

    'tenant_header' => env('TENANCY_HEADER', 'X-Tenant-Slug'),

    /*
    |--------------------------------------------------------------------------
    | Redis Cache Settings for Tenant Lookup
    |--------------------------------------------------------------------------
    */

    'cache_ttl_seconds' => (int) env('TENANCY_CACHE_TTL', 300),

    /*
    |--------------------------------------------------------------------------
    | Mandatory Reserved Subdomains Blacklist (PROJECT_RULES.md §1.3)
    |--------------------------------------------------------------------------
    */

    'reserved_subdomains' => [
        'www',
        'api',
        'superadmin',
        'admin',
        'pos',
        'app',
        'mail',
        'support',
        'billing',
        'cdn',
        'ws',
        'status',
        'static',
    ],

];
