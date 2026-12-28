<?php

namespace App\Services\Platform;

use App\Core\Audit\AuditLogger;
use App\Core\Tenancy\TenantCacheService;
use App\Models\Plan;
use App\Models\PlatformSubscription;
use App\Models\SuperAdmin;
use App\Models\Tenant;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PlatformSubscriptionService
{
    public function __construct(
        private readonly TenantCacheService $tenantCache,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * Create a new platform subscription and synchronize the tenant plan, status, and Redis cache.
     *
     * @param  array<string, mixed>  $data
     */
    public function createSubscription(array $data, ?SuperAdmin $actor = null, ?Request $request = null): PlatformSubscription
    {
        return DB::connection('pgsql')->transaction(function () use ($data, $actor, $request): PlatformSubscription {
            /** @var Tenant $tenant */
            $tenant = Tenant::query()->findOrFail($data['tenant_id']);
            /** @var Plan $plan */
            $plan = Plan::query()->findOrFail($data['plan_id']);

            $cycle = (string) ($data['billing_cycle'] ?? PlatformSubscription::CYCLE_MONTHLY);
            $defaultPrice = $cycle === PlatformSubscription::CYCLE_YEARLY
                ? (string) $plan->price_yearly
                : (string) $plan->price_monthly;
            $priceAmount = $this->normalizeDecimal($data['price_amount'] ?? $defaultPrice);

            $startsAt = isset($data['starts_at']) ? now()->parse((string) $data['starts_at']) : now();
            $endsAt = isset($data['ends_at'])
                ? now()->parse((string) $data['ends_at'])
                : ($cycle === PlatformSubscription::CYCLE_YEARLY
                    ? $startsAt->copy()->addYear()
                    : $startsAt->copy()->addMonth());

            $status = (string) ($data['status'] ?? PlatformSubscription::STATUS_ACTIVE);

            /** @var PlatformSubscription $subscription */
            $subscription = PlatformSubscription::query()->create([
                'tenant_id' => $tenant->id,
                'plan_id' => $plan->id,
                'billing_cycle' => $cycle,
                'status' => $status,
                'price_amount' => $priceAmount,
                'currency' => (string) ($data['currency'] ?? $plan->currency ?? 'SAR'),
                'starts_at' => $startsAt,
                'ends_at' => $endsAt,
                'auto_renew' => array_key_exists('auto_renew', $data) ? (bool) $data['auto_renew'] : true,
                'notes' => $data['notes'] ?? null,
                'created_by' => $actor?->id,
            ]);

            $this->syncTenantWithSubscription($tenant, $plan, $subscription);

            $this->auditLogger->record(
                event: 'platform.subscription.created',
                actor: $actor,
                auditable: $subscription,
                newValues: [
                    'tenant_id' => $tenant->id,
                    'plan_id' => $plan->id,
                    'billing_cycle' => $cycle,
                    'status' => $status,
                    'price_amount' => $priceAmount,
                ],
                request: $request,
                tenantId: null,
            );

            return $subscription->load(['tenant:id,name,slug,status', 'plan:id,code,name_ar,name_en,currency']);
        });
    }

    /**
     * Update an existing subscription and keep tenant metadata/cache synchronized.
     *
     * @param  array<string, mixed>  $data
     */
    public function updateSubscription(
        PlatformSubscription $subscription,
        array $data,
        SuperAdmin $actor,
        ?Request $request = null
    ): PlatformSubscription {
        return DB::connection('pgsql')->transaction(function () use ($subscription, $data, $actor, $request): PlatformSubscription {
            $oldValues = $subscription->only(['plan_id', 'billing_cycle', 'status', 'price_amount', 'ends_at', 'auto_renew']);

            $planId = (string) ($data['plan_id'] ?? $subscription->plan_id);
            /** @var Plan $plan */
            $plan = Plan::query()->findOrFail($planId);
            /** @var Tenant $tenant */
            $tenant = Tenant::query()->findOrFail($subscription->tenant_id);

            $updates = [
                'plan_id' => $plan->id,
                'billing_cycle' => (string) ($data['billing_cycle'] ?? $subscription->billing_cycle),
                'status' => (string) ($data['status'] ?? $subscription->status),
                'auto_renew' => array_key_exists('auto_renew', $data) ? (bool) $data['auto_renew'] : $subscription->auto_renew,
                'notes' => array_key_exists('notes', $data) ? $data['notes'] : $subscription->notes,
            ];

            if (array_key_exists('price_amount', $data) && $data['price_amount'] !== null) {
                $updates['price_amount'] = $this->normalizeDecimal($data['price_amount']);
            }
            if (array_key_exists('starts_at', $data) && $data['starts_at'] !== null) {
                $updates['starts_at'] = now()->parse((string) $data['starts_at']);
            }
            if (array_key_exists('ends_at', $data) && $data['ends_at'] !== null) {
                $updates['ends_at'] = now()->parse((string) $data['ends_at']);
            }
            if ($updates['status'] === PlatformSubscription::STATUS_CANCELLED && $subscription->cancelled_at === null) {
                $updates['cancelled_at'] = now();
            }

            $subscription->forceFill($updates)->save();
            $this->syncTenantWithSubscription($tenant, $plan, $subscription);

            $this->auditLogger->record(
                event: 'platform.subscription.updated',
                actor: $actor,
                auditable: $subscription,
                oldValues: $oldValues,
                newValues: $subscription->only(['plan_id', 'billing_cycle', 'status', 'price_amount', 'ends_at', 'auto_renew']),
                request: $request,
                tenantId: null,
            );

            return $subscription->fresh(['tenant:id,name,slug,status', 'plan:id,code,name_ar,name_en,currency']) ?? $subscription;
        });
    }

    /**
     * Synchronize tenant status, authoritative plan features, and reconciled overrides with subscription.
     */
    public function syncTenantWithSubscription(Tenant $tenant, Plan $plan, PlatformSubscription $subscription): void
    {
        $mappedTenantStatus = match ($subscription->status) {
            PlatformSubscription::STATUS_ACTIVE => Tenant::STATUS_ACTIVE,
            PlatformSubscription::STATUS_TRIAL => Tenant::STATUS_TRIAL,
            PlatformSubscription::STATUS_PAST_DUE => Tenant::STATUS_GRACE,
            PlatformSubscription::STATUS_EXPIRED => Tenant::STATUS_READONLY,
            PlatformSubscription::STATUS_CANCELLED => Tenant::STATUS_SUSPENDED,
            default => $tenant->status,
        };

        $planChanged = $tenant->plan_id !== $plan->id;
        $authoritativeFeatures = is_array($plan->features) ? $plan->features : [];

        $updates = [
            'plan_id' => $plan->id,
            'status' => $mappedTenantStatus,
            'subscription_ends_at' => $subscription->ends_at,
            'features' => $authoritativeFeatures,
        ];

        if ($planChanged) {
            $updates = array_merge($updates, $this->reconcileTenantOverridesOnPlanChange($tenant, $plan));
        }

        $tenant->forceFill($updates)->save();

        $this->tenantCache->forget($tenant);
    }

    /**
     * Reconcile restrictive feature_overrides, lower quota_overrides, and deployment_preset when a tenant switches plans.
     *
     * @return array{feature_overrides: array<string, bool>, quota_overrides: array<string, int>, deployment_preset: string}
     */
    public function reconcileTenantOverridesOnPlanChange(Tenant $tenant, Plan $targetPlan): array
    {
        $planFeatures = is_array($targetPlan->features) ? $targetPlan->features : [];
        $currentFeatureOverrides = is_array($tenant->feature_overrides) ? $tenant->feature_overrides : [];

        $reconciledFeatures = [];
        foreach ($currentFeatureOverrides as $key => $value) {
            $flag = (bool) $value;
            // Drop stale restrictive `false` overrides when the new plan explicitly enables the module
            if ($flag === false && array_key_exists($key, $planFeatures) && (bool) $planFeatures[$key] === true) {
                continue;
            }
            if ($flag === false && $key === 'accounting_core' && (bool) ($planFeatures['accounting_suite'] ?? false) === true) {
                continue;
            }
            if ($flag === false && $key === 'accounting_suite' && (bool) ($planFeatures['accounting_core'] ?? false) === true && ! array_key_exists('accounting_suite', $planFeatures)) {
                continue;
            }
            $reconciledFeatures[$key] = $flag;
        }

        $planQuotas = is_array($targetPlan->quotas) ? $targetPlan->quotas : [];
        $currentQuotaOverrides = is_array($tenant->quota_overrides) ? $tenant->quota_overrides : [];

        $reconciledQuotas = [];
        foreach ($currentQuotaOverrides as $key => $value) {
            if ($value === null || $value === '') {
                continue;
            }
            $overrideVal = max(0, (int) $value);
            $planKey = $key === 'storage_limit_mb' ? 'max_storage_mb' : $key;
            $planQuotaVal = array_key_exists($planKey, $planQuotas) ? max(0, (int) $planQuotas[$planKey]) : null;

            // Drop stale restrictive quota cap that is lower than or equal to the new plan's quota
            if ($planQuotaVal !== null && $overrideVal <= $planQuotaVal) {
                continue;
            }

            $reconciledQuotas[$key] = $overrideVal;
        }

        $targetPreset = $targetPlan->preset_type ?: TenantFeatureService::PRESET_FULL_SUITE;

        return [
            'feature_overrides' => $reconciledFeatures,
            'quota_overrides' => $reconciledQuotas,
            'deployment_preset' => $targetPreset,
        ];
    }

    private function normalizeDecimal(mixed $value): string
    {
        $str = trim((string) $value);
        if ($str === '' || ! is_numeric($str)) {
            return '0.0000';
        }

        return bcadd($str, '0', 4);
    }
}
