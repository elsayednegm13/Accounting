<?php

namespace App\Services\Platform;

use App\Core\Audit\AuditLogger;
use App\Core\Tenancy\TenantContext;
use App\Mail\TenantWelcomeMail;
use App\Models\Plan;
use App\Models\SuperAdmin;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\AccountingBootstrapService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;

class TenantProvisioningService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AuditLogger $auditLogger,
        private readonly TenantRbacService $rbacService,
        private readonly AccountingBootstrapService $accountingBootstrap,
    ) {}

    /**
     * Atomically provision a new Tenant and its initial administrator user under PostgreSQL RLS.
     *
     * @param  array<string, mixed>  $data
     * @return array{tenant: Tenant, admin_user: User}
     */
    public function provision(array $data, ?SuperAdmin $actor = null, ?Request $request = null): array
    {
        return DB::connection('pgsql')->transaction(function () use ($data, $actor, $request): array {
            /** @var Plan|null $plan */
            $plan = ! empty($data['plan_id'])
                ? Plan::query()->findOrFail($data['plan_id'])
                : null;

            $planFeatures = is_array($plan?->features) ? $plan->features : Plan::DEFAULT_FEATURES;
            $overrideFeatures = is_array($data['features'] ?? null) ? $data['features'] : [];
            $mergedFeatures = array_merge($planFeatures, $overrideFeatures);

            $status = (string) ($data['status'] ?? Tenant::STATUS_TRIAL);
            $trialDays = (int) ($data['trial_days'] ?? $plan?->trial_days ?? 14);
            $trialEndsAt = $status === Tenant::STATUS_TRIAL
                ? now()->addDays(max(1, $trialDays))
                : null;

            /** @var Tenant $tenant */
            $tenant = Tenant::query()->create([
                'name' => trim((string) $data['name']),
                'slug' => strtolower(trim((string) $data['slug'])),
                'custom_domain' => isset($data['custom_domain']) && trim((string) $data['custom_domain']) !== ''
                    ? strtolower(trim((string) $data['custom_domain']))
                    : null,
                'status' => $status,
                'plan_id' => $plan?->id,
                'trial_ends_at' => $trialEndsAt,
                'subscription_ends_at' => $data['subscription_ends_at'] ?? null,
                'locale' => (string) ($data['locale'] ?? 'ar'),
                'currency' => (string) ($data['currency'] ?? $plan?->currency ?? 'SAR'),
                'timezone' => (string) ($data['timezone'] ?? 'Asia/Riyadh'),
                'settings' => is_array($data['settings'] ?? null) ? $data['settings'] : [],
                'features' => $mergedFeatures,
                'branding' => is_array($data['branding'] ?? null) ? $data['branding'] : [],
            ]);

            /** @var User $adminUser */
            $adminUser = $this->tenantContext->runForTenant($tenant, function () use ($data, $tenant): User {
                $user = User::query()->create([
                    'name' => trim((string) $data['admin_name']),
                    'email' => strtolower(trim((string) $data['admin_email'])),
                    'password' => (string) $data['admin_password'],
                    'is_active' => true,
                    'locale' => (string) ($data['locale'] ?? $tenant->locale ?? 'ar'),
                ]);

                $user->forceFill(['email_verified_at' => now()])->save();

                $this->rbacService->provisionDefaultsForCurrentTenant($tenant, $user);

                $requestedTemplate = $data['coa_template'] ?? $data['industry_template'] ?? null;
                $template = is_string($requestedTemplate) && $requestedTemplate !== ''
                    ? $requestedTemplate
                    : $this->accountingBootstrap->inferTemplateFromFeatures($tenant->features ?? []);
                $this->accountingBootstrap->initializeForTenant($tenant, $template);

                return $user;
            });

            $this->auditLogger->record(
                event: 'platform.tenant.provisioned',
                actor: $actor,
                auditable: $tenant,
                newValues: [
                    'slug' => $tenant->slug,
                    'status' => $tenant->status,
                    'plan_id' => $tenant->plan_id,
                    'features' => $tenant->features,
                    'admin_email' => $adminUser->email,
                ],
                request: $request,
                tenantId: null,
            );

            $baseDomain = (string) config('tenancy.base_domain', 'localhost');
            $scheme = app()->environment('production') ? 'https' : 'http';
            $portalUrl = sprintf('%s://%s.%s', $scheme, $tenant->slug, $baseDomain);

            Mail::to($adminUser->email)->queue(new TenantWelcomeMail(
                tenantName: $tenant->name,
                tenantSlug: $tenant->slug,
                adminName: $adminUser->name,
                adminEmail: $adminUser->email,
                portalUrl: $portalUrl,
                planNameAr: $plan?->name_ar ?? 'الباقة الأساسية',
                planNameEn: $plan?->name_en ?? 'Standard Plan',
            ));

            return [
                'tenant' => $tenant->load('plan'),
                'admin_user' => $adminUser,
            ];
        });
    }
}
