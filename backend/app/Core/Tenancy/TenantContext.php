<?php

namespace App\Core\Tenancy;

use App\Models\Tenant;
use Illuminate\Support\Facades\DB;

class TenantContext
{
    private ?Tenant $tenant = null;

    private ?string $actorScope = null;

    public function setTenant(Tenant $tenant): void
    {
        $this->tenant = $tenant;
        $this->actorScope = 'tenant';

        $this->applyPostgresSettings($tenant->id, 'tenant');
    }

    public function setSuperAdminScope(): void
    {
        $this->tenant = null;
        $this->actorScope = 'super_admin';

        $this->applyPostgresSettings('', 'super_admin');
    }

    public function clear(): void
    {
        $this->tenant = null;
        $this->actorScope = null;

        $this->applyPostgresSettings('', '');
    }

    public function tenant(): ?Tenant
    {
        return $this->tenant;
    }

    public function id(): ?string
    {
        return $this->tenant?->id;
    }

    public function hasTenant(): bool
    {
        return $this->tenant !== null;
    }

    public function actorScope(): ?string
    {
        return $this->actorScope;
    }

    public function isSuperAdminScope(): bool
    {
        return $this->actorScope === 'super_admin';
    }

    /**
     * Execute a callback within a specific tenant context and restore prior state afterwards.
     *
     * @template TResult
     * @param  callable(Tenant): TResult  $callback
     * @return TResult
     */
    public function runForTenant(Tenant $tenant, callable $callback): mixed
    {
        $previousTenant = $this->tenant;
        $previousScope = $this->actorScope;

        $this->setTenant($tenant);

        try {
            return $callback($tenant);
        } finally {
            $this->restore($previousTenant, $previousScope);
        }
    }

    /**
     * Execute a callback with super_admin PostgreSQL actor_scope and restore prior state afterwards.
     *
     * @template TResult
     * @param  callable(): TResult  $callback
     * @return TResult
     */
    public function runAsSuperAdmin(callable $callback): mixed
    {
        $previousTenant = $this->tenant;
        $previousScope = $this->actorScope;

        $this->setSuperAdminScope();

        try {
            return $callback();
        } finally {
            $this->restore($previousTenant, $previousScope);
        }
    }

    private function restore(?Tenant $previousTenant, ?string $previousScope): void
    {
        if ($previousTenant !== null) {
            $this->setTenant($previousTenant);

            return;
        }

        if ($previousScope === 'super_admin') {
            $this->setSuperAdminScope();

            return;
        }

        $this->clear();
    }

    private function applyPostgresSettings(string $tenantId, string $actorScope): void
    {
        $connection = DB::connection('pgsql');

        $connection->select(
            "SELECT set_config('app.current_tenant_id', ?, false), set_config('app.actor_scope', ?, false)",
            [$tenantId, $actorScope]
        );
    }
}
