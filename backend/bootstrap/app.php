<?php

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\Exceptions\InvalidTenantSlugException;
use App\Core\Tenancy\Middleware\ClearTenantContextMiddleware;
use App\Core\Tenancy\Middleware\EnsureSuperAdminGuardMiddleware;
use App\Core\Tenancy\Middleware\EnsureTenantFeatureMiddleware;
use App\Core\Tenancy\Middleware\EnsureTenantGuardMiddleware;
use App\Core\Tenancy\Middleware\EnsureTenantPermissionMiddleware;
use App\Core\Tenancy\Middleware\ResolveTenantMiddleware;
use App\Http\Middleware\SecurityHeadersMiddleware;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Illuminate\Routing\Exceptions\InvalidSignatureException;
use Illuminate\Routing\Middleware\SubstituteBindings;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        channels: __DIR__.'/../routes/channels.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Trust reverse proxy headers (X-Forwarded-Proto, X-Forwarded-For, X-Forwarded-Host)
        // behind Caddy -> Nginx -> PHP-FPM; exact CIDR list is applied from config('app.trusted_proxies') in AppServiceProvider::boot().
        $middleware->trustProxies(at: '*');

        $middleware->alias([
            'tenant.resolve' => ResolveTenantMiddleware::class,
            'tenant.guard' => EnsureTenantGuardMiddleware::class,
            'tenant.feature' => EnsureTenantFeatureMiddleware::class,
            'tenant.permission' => EnsureTenantPermissionMiddleware::class,
            'super_admin.guard' => EnsureSuperAdminGuardMiddleware::class,
            'tenant.clear' => ClearTenantContextMiddleware::class,
        ]);

        $middleware->appendToGroup('api', [
            SecurityHeadersMiddleware::class,
            ClearTenantContextMiddleware::class,
        ]);

        // Ensure RLS context & isolated auth guards execute BEFORE ThrottleRequests (so per-user rate limiters
        // resolve the real authenticated user under RLS instead of falling back to 'guest'), and ensure feature &
        // permission checks ALWAYS execute BEFORE Route Model Binding (`SubstituteBindings`):
        // ClearTenantContext -> ResolveTenant -> EnsureTenantGuard / EnsureSuperAdminGuard -> ThrottleRequests -> EnsureTenantFeature -> EnsureTenantPermission -> SubstituteBindings.
        $middleware->prependToPriorityList(ThrottleRequests::class, ClearTenantContextMiddleware::class);
        $middleware->prependToPriorityList(ThrottleRequests::class, ResolveTenantMiddleware::class);
        $middleware->prependToPriorityList(ThrottleRequests::class, EnsureTenantGuardMiddleware::class);
        $middleware->prependToPriorityList(ThrottleRequests::class, EnsureSuperAdminGuardMiddleware::class);
        $middleware->prependToPriorityList(SubstituteBindings::class, EnsureTenantFeatureMiddleware::class);
        $middleware->prependToPriorityList(SubstituteBindings::class, EnsureTenantPermissionMiddleware::class);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $shouldRenderJson = static fn (Request $request): bool => $request->is('api/*') || $request->expectsJson();

        $exceptions->render(function (ValidationException $e, Request $request) use ($shouldRenderJson) {
            if (! $shouldRenderJson($request)) {
                return null;
            }

            return ApiResponse::error(
                message: $e->getMessage() ?: 'Validation failed.',
                status: $e->status,
                errors: $e->errors(),
            );
        });

        $exceptions->render(function (InvalidTenantSlugException $e, Request $request) use ($shouldRenderJson) {
            if (! $shouldRenderJson($request)) {
                return null;
            }

            return ApiResponse::error(
                message: $e->getMessage(),
                status: 422,
                errors: ['slug' => [$e->getMessage()]],
            );
        });

        $exceptions->render(function (AuthenticationException $e, Request $request) use ($shouldRenderJson) {
            if (! $shouldRenderJson($request)) {
                return null;
            }

            return ApiResponse::error('Unauthenticated.', 401);
        });

        $exceptions->render(function (AuthorizationException $e, Request $request) use ($shouldRenderJson) {
            if (! $shouldRenderJson($request)) {
                return null;
            }

            return ApiResponse::error($e->getMessage() ?: 'Forbidden.', 403);
        });

        $exceptions->render(function (InvalidSignatureException $e, Request $request) use ($shouldRenderJson) {
            if (! $shouldRenderJson($request)) {
                return null;
            }

            return ApiResponse::error('Invalid or expired signed URL.', 403);
        });

        $exceptions->render(function (ThrottleRequestsException $e, Request $request) use ($shouldRenderJson) {
            if (! $shouldRenderJson($request)) {
                return null;
            }

            return ApiResponse::error('Too many requests. Please slow down.', 429);
        });

        $exceptions->render(function (ModelNotFoundException|NotFoundHttpException $e, Request $request) use ($shouldRenderJson) {
            if (! $shouldRenderJson($request)) {
                return null;
            }

            return ApiResponse::error('Resource not found.', 404);
        });

        $exceptions->render(function (HttpExceptionInterface $e, Request $request) use ($shouldRenderJson) {
            if (! $shouldRenderJson($request)) {
                return null;
            }

            return ApiResponse::error(
                message: $e->getMessage() ?: 'HTTP error.',
                status: $e->getStatusCode(),
            );
        });
    })->create();
