<?php

namespace App\Core\Audit;

use App\Core\Tenancy\TenantContext;
use App\Models\AuditLog;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;

class AuditLogger
{
    public function __construct(
        private readonly TenantContext $tenantContext
    ) {}

    /**
     * Record an append-only audit entry respecting PostgreSQL RLS scopes.
     *
     * @param  array<string, mixed>|null  $oldValues
     * @param  array<string, mixed>|null  $newValues
     */
    public function record(
        string $event,
        ?Model $actor = null,
        ?Model $auditable = null,
        ?array $oldValues = null,
        ?array $newValues = null,
        ?Request $request = null,
        ?string $tenantId = null
    ): AuditLog {
        $resolvedTenantId = $tenantId ?? $this->tenantContext->id();
        $httpRequest = $request ?? (app()->bound('request') ? app('request') : null);

        $attributes = [
            'tenant_id' => $resolvedTenantId,
            'actor_type' => $actor !== null ? $actor::class : 'system',
            'actor_id' => $actor?->getKey(),
            'event' => $event,
            'auditable_type' => $auditable !== null ? $auditable::class : null,
            'auditable_id' => $auditable?->getKey(),
            'old_values' => $oldValues,
            'new_values' => $newValues,
            'ip_address' => $httpRequest instanceof Request ? $httpRequest->ip() : null,
            'user_agent' => $httpRequest instanceof Request ? $httpRequest->userAgent() : null,
        ];

        if ($resolvedTenantId === null && ! $this->tenantContext->isSuperAdminScope()) {
            return $this->tenantContext->runAsSuperAdmin(
                static fn (): AuditLog => AuditLog::query()->create($attributes)
            );
        }

        return AuditLog::query()->create($attributes);
    }
}
