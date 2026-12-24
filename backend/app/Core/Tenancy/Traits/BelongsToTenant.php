<?php

namespace App\Core\Tenancy\Traits;

use App\Core\Tenancy\Exceptions\MissingTenantContextException;
use App\Core\Tenancy\Exceptions\TenantMismatchException;
use App\Core\Tenancy\Scopes\TenantScope;
use App\Core\Tenancy\TenantContext;
use App\Models\Tenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

trait BelongsToTenant
{
    public static function bootBelongsToTenant(): void
    {
        static::addGlobalScope(new TenantScope);

        static::creating(function (Model $model): void {
            /** @var TenantContext $context */
            $context = app(TenantContext::class);

            if (! $context->hasTenant()) {
                throw MissingTenantContextException::forModel($model::class);
            }

            $currentTenantId = $context->id();
            $assignedTenantId = $model->getAttribute('tenant_id');

            if ($assignedTenantId !== null && $assignedTenantId !== $currentTenantId) {
                throw TenantMismatchException::onWrite($model::class);
            }

            $model->setAttribute('tenant_id', $currentTenantId);
        });

        static::updating(function (Model $model): void {
            if ($model->isDirty('tenant_id')) {
                throw TenantMismatchException::onWrite($model::class);
            }
        });
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class, 'tenant_id');
    }
}
