<?php

namespace App\Http\Controllers\Api\V1\SuperAdmin;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\SuperAdmin;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    public function __construct(
        private readonly AuditLogger $auditLogger
    ) {}

    public function login(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'string', 'email'],
            'password' => ['required', 'string'],
            'device_name' => ['nullable', 'string', 'max:120'],
        ]);

        /** @var SuperAdmin|null $admin */
        $admin = SuperAdmin::query()
            ->where('email', strtolower(trim($validated['email'])))
            ->first();

        if ($admin === null || ! Hash::check($validated['password'], $admin->password)) {
            return ApiResponse::error('Invalid credentials.', 401);
        }

        if (! $admin->is_active) {
            return ApiResponse::error('Super admin account is inactive.', 403);
        }

        $admin->forceFill(['last_login_at' => now()])->save();

        $tokenName = $validated['device_name'] ?? 'super-admin-api';
        $plainTextToken = $admin->createToken($tokenName, ['guard:super_admin'])->plainTextToken;

        $this->auditLogger->record(
            event: 'super_admin.auth.login',
            actor: $admin,
            auditable: $admin,
            request: $request,
            tenantId: null,
        );

        return ApiResponse::success([
            'token_type' => 'Bearer',
            'token' => $plainTextToken,
            'super_admin' => [
                'id' => $admin->id,
                'name' => $admin->name,
                'email' => $admin->email,
                'is_active' => $admin->is_active,
                'last_login_at' => $admin->last_login_at?->toIso8601String(),
            ],
        ], 'Authenticated successfully.');
    }

    public function me(Request $request): JsonResponse
    {
        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        return ApiResponse::success([
            'super_admin' => [
                'id' => $admin->id,
                'name' => $admin->name,
                'email' => $admin->email,
                'is_active' => $admin->is_active,
                'last_login_at' => $admin->last_login_at?->toIso8601String(),
            ],
        ], 'Super admin profile fetched.');
    }

    public function logout(Request $request): JsonResponse
    {
        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $currentToken = $admin->currentAccessToken();
        if ($currentToken !== null && method_exists($currentToken, 'delete')) {
            $currentToken->delete();
        }

        $this->auditLogger->record(
            event: 'super_admin.auth.logout',
            actor: $admin,
            auditable: $admin,
            request: $request,
            tenantId: null,
        );

        return ApiResponse::success(null, 'Logged out successfully.');
    }
}
