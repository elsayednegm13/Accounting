<?php

namespace App\Core\Tenancy\Middleware;

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Models\SuperAdmin;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

class EnsureSuperAdminGuardMiddleware
{
    public function __construct(
        private readonly TenantContext $tenantContext
    ) {}

    public function handle(Request $request, Closure $next): Response
    {
        $bearerToken = $request->bearerToken();

        if (is_string($bearerToken) && $bearerToken !== '') {
            Auth::guard('super_admin')->forgetUser();

            $accessToken = PersonalAccessToken::findToken($bearerToken);

            if ($accessToken !== null && $accessToken->tokenable_type !== SuperAdmin::class) {
                return ApiResponse::error('Tenant tokens are not authorized for super admin endpoints.', 403);
            }
        }

        $admin = Auth::guard('super_admin')->user();

        if ($admin === null) {
            if (Auth::guard('tenant')->hasUser()) {
                return ApiResponse::error('Tenant credentials cannot access super admin endpoints.', 403);
            }

            return ApiResponse::error('Unauthenticated.', 401);
        }

        if (! ($admin instanceof SuperAdmin)) {
            return ApiResponse::error('Invalid super admin principal.', 403);
        }

        if (! $admin->is_active) {
            return ApiResponse::error('Super admin account is inactive.', 403);
        }

        Auth::shouldUse('super_admin');
        $request->setUserResolver(static fn () => $admin);
        $this->tenantContext->setSuperAdminScope();

        return $next($request);
    }
}
