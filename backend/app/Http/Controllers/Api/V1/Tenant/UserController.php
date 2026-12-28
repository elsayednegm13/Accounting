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
use App\Services\Tenancy\BranchScopeService;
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
        private readonly BranchScopeService $branchScope,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function index(): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $users = User::query()
            ->with([
                'roles:id,code,name_ar,name_en',
                'defaultBranch:id,code,name_ar,name_en',
                'assignedBranches:id,code,name_ar,name_en,is_main',
            ])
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
            'branch_access_mode' => ['nullable', 'string', Rule::in(User::VALID_BRANCH_ACCESS_MODES)],
            'assigned_branch_ids' => ['nullable', 'array'],
            'assigned_branch_ids.*' => ['uuid'],
            'role_ids' => ['required', 'array', 'min:1'],
            'role_ids.*' => ['uuid'],
        ]);

        if (! empty($validated['default_branch_id']) && ! Branch::query()->whereKey($validated['default_branch_id'])->exists()) {
            return ApiResponse::error('Selected branch not found in this company.', 422);
        }

        $branchAccessMode = (string) ($validated['branch_access_mode'] ?? User::BRANCH_ACCESS_ALL);
        $assignedBranchIds = array_values(array_unique(array_filter(
            is_array($validated['assigned_branch_ids'] ?? null) ? $validated['assigned_branch_ids'] : []
        )));

        if ($branchAccessMode === User::BRANCH_ACCESS_ASSIGNED) {
            if ($assignedBranchIds === [] && ! empty($validated['default_branch_id'])) {
                $assignedBranchIds = [(string) $validated['default_branch_id']];
            }
            if ($assignedBranchIds === []) {
                return ApiResponse::error(
                    'يجب تعيين فرع واحد على الأقل للموظف المقيد بفروع محددة | At least one branch must be assigned for assigned branch access mode.',
                    422,
                    ['assigned_branch_ids' => ['At least one branch is required.']]
                );
            }
            $validBranchIds = Branch::query()->whereIn('id', $assignedBranchIds)->pluck('id')->all();
            if (count($validBranchIds) !== count($assignedBranchIds)) {
                return ApiResponse::error('One or more selected branches do not belong to this company.', 422);
            }
            $assignedBranchIds = $validBranchIds;

            if (empty($validated['default_branch_id']) || ! in_array($validated['default_branch_id'], $assignedBranchIds, true)) {
                $validated['default_branch_id'] = $assignedBranchIds[0];
            }
        }

        $validRoles = TenantRole::query()
            ->whereIn('id', $validated['role_ids'])
            ->get(['id', 'code']);
        $validRoleIds = $validRoles->pluck('id')->all();

        if (count($validRoleIds) !== count(array_unique($validated['role_ids']))) {
            return ApiResponse::error('One or more selected roles do not belong to this company.', 422);
        }

        $actorIsOwner = $actor->roles()->where('code', 'owner')->exists();
        $actorIsRestricted = ! $this->branchScope->isUnrestricted($actor);
        $assigningOwner = $validRoles->contains('code', 'owner');

        if ($assigningOwner && (! $actorIsOwner || $actorIsRestricted)) {
            return ApiResponse::error(
                'لا يُسمح بتعيين دور مالك الشركة إلا بواسطة مالك غير مقيد بفروع | Only an unrestricted company owner can assign the owner role.',
                403
            );
        }

        if ($actorIsRestricted) {
            if ($branchAccessMode !== User::BRANCH_ACCESS_ASSIGNED) {
                return ApiResponse::error(
                    'الموظف المقيّد بفروع لا يمكنه منح صلاحية الوصول لكل الفروع | Branch-restricted managers cannot grant all-branch access.',
                    403
                );
            }
            foreach ($assignedBranchIds as $bid) {
                $this->branchScope->assertBranchAccess($actor, $bid);
            }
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
            'branch_access_mode' => $branchAccessMode,
            'is_active' => true,
        ]);

        $this->rbacService->syncUserRoles($tenant, $created, $validRoleIds);
        $this->branchScope->syncUserBranches($tenant, $created, $branchAccessMode, $assignedBranchIds);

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
            newValues: [
                'email' => $created->email,
                'role_ids' => $validRoleIds,
                'branch_access_mode' => $branchAccessMode,
                'assigned_branch_ids' => $assignedBranchIds,
            ],
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(
            ['user' => $created->load(['roles:id,code,name_ar,name_en', 'defaultBranch:id,code,name_ar,name_en', 'assignedBranches:id,code,name_ar,name_en,is_main'])],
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
            'branch_access_mode' => ['sometimes', 'string', Rule::in(User::VALID_BRANCH_ACCESS_MODES)],
            'assigned_branch_ids' => ['sometimes', 'array'],
            'assigned_branch_ids.*' => ['uuid'],
            'role_ids' => ['sometimes', 'array', 'min:1'],
            'role_ids.*' => ['uuid'],
        ]);

        if ($user->id === $actor->id && array_key_exists('is_active', $validated) && ! $validated['is_active']) {
            return ApiResponse::error('You cannot deactivate your own account.', 422);
        }

        $actorIsOwner = $actor->roles()->where('code', 'owner')->exists();
        $actorIsRestricted = ! $this->branchScope->isUnrestricted($actor);
        $targetIsOwner = $user->roles()->where('code', 'owner')->exists();

        if ($targetIsOwner && (! $actorIsOwner || $actorIsRestricted) && $user->id !== $actor->id) {
            return ApiResponse::error(
                'لا يمكنك تعديل حساب مالك الشركة | Only an unrestricted company owner can modify an owner account.',
                403
            );
        }

        if ($targetIsOwner && array_key_exists('is_active', $validated) && ! $validated['is_active']) {
            $otherActiveOwners = User::query()
                ->whereKeyNot($user->id)
                ->where('is_active', true)
                ->whereHas('roles', static fn ($q) => $q->where('code', 'owner'))
                ->exists();
            if (! $otherActiveOwners) {
                return ApiResponse::error(
                    'لا يمكن تعطيل آخر مالك نشط في الشركة | Cannot deactivate the last active company owner.',
                    422
                );
            }
        }

        if (! empty($validated['default_branch_id']) && ! Branch::query()->whereKey($validated['default_branch_id'])->exists()) {
            return ApiResponse::error('Selected branch not found in this company.', 422);
        }

        $oldValues = $user->only(['name', 'phone', 'job_title', 'is_active', 'default_branch_id', 'branch_access_mode']);

        $shouldUpdateBranches = array_key_exists('branch_access_mode', $validated) || array_key_exists('assigned_branch_ids', $validated);
        $nextBranchMode = (string) ($validated['branch_access_mode'] ?? $user->branch_access_mode ?? User::BRANCH_ACCESS_ALL);
        $nextAssignedIds = array_key_exists('assigned_branch_ids', $validated)
            ? array_values(array_unique(array_filter($validated['assigned_branch_ids'])))
            : ($this->branchScope->allowedBranchIds($user) ?? []);

        if ($shouldUpdateBranches) {
            if ($nextBranchMode === User::BRANCH_ACCESS_ASSIGNED) {
                // Prevent removing unrestricted access from the last active company owner
                $isOwner = $user->roles()->where('code', 'owner')->exists();
                if ($isOwner && ($user->branch_access_mode ?: User::BRANCH_ACCESS_ALL) === User::BRANCH_ACCESS_ALL) {
                    $otherUnrestrictedOwners = User::query()
                        ->whereKeyNot($user->id)
                        ->where('is_active', true)
                        ->where('branch_access_mode', User::BRANCH_ACCESS_ALL)
                        ->whereHas('roles', static fn ($q) => $q->where('code', 'owner'))
                        ->exists();

                    if (! $otherUnrestrictedOwners) {
                        return ApiResponse::error(
                            'لا يمكن تقييد آخر مالك نشط بفروع محددة | Cannot restrict the last active company owner to specific branches.',
                            422,
                            ['branch_access_mode' => ['At least one active owner must retain access to all branches.']]
                        );
                    }
                }

                $effectiveDefaultForFallback = array_key_exists('default_branch_id', $validated)
                    ? $validated['default_branch_id']
                    : $user->default_branch_id;

                if (! array_key_exists('assigned_branch_ids', $validated) && $nextAssignedIds === [] && ! empty($effectiveDefaultForFallback)) {
                    $nextAssignedIds = [(string) $effectiveDefaultForFallback];
                }
                if ($nextAssignedIds === []) {
                    return ApiResponse::error(
                        'يجب تعيين فرع واحد على الأقل للموظف المقيد بفروع محددة | At least one branch must be assigned when branch access mode is assigned.',
                        422,
                        ['assigned_branch_ids' => ['At least one branch is required.']]
                    );
                }

                $validBranchIds = Branch::query()->whereIn('id', $nextAssignedIds)->pluck('id')->all();
                if (count($validBranchIds) !== count($nextAssignedIds)) {
                    return ApiResponse::error('One or more selected branches do not belong to this company.', 422);
                }
                $nextAssignedIds = $validBranchIds;

                $effectiveDefault = array_key_exists('default_branch_id', $validated)
                    ? $validated['default_branch_id']
                    : $user->default_branch_id;
                if (empty($effectiveDefault) || ! in_array($effectiveDefault, $nextAssignedIds, true)) {
                    $validated['default_branch_id'] = $nextAssignedIds[0];
                }
            }
        }

        $roleIds = $validated['role_ids'] ?? null;
        unset($validated['role_ids'], $validated['assigned_branch_ids'], $validated['branch_access_mode']);

        if ($roleIds !== null) {
            $validRoles = TenantRole::query()->whereIn('id', $roleIds)->get(['id', 'code']);
            $validRoleIds = $validRoles->pluck('id')->all();
            if (count($validRoleIds) !== count(array_unique($roleIds))) {
                return ApiResponse::error('One or more selected roles do not belong to this company.', 422);
            }
            $willBeOwner = $validRoles->contains('code', 'owner');
            if ($willBeOwner && (! $actorIsOwner || $actorIsRestricted) && ! $targetIsOwner) {
                return ApiResponse::error(
                    'لا يُسمح بتعيين دور مالك الشركة إلا بواسطة مالك غير مقيد بفروع | Only an unrestricted company owner can assign the owner role.',
                    403
                );
            }
            if ($targetIsOwner && ! $willBeOwner) {
                $otherActiveOwners = User::query()
                    ->whereKeyNot($user->id)
                    ->where('is_active', true)
                    ->whereHas('roles', static fn ($q) => $q->where('code', 'owner'))
                    ->exists();
                if (! $otherActiveOwners) {
                    return ApiResponse::error(
                        'لا يمكن سحب دور المالك من آخر مالك نشط في الشركة | Cannot remove owner role from the last active company owner.',
                        422
                    );
                }
            }
            $this->rbacService->syncUserRoles($tenant, $user, $validRoleIds);
        }

        if ($validated !== []) {
            $user->update($validated);
        }

        if ($shouldUpdateBranches) {
            $this->branchScope->syncUserBranches($tenant, $user, $nextBranchMode, $nextAssignedIds);
        }

        if (array_key_exists('is_active', $validated) && ! $validated['is_active']) {
            $user->tokens()->delete();
        }

        $fresh = $user->fresh()->load(['roles:id,code,name_ar,name_en', 'defaultBranch:id,code,name_ar,name_en', 'assignedBranches:id,code,name_ar,name_en,is_main']);

        $this->auditLogger->record(
            event: 'tenant.user.updated',
            actor: $actor,
            auditable: $user,
            oldValues: $oldValues,
            newValues: $fresh->only(['name', 'phone', 'job_title', 'is_active', 'default_branch_id', 'branch_access_mode']),
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(
            ['user' => $fresh],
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

        $actorIsOwner = $actor->roles()->where('code', 'owner')->exists();
        $actorIsRestricted = ! $this->branchScope->isUnrestricted($actor);
        $targetIsOwner = $user->roles()->where('code', 'owner')->exists();

        if ($targetIsOwner) {
            if (! $actorIsOwner || $actorIsRestricted) {
                return ApiResponse::error(
                    'لا يمكنك حذف حساب مالك الشركة | Only an unrestricted company owner can delete an owner account.',
                    403
                );
            }

            $otherActiveOwners = User::query()
                ->whereKeyNot($user->id)
                ->where('is_active', true)
                ->whereHas('roles', static fn ($q) => $q->where('code', 'owner'))
                ->exists();
            if (! $otherActiveOwners) {
                return ApiResponse::error(
                    'لا يمكن حذف آخر مالك نشط في الشركة | Cannot delete the last active company owner.',
                    422
                );
            }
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
