<?php

namespace App\Core\Tenancy\Middleware;

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureTenantFeatureMiddleware
{
    public function __construct(
        private readonly TenantContext $tenantContext
    ) {}

    public function handle(Request $request, Closure $next, string $feature): Response
    {
        $tenant = $this->tenantContext->tenant();

        if ($tenant === null) {
            return ApiResponse::error('Tenant context is not initialized.', 404);
        }

        if (! $tenant->hasFeature($feature)) {
            return ApiResponse::error(
                "هذه الوحدة ({$feature}) غير مفعّلة في باقة شركتك | Feature [{$feature}] is not enabled for this tenant.",
                403
            );
        }

        return $next($request);
    }
}
