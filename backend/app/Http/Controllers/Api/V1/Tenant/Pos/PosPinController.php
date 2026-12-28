<?php

namespace App\Http\Controllers\Api\V1\Tenant\Pos;

use App\Core\Http\ApiResponse;
use App\Core\Rbac\TenantPermissions;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Pos\PosPinService;
use App\Services\Tenancy\BranchScopeService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PosPinController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly PosPinService $pinService,
        private readonly TenantRbacService $rbac,
        private readonly BranchScopeService $branchScope,
    ) {}

    public function set(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'pin' => ['required', 'string', 'regex:/^\d{4,6}$/'],
            'user_id' => ['nullable', 'uuid'],
        ]);

        $targetUser = ! empty($validated['user_id'])
            ? User::query()->findOrFail($validated['user_id'])
            : $actor;

        if ($targetUser->id !== $actor->id) {
            if (! $this->rbac->userHasPermission($tenant, $actor, TenantPermissions::USERS_MANAGE)) {
                return ApiResponse::error(
                    'لا يمكنك تعديل الرقم السري لموظف آخر دون صلاحية إدارة الموظفين | Setting another user\'s PIN requires users.manage permission.',
                    403
                );
            }

            $targetIsOwner = $targetUser->roles()->where('code', 'owner')->exists();
            $actorIsOwner = $actor->roles()->where('code', 'owner')->exists();
            if ($targetIsOwner && ! $actorIsOwner) {
                return ApiResponse::error(
                    'لا يمكن لغير المالك تعديل الرقم السري لمالك الشركة | Only a company owner may modify an owner\'s Manager PIN.',
                    403
                );
            }
        }

        $this->pinService->setPin($targetUser, $validated['pin'], $actor, $request);

        return ApiResponse::success([
            'user_id' => $targetUser->id,
            'has_pin' => true,
        ], 'Manager PIN updated securely.');
    }

    public function verify(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'pin' => ['required', 'string', 'regex:/^\d{4,6}$/'],
            'branch_id' => ['nullable', 'uuid'],
        ]);

        $branchId = $validated['branch_id'] ?? null;
        if ($branchId === null && ! $this->branchScope->isUnrestricted($actor)) {
            $allowed = $this->branchScope->allowedBranchIds($actor) ?? [];
            $branchId = $actor->default_branch_id ?: ($allowed[0] ?? null);
        }

        $manager = $this->pinService->verifyManagerPin($validated['pin'], $branchId);
        if ($manager === null) {
            return ApiResponse::error(
                'الرقم السري للمشرف غير صحيح أو غير مخوّل لهذا الفرع | Invalid or unauthorized Manager PIN for this branch.',
                403
            );
        }

        return ApiResponse::success([
            'authorized' => true,
            'manager' => [
                'id' => $manager->id,
                'name' => $manager->name,
                'email' => $manager->email,
            ],
        ], 'Manager PIN verified.');
    }
}
