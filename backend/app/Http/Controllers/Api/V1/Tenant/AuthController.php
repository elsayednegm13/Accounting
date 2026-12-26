<?php

namespace App\Http\Controllers\Api\V1\Tenant;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Mail\TenantEmailVerificationMail;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Platform\SelfServeCheckoutService;
use App\Services\Profile\SessionManagementService;
use App\Services\TenantPasswordResetService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\URL;
use Illuminate\Validation\Rules\Password;

class AuthController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly TenantPasswordResetService $passwordResetService,
        private readonly AuditLogger $auditLogger,
        private readonly SessionManagementService $sessionService,
    ) {}

    public function login(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'string', 'email'],
            'password' => ['required', 'string'],
            'device_name' => ['nullable', 'string', 'max:120'],
        ]);

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        /** @var User|null $user */
        $user = User::query()
            ->where('email', strtolower(trim($validated['email'])))
            ->first();

        if ($user === null || ! Hash::check($validated['password'], $user->password)) {
            return ApiResponse::error('Invalid credentials.', 401);
        }

        if (! $user->is_active) {
            return ApiResponse::error('User account is inactive.', 403);
        }

        $tokenName = $validated['device_name'] ?? 'tenant-api';
        $plainTextToken = $this->sessionService->issueToken(
            $user,
            $tokenName,
            ['guard:tenant', 'tenant:'.$tenant->id],
            $request
        )->plainTextToken;

        $this->auditLogger->record(
            event: 'tenant.auth.login',
            actor: $user,
            auditable: $user,
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success([
            'token_type' => 'Bearer',
            'token' => $plainTextToken,
            'tenant' => [
                'id' => $tenant->id,
                'name' => $tenant->name,
                'slug' => $tenant->slug,
                'status' => $tenant->status,
                'locale' => $tenant->locale,
                'currency' => $tenant->currency,
                'timezone' => $tenant->timezone,
            ],
            'user' => [
                'id' => $user->id,
                'tenant_id' => $user->tenant_id,
                'name' => $user->name,
                'email' => $user->email,
                'locale' => $user->locale,
                'is_active' => $user->is_active,
                'email_verified_at' => $user->email_verified_at?->toIso8601String(),
            ],
        ], 'Authenticated successfully.');
    }

    public function handoffExchange(Request $request, SelfServeCheckoutService $checkoutService): JsonResponse
    {
        $validated = $request->validate([
            'token' => ['required', 'string', 'max:200'],
        ]);

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $result = $checkoutService->exchangeHandoffToken($validated['token'], $tenant, $request);

        return ApiResponse::success($result, 'Instant login completed successfully.');
    }

    public function me(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        /** @var User $user */
        $user = $request->user('tenant');

        return ApiResponse::success([
            'tenant' => [
                'id' => $tenant->id,
                'name' => $tenant->name,
                'slug' => $tenant->slug,
                'status' => $tenant->status,
                'locale' => $tenant->locale,
                'currency' => $tenant->currency,
                'timezone' => $tenant->timezone,
            ],
            'user' => [
                'id' => $user->id,
                'tenant_id' => $user->tenant_id,
                'name' => $user->name,
                'email' => $user->email,
                'locale' => $user->locale,
                'is_active' => $user->is_active,
                'email_verified_at' => $user->email_verified_at?->toIso8601String(),
            ],
        ], 'Tenant user profile fetched.');
    }

    public function logout(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        /** @var User $user */
        $user = $request->user('tenant');

        $currentToken = $user->currentAccessToken();
        if ($currentToken !== null && method_exists($currentToken, 'delete')) {
            $currentToken->delete();
        }

        $this->auditLogger->record(
            event: 'tenant.auth.logout',
            actor: $user,
            auditable: $user,
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(null, 'Logged out successfully.');
    }

    public function forgotPassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'string', 'email'],
        ]);

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $this->passwordResetService->sendResetLink($tenant, $validated['email'], $request);

        return ApiResponse::success(
            null,
            'If an account exists for that email, a password reset link has been queued.'
        );
    }

    public function resetPassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'token' => ['required', 'string'],
            'email' => ['required', 'string', 'email'],
            'password' => ['required', 'string', 'confirmed', Password::min(8)],
        ]);

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $wasReset = $this->passwordResetService->resetPassword(
            tenant: $tenant,
            email: $validated['email'],
            token: $validated['token'],
            newPassword: $validated['password'],
            request: $request,
        );

        if (! $wasReset) {
            return ApiResponse::error('Invalid or expired password reset token.', 422);
        }

        return ApiResponse::success(null, 'Password has been reset successfully.');
    }

    public function sendVerificationNotification(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        /** @var User $user */
        $user = $request->user('tenant');

        if ($user->hasVerifiedEmail()) {
            return ApiResponse::success(null, 'Email address is already verified.');
        }

        $expiresMinutes = 60;
        $verificationUrl = URL::temporarySignedRoute(
            'tenant.auth.verification.verify',
            now()->addMinutes($expiresMinutes),
            [
                'id' => $user->id,
                'hash' => sha1($user->getEmailForVerification()),
            ]
        );

        Mail::to($user->email)->queue(new TenantEmailVerificationMail(
            tenantName: $tenant->name,
            tenantSlug: $tenant->slug,
            userName: $user->name,
            verificationUrl: $verificationUrl,
            expiresInMinutes: $expiresMinutes,
        ));

        $this->auditLogger->record(
            event: 'tenant.auth.verification_email_queued',
            actor: $user,
            auditable: $user,
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(null, 'Verification email has been queued.', 202);
    }

    public function verifyEmail(Request $request, string $id, string $hash): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        /** @var User|null $user */
        $user = User::query()->find($id);

        if ($user === null) {
            return ApiResponse::error('User not found in this tenant.', 404);
        }

        if (! hash_equals(sha1($user->getEmailForVerification()), $hash)) {
            return ApiResponse::error('Invalid email verification hash.', 403);
        }

        if ($user->hasVerifiedEmail()) {
            return ApiResponse::success([
                'email_verified_at' => $user->email_verified_at?->toIso8601String(),
            ], 'Email address is already verified.');
        }

        $user->markEmailAsVerified();

        $this->auditLogger->record(
            event: 'tenant.auth.email_verified',
            actor: $user,
            auditable: $user,
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success([
            'email_verified_at' => $user->fresh()->email_verified_at?->toIso8601String(),
        ], 'Email address verified successfully.');
    }
}
