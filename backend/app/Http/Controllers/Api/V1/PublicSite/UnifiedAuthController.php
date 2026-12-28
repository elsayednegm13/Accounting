<?php

namespace App\Http\Controllers\Api\V1\PublicSite;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Services\Auth\UnifiedTenantAuthService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class UnifiedAuthController extends Controller
{
    public function __construct(
        private readonly UnifiedTenantAuthService $authService,
    ) {}

    public function login(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'string', 'email', 'max:255'],
            'password' => ['required', 'string', 'max:255'],
            'portal' => ['nullable', 'string', Rule::in(['tenant', 'pos'])],
            'tenant_slug' => ['nullable', 'string', 'max:64'],
            'device_name' => ['nullable', 'string', 'max:120'],
        ]);

        $result = $this->authService->attemptUnifiedLogin(
            email: $validated['email'],
            password: $validated['password'],
            portal: (string) ($validated['portal'] ?? 'tenant'),
            tenantSlug: $validated['tenant_slug'] ?? null,
            deviceName: $validated['device_name'] ?? null,
            request: $request,
        );

        $message = ($result['mode'] ?? '') === 'select_workspace'
            ? 'Workspace selection required.'
            : 'Authenticated successfully.';

        return ApiResponse::success($result, $message);
    }

    public function selectWorkspace(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'selection_token' => ['required', 'string', 'min:32', 'max:200'],
            'tenant_slug' => ['required', 'string', 'max:64'],
            'device_name' => ['nullable', 'string', 'max:120'],
        ]);

        $result = $this->authService->selectWorkspace(
            selectionToken: $validated['selection_token'],
            tenantSlug: $validated['tenant_slug'],
            deviceName: $validated['device_name'] ?? null,
            request: $request,
        );

        return ApiResponse::success($result, 'Authenticated successfully.');
    }
}
