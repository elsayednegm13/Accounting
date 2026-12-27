<?php

namespace App\Core\Tenancy\Middleware;

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Services\Platform\TenantFeatureService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureTenantFeatureMiddleware
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly TenantFeatureService $featureService,
    ) {}

    public function handle(Request $request, Closure $next, string $feature): Response
    {
        $tenant = $this->tenantContext->tenant();

        if ($tenant === null) {
            return ApiResponse::error('Tenant context is not initialized.', 404);
        }

        // Supports pipe-separated OR expressions (e.g. `pos_retail|pos_fnb`) as well as single feature flags
        $requiredAny = array_filter(array_map('trim', explode('|', $feature)));
        $effective = $this->featureService->effectiveFeatures($tenant);
        $enabled = false;
        foreach ($requiredAny as $candidate) {
            if (! empty($effective[$candidate])) {
                $enabled = true;
                break;
            }
        }

        if (! $enabled) {
            return ApiResponse::error(
                "هذه الوحدة ({$feature}) غير مفعّلة في باقة شركتك | Feature [{$feature}] is not enabled for this tenant.",
                403
            );
        }

        return $next($request);
    }
}
