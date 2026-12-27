<?php

namespace App\Services\Tenancy;

use App\Core\Http\ApiResponse;
use App\Models\Branch;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder as EloquentBuilder;
use Illuminate\Database\Eloquent\Collection as EloquentCollection;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class BranchScopeService
{
    /**
     * Returns true ONLY when the user has unrestricted access across all tenant branches.
     */
    public function isUnrestricted(User $user): bool
    {
        $mode = $user->branch_access_mode ?: User::BRANCH_ACCESS_ALL;

        return $mode === User::BRANCH_ACCESS_ALL;
    }

    /**
     * Returns null for unrestricted users ('all'), or the exact array of allowed branch UUIDs
     * for restricted users ('assigned'), falling back to default_branch_id if user_branches is empty.
     *
     * @return list<string>|null
     */
    public function allowedBranchIds(User $user): ?array
    {
        if ($this->isUnrestricted($user)) {
            return null;
        }

        /** @var list<string> $ids */
        $ids = DB::connection('pgsql')
            ->table('user_branches')
            ->where('user_id', $user->id)
            ->pluck('branch_id')
            ->map(static fn (mixed $id): string => (string) $id)
            ->unique()
            ->values()
            ->all();

        if ($ids === [] && ! empty($user->default_branch_id)) {
            $ids = [(string) $user->default_branch_id];
        }

        return $ids;
    }

    /**
     * Load the exact Branch models this user is allowed to see & operate on.
     *
     * @return EloquentCollection<int, Branch>
     */
    public function allowedBranches(User $user): EloquentCollection
    {
        $query = Branch::query()
            ->where('is_active', true)
            ->orderByDesc('is_main')
            ->orderBy('code');

        $allowed = $this->allowedBranchIds($user);
        if ($allowed !== null) {
            if ($allowed === []) {
                return new EloquentCollection;
            }
            $query->whereIn('id', $allowed);
        }

        return $query->get();
    }

    /**
     * Throw 403 Forbidden if a restricted user tries to read, create, or mutate a record outside allowed branches.
     */
    public function assertBranchAccess(User $user, ?string $branchId): void
    {
        if ($this->isUnrestricted($user)) {
            return;
        }

        $allowed = $this->allowedBranchIds($user) ?? [];
        $normalized = $branchId !== null ? trim($branchId) : '';

        if ($normalized === '' || ! in_array($normalized, $allowed, true)) {
            throw new HttpResponseException(ApiResponse::error(
                'غير مصرح لك بالوصول إلى بيانات هذا الفرع | You do not have access to this branch.',
                403,
                ['branch_id' => ['Access to the requested branch is forbidden.']]
            ));
        }
    }

    /**
     * Throw 403 Forbidden unless the user has access to at least one of the supplied branch IDs
     * (used e.g. for viewing StockTransfers where the user owns either from_branch or to_branch).
     *
     * @param  list<string|null>  $branchIds
     */
    public function assertAnyBranchAccess(User $user, array $branchIds): void
    {
        if ($this->isUnrestricted($user)) {
            return;
        }

        $allowed = $this->allowedBranchIds($user) ?? [];
        foreach ($branchIds as $candidate) {
            if (is_string($candidate) && $candidate !== '' && in_array($candidate, $allowed, true)) {
                return;
            }
        }

        throw new HttpResponseException(ApiResponse::error(
            'غير مصرح لك بالوصول إلى هذا المستند لخروجه عن نطاق فروعك | You do not have access to this branch document.',
            403,
            ['branch_id' => ['Access to this branch document is forbidden.']]
        ));
    }

    /**
     * Resolve and validate the branch_id to persist on write operations.
     * - Unrestricted users: validates nothing extra, preserves null if not provided.
     * - Restricted users: validates requested branch_id (403 if outside allowed), or defaults to their allowed branch.
     */
    public function resolveBranchIdForWrite(User $user, ?string $requestedBranchId): ?string
    {
        $clean = $requestedBranchId !== null ? trim($requestedBranchId) : '';
        if ($clean === 'all') {
            $clean = '';
        }

        if ($clean !== '') {
            $this->assertBranchAccess($user, $clean);

            return $clean;
        }

        if ($this->isUnrestricted($user)) {
            return null;
        }

        $allowed = $this->allowedBranchIds($user) ?? [];
        if ($allowed === []) {
            $this->assertBranchAccess($user, null);
        }

        if (! empty($user->default_branch_id) && in_array((string) $user->default_branch_id, $allowed, true)) {
            return (string) $user->default_branch_id;
        }

        return $allowed[0];
    }

    /**
     * Apply branch filtering + mandatory restriction to any Eloquent or Query Builder.
     *
     * @template TBuilder of EloquentBuilder|QueryBuilder
     *
     * @param  TBuilder  $query
     * @return TBuilder
     */
    public function scopeQuery(
        EloquentBuilder|QueryBuilder $query,
        User $user,
        string $column = 'branch_id',
        ?string $requestedBranchId = null
    ): EloquentBuilder|QueryBuilder {
        $requested = $requestedBranchId !== null ? trim($requestedBranchId) : '';
        if ($requested === 'all') {
            $requested = '';
        }

        if ($requested !== '') {
            $this->assertBranchAccess($user, $requested);
            $query->where($column, $requested);

            return $query;
        }

        $allowed = $this->allowedBranchIds($user);
        if ($allowed !== null) {
            if ($allowed === []) {
                $query->whereRaw('1 = 0');
            } else {
                $query->whereIn($column, $allowed);
            }
        }

        return $query;
    }

    /**
     * Apply branch filtering to StockTransfer queries (matches either from_branch_id or to_branch_id).
     *
     * @template TBuilder of EloquentBuilder|QueryBuilder
     *
     * @param  TBuilder  $query
     * @return TBuilder
     */
    public function scopeTransferQuery(
        EloquentBuilder|QueryBuilder $query,
        User $user,
        ?string $requestedBranchId = null
    ): EloquentBuilder|QueryBuilder {
        $requested = $requestedBranchId !== null ? trim($requestedBranchId) : '';
        if ($requested === 'all') {
            $requested = '';
        }

        if ($requested !== '') {
            $this->assertBranchAccess($user, $requested);
            $query->where(static function ($q) use ($requested): void {
                $q->where('from_branch_id', $requested)->orWhere('to_branch_id', $requested);
            });

            return $query;
        }

        $allowed = $this->allowedBranchIds($user);
        if ($allowed !== null) {
            if ($allowed === []) {
                $query->whereRaw('1 = 0');
            } else {
                $query->where(static function ($q) use ($allowed): void {
                    $q->whereIn('from_branch_id', $allowed)->orWhereIn('to_branch_id', $allowed);
                });
            }
        }

        return $query;
    }

    /**
     * Resolve effective single/multi branch filters for financial reports & dashboards.
     *
     * @return array{branch_id: ?string, allowed_branch_ids: ?list<string>}
     */
    public function resolveReportBranchFilter(User $user, ?string $requestedBranchId = null): array
    {
        $requested = $requestedBranchId !== null ? trim($requestedBranchId) : '';
        if ($requested === 'all') {
            $requested = '';
        }

        if ($requested !== '') {
            $this->assertBranchAccess($user, $requested);

            return [
                'branch_id' => $requested,
                'allowed_branch_ids' => null,
            ];
        }

        $allowed = $this->allowedBranchIds($user);
        if ($allowed === null) {
            return [
                'branch_id' => null,
                'allowed_branch_ids' => null,
            ];
        }

        if (count($allowed) === 1) {
            return [
                'branch_id' => $allowed[0],
                'allowed_branch_ids' => $allowed,
            ];
        }

        return [
            'branch_id' => null,
            'allowed_branch_ids' => $allowed,
        ];
    }

    /**
     * Atomically sync a user's branch_access_mode and user_branches pivot rows under PostgreSQL RLS.
     *
     * @param  list<string>  $branchIds
     */
    public function syncUserBranches(Tenant $tenant, User $user, string $mode, array $branchIds = []): void
    {
        $normalizedMode = $mode === User::BRANCH_ACCESS_ASSIGNED
            ? User::BRANCH_ACCESS_ASSIGNED
            : User::BRANCH_ACCESS_ALL;

        DB::connection('pgsql')->transaction(static function () use ($tenant, $user, $normalizedMode, $branchIds): void {
            $user->forceFill(['branch_access_mode' => $normalizedMode])->save();

            DB::connection('pgsql')
                ->table('user_branches')
                ->where('user_id', $user->id)
                ->delete();

            if ($normalizedMode === User::BRANCH_ACCESS_ASSIGNED && $branchIds !== []) {
                $now = now();
                $rows = [];
                foreach (array_values(array_unique($branchIds)) as $branchId) {
                    $rows[] = [
                        'id' => (string) Str::uuid(),
                        'tenant_id' => $tenant->id,
                        'user_id' => $user->id,
                        'branch_id' => $branchId,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ];
                }
                DB::connection('pgsql')->table('user_branches')->insert($rows);
            }
        });
    }
}
