<?php

namespace App\Core\Tenancy\Middleware;

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\Rules\ValidTenantSlug;
use App\Core\Tenancy\TenantCacheService;
use App\Core\Tenancy\TenantContext;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Auth\UnifiedTenantAuthService;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

class ResolveTenantMiddleware
{
    private const READ_ONLY_SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly TenantCacheService $cacheService
    ) {}

    public function handle(Request $request, Closure $next): Response
    {
        $host = strtolower($request->getHost());
        $baseDomain = strtolower((string) config('tenancy.base_domain', 'localhost'));
        $centralDomains = (array) config('tenancy.central_domains', []);
        $headerName = (string) config('tenancy.tenant_header', 'X-Tenant-Slug');
        $headerSlug = $request->headers->get($headerName);
        $headerSlug = is_string($headerSlug) && trim($headerSlug) !== ''
            ? strtolower(trim($headerSlug))
            : null;

        $subdomainSlug = null;
        $customDomain = null;

        if (! in_array($host, $centralDomains, true)) {
            $suffix = '.'.$baseDomain;

            if (str_ends_with($host, $suffix)) {
                $candidate = substr($host, 0, -strlen($suffix));

                if ($candidate === '' || str_contains($candidate, '.')) {
                    return ApiResponse::error('Invalid tenant subdomain.', 404);
                }

                if (ValidTenantSlug::isReserved($candidate)) {
                    return ApiResponse::error('Reserved subdomain cannot be used as a tenant.', 403);
                }

                $subdomainSlug = $candidate;
            } else {
                $customDomain = $host;
            }
        }

        if ($subdomainSlug !== null && $headerSlug !== null && $subdomainSlug !== $headerSlug) {
            return ApiResponse::error('Conflicting tenant identifiers in host and header.', 403);
        }

        $resolvedSlug = $subdomainSlug ?? $headerSlug;

        if ($resolvedSlug !== null) {
            if (ValidTenantSlug::isReserved($resolvedSlug)) {
                return ApiResponse::error('Reserved subdomain cannot be used as a tenant.', 403);
            }

            if (! ValidTenantSlug::isValidFormat($resolvedSlug)) {
                return ApiResponse::error('Invalid tenant slug format.', 404);
            }

            $originError = $this->validateOriginConsistency($request, $resolvedSlug, $baseDomain, $centralDomains);
            if ($originError !== null) {
                return $originError;
            }

            $tenant = $this->cacheService->findBySlug($resolvedSlug);
        } elseif ($customDomain !== null) {
            $tenant = $this->cacheService->findByCustomDomain($customDomain);
        } else {
            return ApiResponse::error('Tenant identifier is required.', 404);
        }

        if (! $tenant instanceof Tenant) {
            return ApiResponse::error('Tenant not found.', 404);
        }

        $isSuspendedAllowed = $this->isSuspendedAllowedRequest($request);
        $isReadonlyAllowed = $this->isReadonlyAllowedRequest($request);

        if ($tenant->isSuspended() && ! $isSuspendedAllowed) {
            return ApiResponse::error(
                'حساب المنشأة معلّق مؤقتاً لحين سداد الفاتورة المستحقة | Tenant account is suspended pending billing recovery.',
                403,
                ['code' => ['TENANT_SUSPENDED_BILLING_ONLY']],
                ['error_code' => 'TENANT_SUSPENDED_BILLING_ONLY', 'billing_only' => true]
            );
        }

        if ($tenant->isReadOnly() && ! $isReadonlyAllowed) {
            return ApiResponse::error('Tenant account is in read-only mode.', 403);
        }

        $this->tenantContext->setTenant($tenant);
        $request->attributes->set('tenant', $tenant);

        $crossTenantError = $this->rejectCrossTenantActor($request, $tenant, $isSuspendedAllowed);
        if ($crossTenantError !== null) {
            $this->tenantContext->clear();

            return $crossTenantError;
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

    /**
     * Prevent browser requests originating from Tenant A's subdomain from targeting Tenant B via header.
     *
     * @param  list<string>  $centralDomains
     */
    private function validateOriginConsistency(
        Request $request,
        string $resolvedSlug,
        string $baseDomain,
        array $centralDomains
    ): ?Response {
        $origin = $request->headers->get('Origin');

        if (! is_string($origin) || trim($origin) === '') {
            return null;
        }

        $originHost = parse_url($origin, PHP_URL_HOST);

        if (! is_string($originHost) || $originHost === '') {
            return null;
        }

        $originHost = strtolower($originHost);

        if (in_array($originHost, $centralDomains, true)) {
            return null;
        }

        $suffix = '.'.$baseDomain;
        if (str_ends_with($originHost, $suffix)) {
            $originSlug = substr($originHost, 0, -strlen($suffix));
            if ($originSlug !== '' && ! str_contains($originSlug, '.') && $originSlug !== $resolvedSlug) {
                return ApiResponse::error('Origin tenant subdomain does not match target tenant.', 403);
            }
        }

        return null;
    }

    private function isSuspendedAllowedRequest(Request $request): bool
    {
        $method = strtoupper($request->method());

        if ($method === 'POST' && ($request->is('api/v1/tenant/auth/login') || $request->is('api/v1/tenant/auth/logout'))) {
            return true;
        }

        if ($method === 'GET' && ($request->is('api/v1/tenant/auth/me') || $request->is('api/v1/tenant/bootstrap'))) {
            return true;
        }

        if (in_array($method, ['GET', 'POST'], true) && ($request->is('api/v1/tenant/billing') || $request->is('api/v1/tenant/billing/*'))) {
            return true;
        }

        return false;
    }

    private function isReadonlyAllowedRequest(Request $request): bool
    {
        $method = strtoupper($request->method());

        if (in_array($method, self::READ_ONLY_SAFE_METHODS, true)) {
            return true;
        }

        if ($method === 'POST') {
            if (
                $request->is('api/v1/tenant/auth/login')
                || $request->is('api/v1/tenant/auth/logout')
                || $request->is('api/v1/tenant/auth/forgot-password')
                || $request->is('api/v1/tenant/auth/reset-password')
                || $request->is('api/v1/tenant/billing')
                || $request->is('api/v1/tenant/billing/*')
            ) {
                return true;
            }
        }

        return false;
    }

    private function rejectCrossTenantActor(Request $request, Tenant $tenant, bool $isSuspendedAllowed): ?Response
    {
        $bearerToken = $request->bearerToken();

        if (is_string($bearerToken) && $bearerToken !== '') {
            Auth::guard('tenant')->forgetUser();

            $accessToken = PersonalAccessToken::findToken($bearerToken);

            if ($accessToken !== null) {
                if ($accessToken->tokenable_type !== User::class) {
                    return ApiResponse::error('This token is not authorized for tenant endpoints.', 403);
                }

                $expectedAbility = 'tenant:'.$tenant->id;
                $abilities = is_array($accessToken->abilities) ? $accessToken->abilities : [];

                if (! in_array($expectedAbility, $abilities, true)) {
                    return ApiResponse::error('Cross-tenant access is forbidden.', 403);
                }

                $isRecoveryOnlyToken = in_array(UnifiedTenantAuthService::ABILITY_BILLING_RECOVERY, $abilities, true)
                    && ! in_array('*', $abilities, true);

                if ($isRecoveryOnlyToken && ! $isSuspendedAllowed) {
                    return ApiResponse::error(
                        'جلسة استرداد السداد مقيّدة بصفحة الفواتير فقط لحين تفعيل الاشتراك | Billing recovery token is restricted to billing endpoints.',
                        403,
                        ['code' => ['TENANT_SUSPENDED_BILLING_ONLY']],
                        ['error_code' => 'TENANT_SUSPENDED_BILLING_ONLY', 'billing_only' => true]
                    );
                }
            }

            return null;
        }

        if (Auth::guard('tenant')->hasUser()) {
            $authenticated = Auth::guard('tenant')->user();

            if (! ($authenticated instanceof User) || $authenticated->tenant_id !== $tenant->id) {
                return ApiResponse::error('Cross-tenant access is forbidden.', 403);
            }
        }

        return null;
    }
}
