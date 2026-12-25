<?php

namespace App\Services\TenantHub;

use App\Core\Rbac\TenantPermissions;
use App\Models\Branch;
use App\Models\Tenant;
use App\Models\TenantRole;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class TenantRbacService
{
    public const CACHE_TTL_SECONDS = 300;

    public function cacheKey(string $tenantId, string $userId): string
    {
        return "tenant:{$tenantId}:user:{$userId}:perms";
    }

    /**
     * Resolve effective permissions for a tenant user with Redis caching.
     *
     * @return list<string>
     */
    public function getUserPermissions(Tenant $tenant, User $user): array
    {
        $key = $this->cacheKey($tenant->id, $user->id);

        /** @var list<string> $perms */
        $perms = Cache::remember($key, self::CACHE_TTL_SECONDS, static function () use ($user): array {
            $roles = $user->roles()->get(['tenant_roles.id', 'tenant_roles.code', 'tenant_roles.permissions']);

            $collected = [];
            foreach ($roles as $role) {
                if ($role->code === 'owner') {
                    return TenantPermissions::allCodes();
                }

                $rolePerms = is_array($role->permissions) ? $role->permissions : [];
                foreach ($rolePerms as $perm) {
                    if (is_string($perm)) {
                        $collected[$perm] = true;
                    }
                }
            }

            return array_values(array_keys($collected));
        });

        return $perms;
    }

    public function userHasPermission(Tenant $tenant, User $user, string $permission): bool
    {
        return in_array($permission, $this->getUserPermissions($tenant, $user), true);
    }

    public function forgetUserPermissions(string $tenantId, string $userId): void
    {
        Cache::forget($this->cacheKey($tenantId, $userId));
    }

    public function forgetRoleMembersPermissions(TenantRole $role): void
    {
        $userIds = DB::connection('pgsql')
            ->table('tenant_role_user')
            ->where('role_id', $role->id)
            ->pluck('user_id');

        foreach ($userIds as $userId) {
            $this->forgetUserPermissions($role->tenant_id, (string) $userId);
        }
    }

    /**
     * Sync user's roles safely under PostgreSQL RLS (explicitly populating tenant_id and UUID pivot PK).
     *
     * @param  list<string>  $roleIds
     */
    public function syncUserRoles(Tenant $tenant, User $user, array $roleIds): void
    {
        $uniqueRoleIds = array_values(array_unique(array_filter($roleIds)));

        DB::connection('pgsql')->transaction(function () use ($tenant, $user, $uniqueRoleIds): void {
            DB::connection('pgsql')
                ->table('tenant_role_user')
                ->where('user_id', $user->id)
                ->delete();

            $now = now();
            $rows = [];
            foreach ($uniqueRoleIds as $roleId) {
                $rows[] = [
                    'id' => Str::uuid7()->toString(),
                    'tenant_id' => $tenant->id,
                    'user_id' => $user->id,
                    'role_id' => $roleId,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }

            if ($rows !== []) {
                DB::connection('pgsql')->table('tenant_role_user')->insert($rows);
            }
        });

        $this->forgetUserPermissions($tenant->id, $user->id);
    }

    /**
     * Provision default Main Branch + 4 system roles (`owner`, `accountant`, `branch_manager`, `cashier`)
     * for a tenant (must be invoked inside an active TenantContext for that tenant).
     *
     * @return array{main_branch: Branch, owner_role: TenantRole}
     */
    public function provisionDefaultsForCurrentTenant(Tenant $tenant, ?User $ownerUser = null): array
    {
        /** @var Branch $mainBranch */
        $mainBranch = Branch::query()->firstOrCreate(
            ['code' => 'MAIN'],
            [
                'name_ar' => 'الفرع الرئيسي',
                'name_en' => 'Main Branch',
                'city' => 'الرياض',
                'is_main' => true,
                'is_active' => true,
            ]
        );

        /** @var TenantRole|null $ownerRole */
        $ownerRole = null;

        foreach (TenantPermissions::defaultSystemRoles() as $roleDef) {
            /** @var TenantRole $role */
            $role = TenantRole::query()->firstOrCreate(
                ['code' => $roleDef['code']],
                [
                    'name_ar' => $roleDef['name_ar'],
                    'name_en' => $roleDef['name_en'],
                    'permissions' => $roleDef['permissions'],
                    'is_system' => $roleDef['is_system'],
                ]
            );

            if ($role->code === 'owner') {
                $ownerRole = $role;
            }
        }

        if ($ownerUser !== null && $ownerRole !== null) {
            if ($ownerUser->default_branch_id === null) {
                $ownerUser->forceFill(['default_branch_id' => $mainBranch->id])->save();
            }

            $alreadyAssigned = DB::connection('pgsql')
                ->table('tenant_role_user')
                ->where('user_id', $ownerUser->id)
                ->where('role_id', $ownerRole->id)
                ->exists();

            if (! $alreadyAssigned) {
                $this->syncUserRoles($tenant, $ownerUser, [$ownerRole->id]);
            }
        }

        return [
            'main_branch' => $mainBranch,
            'owner_role' => $ownerRole ?? TenantRole::query()->where('code', 'owner')->firstOrFail(),
        ];
    }
}
