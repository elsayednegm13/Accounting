<?php

namespace App\Core\Tenancy\Middleware;

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

class EnsureTenantGuardMiddleware
{
    public function __construct(
        private readonly TenantContext $tenantContext
    ) {}

    public function handle(Request $request, Closure $next): Response
    {
        $tenant = $this->tenantContext->tenant();

        if ($tenant === null) {
            return ApiResponse::error('Tenant context is not initialized.', 404);
        }

        $bearerToken = $request->bearerToken();
        if (is_string($bearerToken) && $bearerToken !== '') {
            Auth::guard('tenant')->forgetUser();

            $accessToken = PersonalAccessToken::findToken($bearerToken);

            if ($accessToken !== null) {
                if ($accessToken->tokenable_type !== User::class) {
                    return ApiResponse::error('This token is not authorized for tenant endpoints.', 403);
                }

                $abilities = is_array($accessToken->abilities) ? $accessToken->abilities : [];
                if (! in_array('tenant:'.$tenant->id, $abilities, true)) {
                    return ApiResponse::error('Cross-tenant access is forbidden.', 403);
                }
            }
        }

        $user = Auth::guard('tenant')->user();

        if ($user === null) {
            if (Auth::guard('super_admin')->hasUser()) {
                return ApiResponse::error('Super admin credentials cannot access tenant endpoints.', 403);
            }

            return ApiResponse::error('Unauthenticated.', 401);
        }

        if (! ($user instanceof User)) {
            return ApiResponse::error('Invalid tenant principal.', 403);
        }

        if ($user->tenant_id !== $tenant->id) {
            return ApiResponse::error('Cross-tenant access is forbidden.', 403);
        }

        if (! $user->is_active) {
            return ApiResponse::error('User account is inactive.', 403);
        }

        Auth::shouldUse('tenant');
        $request->setUserResolver(static fn () => $user);

        return $next($request);
    }
}
