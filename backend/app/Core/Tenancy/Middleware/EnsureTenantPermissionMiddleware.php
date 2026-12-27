<?php

namespace App\Core\Tenancy\Middleware;

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Models\User;
use App\Services\TenantHub\TenantRbacService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureTenantPermissionMiddleware
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly TenantRbacService $rbacService,
    ) {}

    public function handle(Request $request, Closure $next, string $permission): Response
    {
        $tenant = $this->tenantContext->tenant();
        $user = $request->user('tenant');

        if ($tenant === null || ! ($user instanceof User)) {
            return ApiResponse::error('Unauthenticated.', 401);
        }

        // Support pipe-separated OR permission expressions (e.g. `accounting.view|operations.items.view`)
        $candidates = array_filter(array_map('trim', explode('|', $permission)));
        $allowed = false;
        foreach ($candidates as $candidate) {
            if ($this->rbacService->userHasPermission($tenant, $user, $candidate)) {
                $allowed = true;
                break;
            }
        }

        if (! $allowed) {
            return ApiResponse::error(
                "لا تملك الصلاحية المطلوبة ({$permission}) | Missing required permission [{$permission}].",
                403
            );
        }

        return $next($request);
    }
}
