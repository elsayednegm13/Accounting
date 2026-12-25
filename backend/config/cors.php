<?php

$envOriginPatterns = array_values(array_filter(array_map(
    static function (string $pattern): string {
        $trimmed = trim($pattern);
        if ($trimmed === '') {
            return '';
        }

        // Automatically wrap bare regex strings in #...# delimiters for Fruitcake/Laravel CORS
        if (! str_starts_with($trimmed, '#') && ! str_starts_with($trimmed, '/')) {
            return '#'.$trimmed.'#i';
        }

        return $trimmed;
    },
    explode(',', (string) env('CORS_ALLOWED_ORIGIN_PATTERNS', ''))
)));

return [

    /*
    |--------------------------------------------------------------------------
    | Cross-Origin Resource Sharing (CORS) Configuration
    |--------------------------------------------------------------------------
    */

    'paths' => ['api/*', 'sanctum/csrf-cookie'],

    'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

    'allowed_origins' => array_values(array_filter(array_map(
        static fn (string $origin): string => trim($origin),
        explode(',', (string) env(
            'CORS_ALLOWED_ORIGINS',
            'http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,http://superadmin.localhost:5174,http://localhost:5175,http://127.0.0.1:5175,http://localhost:5176,http://127.0.0.1:5176'
        ))
    ))),

    'allowed_origins_patterns' => array_values(array_unique(array_merge(
        [
            '#^https?://([a-z0-9-]+\.)?localhost(:\d+)?$#',
        ],
        $envOriginPatterns
    ))),

    'allowed_headers' => [
        'Accept',
        'Authorization',
        'Content-Type',
        'Origin',
        'X-Requested-With',
        'X-Tenant-Slug',
        'Idempotency-Key',
    ],

    'exposed_headers' => ['Content-Disposition'],

    'max_age' => 3600,

    'supports_credentials' => false,

];
