<?php

namespace App\Http\Controllers\Api\V1\Tenant;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Mail\TenantUserInvitedMail;
use App\Models\Branch;
use App\Models\Tenant;
use App\Models\TenantNotification;
use App\Models\TenantRole;
use App\Models\User;
use App\Services\TenantHub\TenantQuotaService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class UserController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly TenantQuotaService $quotaService,
        private readonly TenantRbacService $rbacService,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function index(): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $users = User::query()
            ->with(['roles:id,code,name_ar,name_en', 'defaultBranch:id,code,name_ar,name_en'])
            ->latest('created_at')
            ->get();

        return ApiResponse::success([
            'users' => $users,
            'quotas' => $this->quotaService->summary($tenant),
        ], 'Tenant users fetched.');
    }

    public function store(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $this->quotaService->assertCanCreateUser($tenant);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'email' => [
                'required',
                'string',
                'email',
                'max:190',
                Rule::unique('users', 'email')->where('tenant_id', $tenant->id),
            ],
            'password' => ['required', 'string', Password::min(8)],
            'phone' => ['nullable', 'string', 'max:40'],
            'job_title' => ['nullable', 'string', 'max:120'],
            'locale' => ['nullable', 'string', Rule::in(['ar', 'en'])],
            'default_branch_id' => ['nullable', 'uuid'],
            'role_ids' => ['required', 'array', 'min:1'],
            'role_ids.*' => ['uuid'],
        ]);

        if (! empty($validated['default_branch_id']) && ! Branch::query()->whereKey($validated['default_branch_id'])->exists()) {
            return ApiResponse::error('Selected branch not found in this company.', 422);
        }

        $validRoleIds = TenantRole::query()
            ->whereIn('id', $validated['role_ids'])
            ->pluck('id')
            ->all();

        if (count($validRoleIds) !== count(array_unique($validated['role_ids']))) {
            return ApiResponse::error('One or more selected roles do not belong to this company.', 422);
        }

        /** @var User $created */
        $created = User::query()->create([
            'name' => trim($validated['name']),
            'email' => strtolower(trim($validated['email'])),
            'password' => $validated['password'],
            'phone' => $validated['phone'] ?? null,
            'job_title' => $validated['job_title'] ?? null,
            'locale' => $validated['locale'] ?? $tenant->locale ?? 'ar',
            'default_branch_id' => $validated['default_branch_id'] ?? null,
            'is_active' => true,
        ]);

        $this->rbacService->syncUserRoles($tenant, $created, $validRoleIds);

        TenantNotification::query()->create([
            'user_id' => $created->id,
            'type' => 'user_invited',
            'title_ar' => "مرحباً بك في {$tenant->name}",
            'title_en' => "Welcome to {$tenant->name}",
            'body_ar' => "تمت إضافتك إلى فريق العمل بواسطة {$actor->name}.",
            'body_en' => "You were added to the workspace by {$actor->name}.",
            'action_url' => '/',
        ]);

        $baseDomain = (string) config('tenancy.base_domain', 'localhost');
        $scheme = app()->environment('production') ? 'https' : 'http';
        $portalUrl = sprintf('%s://%s.%s/login', $scheme, $tenant->slug, $baseDomain);

        Mail::to($created->email)->queue(new TenantUserInvitedMail(
            tenantName: $tenant->name,
            tenantSlug: $tenant->slug,
            userName: $created->name,
            userEmail: $created->email,
            invitedByName: $actor->name,
            portalUrl: $portalUrl,
        ));

        $this->auditLogger->record(
            event: 'tenant.user.created',
            actor: $actor,
            auditable: $created,
            newValues: ['email' => $created->email, 'role_ids' => $validRoleIds],
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(
            ['user' => $created->load(['roles:id,code,name_ar,name_en', 'defaultBranch:id,code,name_ar,name_en'])],
            'Team member created and invitation queued.',
            201
        );
    }

    public function update(Request $request, User $user): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:150'],
            'phone' => ['nullable', 'string', 'max:40'],
            'job_title' => ['nullable', 'string', 'max:120'],
            'locale' => ['sometimes', 'string', Rule::in(['ar', 'en'])],
            'is_active' => ['sometimes', 'boolean'],
            'default_branch_id' => ['nullable', 'uuid'],
            'role_ids' => ['sometimes', 'array', 'min:1'],
            'role_ids.*' => ['uuid'],
        ]);

        if ($user->id === $actor->id && array_key_exists('is_active', $validated) && ! $validated['is_active']) {
            return ApiResponse::error('You cannot deactivate your own account.', 422);
        }

        if (! empty($validated['default_branch_id']) && ! Branch::query()->whereKey($validated['default_branch_id'])->exists()) {
            return ApiResponse::error('Selected branch not found in this company.', 422);
        }

        $oldValues = $user->only(['name', 'phone', 'job_title', 'is_active', 'default_branch_id']);

        $roleIds = $validated['role_ids'] ?? null;
        unset($validated['role_ids']);

        if ($roleIds !== null) {
            $validRoleIds = TenantRole::query()->whereIn('id', $roleIds)->pluck('id')->all();
            if (count($validRoleIds) !== count(array_unique($roleIds))) {
                return ApiResponse::error('One or more selected roles do not belong to this company.', 422);
            }
            $this->rbacService->syncUserRoles($tenant, $user, $validRoleIds);
        }

        $user->update($validated);

        if (array_key_exists('is_active', $validated) && ! $validated['is_active']) {
            $user->tokens()->delete();
        }

        $this->auditLogger->record(
            event: 'tenant.user.updated',
            actor: $actor,
            auditable: $user,
            oldValues: $oldValues,
            newValues: $user->fresh()->only(['name', 'phone', 'job_title', 'is_active', 'default_branch_id']),
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(
            ['user' => $user->fresh()->load(['roles:id,code,name_ar,name_en', 'defaultBranch:id,code,name_ar,name_en'])],
            'Team member updated.'
        );
    }

    public function destroy(Request $request, User $user): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        if ($user->id === $actor->id) {
            return ApiResponse::error('You cannot delete your own account.', 422);
        }

        $user->tokens()->delete();
        $this->rbacService->forgetUserPermissions($tenant->id, $user->id);
        $user->delete();

        $this->auditLogger->record(
            event: 'tenant.user.deleted',
            actor: $actor,
            auditable: $user,
            oldValues: ['email' => $user->email],
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(null, 'Team member removed.');
    }
}
