<?php

namespace App\Core\Tenancy\Middleware;

use App\Core\Tenancy\TenantContext;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class ClearTenantContextMiddleware
{
    public function __construct(
        private readonly TenantContext $tenantContext
    ) {}

    public function handle(Request $request, Closure $next): Response
    {
        try {
            $this->tenantContext->clear();
        } catch (\Throwable) {
            // Connection may be unavailable during degraded health checks.
        }

        return $next($request);
    }

    public function terminate(Request $request, Response $response): void
    {
        try {
            $this->tenantContext->clear();
        } catch (\Throwable) {
            // Connection may be unavailable during degraded health checks.
        }
    }
}
