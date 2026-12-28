<?php

namespace App\Http\Controllers\Api\V1\Tenant;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Rbac\TenantPermissions;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Models\TenantRole;
use App\Models\User;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class RoleController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly TenantRbacService $rbacService,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function permissions(): JsonResponse
    {
        return ApiResponse::success([
            'groups' => TenantPermissions::registry(),
            'codes' => TenantPermissions::allCodes(),
        ], 'Permissions registry fetched.');
    }

    public function index(): JsonResponse
    {
        $roles = TenantRole::query()
            ->withCount('users')
            ->orderByDesc('is_system')
            ->orderBy('code')
            ->get();

        return ApiResponse::success(['roles' => $roles], 'Roles fetched.');
    }

    public function store(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');

        $validated = $request->validate([
            'code' => [
                'required',
                'string',
                'max:64',
                'regex:/^[a-z0-9][a-z0-9_-]*$/',
                Rule::unique('tenant_roles', 'code')->where('tenant_id', $tenant->id),
            ],
            'name_ar' => ['required', 'string', 'max:150'],
            'name_en' => ['required', 'string', 'max:150'],
            'permissions' => ['required', 'array'],
            'permissions.*' => ['string', Rule::in(TenantPermissions::allCodes())],
        ]);

        $requestedPermissions = array_values(array_unique($validated['permissions']));
        if ($denied = $this->assertNoPrivilegeEscalation($tenant, $user, $requestedPermissions)) {
            return $denied;
        }

        $role = TenantRole::query()->create([
            'code' => strtolower(trim($validated['code'])),
            'name_ar' => trim($validated['name_ar']),
            'name_en' => trim($validated['name_en']),
            'permissions' => $requestedPermissions,
            'is_system' => false,
        ]);

        $this->auditLogger->record(
            event: 'tenant.role.created',
            actor: $user,
            auditable: $role,
            newValues: $role->toArray(),
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(['role' => $role], 'Role created successfully.', 201);
    }

    public function update(Request $request, TenantRole $role): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');

        if ($role->code === 'owner') {
            if (! $user->roles()->where('code', 'owner')->exists()) {
                return ApiResponse::error('Only a company owner may modify the owner role.', 403);
            }
            if ($request->has('code') && $request->input('code') !== 'owner') {
                return ApiResponse::error('Cannot modify the owner role code.', 422);
            }
        }

        $validated = $request->validate([
            'code' => [
                'sometimes',
                'string',
                'max:64',
                'regex:/^[a-z0-9][a-z0-9_-]*$/',
                Rule::unique('tenant_roles', 'code')->where('tenant_id', $tenant->id)->ignore($role->id),
            ],
            'name_ar' => ['sometimes', 'string', 'max:150'],
            'name_en' => ['sometimes', 'string', 'max:150'],
            'permissions' => ['sometimes', 'array'],
            'permissions.*' => ['string', Rule::in(TenantPermissions::allCodes())],
        ]);

        if ($role->is_system) {
            unset($validated['code']);
        }

        if ($role->code === 'owner') {
            $validated['permissions'] = TenantPermissions::allCodes();
        } elseif (isset($validated['permissions'])) {
            $validated['permissions'] = array_values(array_unique($validated['permissions']));
            if ($denied = $this->assertNoPrivilegeEscalation($tenant, $user, $validated['permissions'])) {
                return $denied;
            }
        }

        $oldValues = $role->toArray();
        $role->update($validated);

        // Immediately invalidate Redis permission cache for every user holding this role
        $this->rbacService->forgetRoleMembersPermissions($role);

        $this->auditLogger->record(
            event: 'tenant.role.updated',
            actor: $user,
            auditable: $role,
            oldValues: $oldValues,
            newValues: $role->fresh()->toArray(),
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(['role' => $role->fresh()], 'Role updated and permission cache invalidated.');
    }

    public function destroy(Request $request, TenantRole $role): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');

        if ($role->code === 'owner' || $role->is_system) {
            return ApiResponse::error('System roles cannot be deleted.', 422);
        }

        $this->rbacService->forgetRoleMembersPermissions($role);
        $oldValues = $role->toArray();
        $role->delete();

        $this->auditLogger->record(
            event: 'tenant.role.deleted',
            actor: $user,
            auditable: $role,
            oldValues: $oldValues,
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(null, 'Role deleted successfully.');
    }

    /**
     * Prevent privilege escalation: non-owner managers may only grant permissions they themselves hold.
     *
     * @param  list<string>  $requestedPermissions
     */
    private function assertNoPrivilegeEscalation(Tenant $tenant, User $actor, array $requestedPermissions): ?JsonResponse
    {
        if ($actor->roles()->where('code', 'owner')->exists()) {
            return null;
        }

        $actorPermissions = $this->rbacService->getUserPermissions($tenant, $actor);
        $excess = array_values(array_diff($requestedPermissions, $actorPermissions));
        if ($excess !== []) {
            return ApiResponse::error(
                'لا يمكنك منح صلاحيات لا تملكها فعلياً | You cannot grant permissions you do not hold.',
                403,
                ['permissions' => ['Privilege escalation is forbidden: '.implode(', ', $excess)]]
            );
        }

        return null;
    }
}
