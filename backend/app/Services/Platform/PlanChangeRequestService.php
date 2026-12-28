<?php

namespace App\Services\Platform;

use App\Core\Audit\AuditLogger;
use App\Core\Tenancy\TenantContext;
use App\Mail\PlanChangeStatusMail;
use App\Models\EmailDeliveryLog;
use App\Models\Plan;
use App\Models\PlanChangeRequest;
use App\Models\PlatformInvoice;
use App\Models\PlatformSubscription;
use App\Models\SuperAdmin;
use App\Models\SuperAdminNotification;
use App\Models\Tenant;
use App\Models\User;
use App\Services\TenantHub\TenantQuotaService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\ValidationException;

class PlanChangeRequestService
{
    public const DEFAULT_TAX_RATE = '15.0000';

    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly PlatformCacheService $platformCache,
        private readonly PlatformBillingService $billingService,
        private readonly TenantQuotaService $quotaService,
        private readonly PlatformMailService $mailService,
        private readonly SuperAdminNotificationService $notifications,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function generateRequestNumber(): string
    {
        $row = DB::connection('pgsql')->selectOne("SELECT nextval('plan_change_request_number_seq') AS seq");
        $seq = (int) ($row->seq ?? 1);

        return sprintf('PCR-%s-%04d', now()->format('Y'), $seq);
    }

    /**
     * Evaluate whether moving a tenant to a target plan should run via immediate self-serve upgrade
     * or Super Admin review, detecting exact bcmath price deltas and live quota conflicts.
     *
     * @param  array<string, mixed>|null  $precomputedSummary
     * @param  array<string, mixed>|null  $precomputedConfig
     * @return array{
     *   change_type: string,
     *   approval_mode: string,
     *   current_price: string,
     *   target_price: string,
     *   price_delta: string,
     *   currency: string,
     *   quota_conflicts: list<array{metric: string, current: int, target_limit: int}>,
     *   allow_self_serve_upgrades: bool,
     *   has_custom_overrides: bool,
     *   preset_differs: bool
     * }
     */
    public function evaluatePlanChange(
        Tenant $tenant,
        Plan $targetPlan,
        string $billingCycle = PlanChangeRequest::CYCLE_MONTHLY,
        bool $requestCustomQuote = false,
        ?array $precomputedSummary = null,
        ?Plan $precomputedCurrentPlan = null,
        ?array $precomputedConfig = null,
        ?PlatformSubscription $precomputedSubscription = null,
        bool $subscriptionResolved = false
    ): array {
        $config = $precomputedConfig ?? $this->platformCache->getBillingAutomationConfig();
        $allowSelfServe = (bool) $config['allow_self_serve_upgrades'];

        /** @var Plan|null $currentPlan */
        $currentPlan = $precomputedCurrentPlan
            ?? ($tenant->relationLoaded('plan') ? $tenant->plan : ($tenant->plan_id ? Plan::query()->find($tenant->plan_id) : null));

        $currentSubscription = $subscriptionResolved
            ? $precomputedSubscription
            : ($precomputedSubscription
                ?? PlatformSubscription::query()
                    ->where('tenant_id', $tenant->id)
                    ->orderByDesc('starts_at')
                    ->first());

        $currentCycle = $currentSubscription?->billing_cycle ?: PlanChangeRequest::CYCLE_MONTHLY;
        $isSamePlanMonthlyToYearly = $currentPlan !== null
            && $currentPlan->id === $targetPlan->id
            && $currentCycle === PlanChangeRequest::CYCLE_MONTHLY
            && $billingCycle === PlanChangeRequest::CYCLE_YEARLY;

        if ($isSamePlanMonthlyToYearly) {
            $currentPrice = bcadd((string) $currentPlan->price_monthly, '0', 4);
            $targetPrice = bcadd((string) $targetPlan->price_yearly, '0', 4);
            $priceDelta = $targetPrice;
        } else {
            $currentPrice = $currentPlan !== null
                ? bcadd((string) ($billingCycle === PlanChangeRequest::CYCLE_YEARLY ? $currentPlan->price_yearly : $currentPlan->price_monthly), '0', 4)
                : '0.0000';

            $targetPrice = bcadd(
                (string) ($billingCycle === PlanChangeRequest::CYCLE_YEARLY ? $targetPlan->price_yearly : $targetPlan->price_monthly),
                '0',
                4
            );
            $priceDelta = bcsub($targetPrice, $currentPrice, 4);
        }

        $quotaConflicts = $this->detectQuotaConflicts($tenant, $targetPlan, $precomputedSummary);

        $hasCustomOverrides = ! empty($tenant->feature_overrides) || ! empty($tenant->quota_overrides);
        $currentPreset = $currentPlan?->preset_type ?? TenantFeatureService::PRESET_FULL_SUITE;
        $targetPreset = $targetPlan->preset_type ?? TenantFeatureService::PRESET_FULL_SUITE;
        $presetDiffers = $currentPlan !== null && $currentPreset !== $targetPreset;

        $priceComparison = bccomp($targetPrice, $currentPrice, 4);
        $isLowerPrice = ! $isSamePlanMonthlyToYearly && $currentPlan !== null && $priceComparison < 0;
        $isHigherPrice = $isSamePlanMonthlyToYearly || $currentPlan === null || $priceComparison > 0;

        if ($requestCustomQuote) {
            $changeType = PlanChangeRequest::TYPE_CUSTOM_REQUEST;
            $approvalMode = PlanChangeRequest::MODE_ADMIN_REVIEW;
        } elseif ($isLowerPrice || $quotaConflicts !== []) {
            $changeType = PlanChangeRequest::TYPE_DOWNGRADE;
            $approvalMode = PlanChangeRequest::MODE_ADMIN_REVIEW;
        } elseif ($isSamePlanMonthlyToYearly) {
            $changeType = PlanChangeRequest::TYPE_UPGRADE;
            $approvalMode = $allowSelfServe
                ? PlanChangeRequest::MODE_AUTO_SELF_SERVE
                : PlanChangeRequest::MODE_ADMIN_REVIEW;
        } elseif ($hasCustomOverrides || $presetDiffers) {
            $changeType = $presetDiffers
                ? PlanChangeRequest::TYPE_PRESET_SWITCH
                : PlanChangeRequest::TYPE_CUSTOM_REQUEST;
            $approvalMode = PlanChangeRequest::MODE_ADMIN_REVIEW;
        } elseif ($isHigherPrice && $allowSelfServe) {
            $changeType = PlanChangeRequest::TYPE_UPGRADE;
            $approvalMode = PlanChangeRequest::MODE_AUTO_SELF_SERVE;
        } else {
            $changeType = $isHigherPrice
                ? PlanChangeRequest::TYPE_UPGRADE
                : PlanChangeRequest::TYPE_CUSTOM_REQUEST;
            $approvalMode = PlanChangeRequest::MODE_ADMIN_REVIEW;
        }

        return [
            'change_type' => $changeType,
            'approval_mode' => $approvalMode,
            'current_price' => $currentPrice,
            'target_price' => $targetPrice,
            'price_delta' => $priceDelta,
            'currency' => $targetPlan->currency ?: ($tenant->currency ?: 'SAR'),
            'quota_conflicts' => $quotaConflicts,
            'allow_self_serve_upgrades' => $allowSelfServe,
            'has_custom_overrides' => $hasCustomOverrides,
            'preset_differs' => $presetDiffers,
        ];
    }

    /**
     * Compare tenant live usage (under PostgreSQL RLS) against target plan quota limits.
     *
     * @param  array<string, mixed>|null  $precomputedSummary
     * @return list<array{metric: string, current: int, target_limit: int}>
     */
    public function detectQuotaConflicts(Tenant $tenant, Plan $targetPlan, ?array $precomputedSummary = null): array
    {
        $summary = $precomputedSummary ?? $this->tenantContext->runForTenant($tenant, fn (): array => $this->quotaService->summary($tenant));
        $usage = is_array($summary['usage'] ?? null) ? $summary['usage'] : [];
        $targetQuotas = array_merge(Plan::DEFAULT_QUOTAS, is_array($targetPlan->quotas) ? $targetPlan->quotas : []);

        $checks = [
            'users' => ['current' => (int) ($usage['users'] ?? 0), 'limit' => (int) ($targetQuotas['max_users'] ?? 0)],
            'branches' => ['current' => (int) ($usage['branches'] ?? 0), 'limit' => (int) ($targetQuotas['max_branches'] ?? 0)],
            'registers' => ['current' => (int) ($usage['registers'] ?? 0), 'limit' => (int) ($targetQuotas['max_registers'] ?? 0)],
            'storage_mb' => ['current' => (int) ceil((float) ($usage['storage_mb'] ?? 0)), 'limit' => (int) ($targetQuotas['max_storage_mb'] ?? 0)],
        ];

        $conflicts = [];
        foreach ($checks as $metric => $pair) {
            if ($pair['limit'] > 0 && $pair['current'] > $pair['limit']) {
                $conflicts[] = [
                    'metric' => $metric,
                    'current' => $pair['current'],
                    'target_limit' => $pair['limit'],
                ];
            }
        }

        return $conflicts;
    }

    /**
     * Submit a plan change request from the Tenant Portal (Hybrid: instant self-serve vs admin review).
     *
     * @param  array<string, mixed>  $payload
     * @return array{
     *   request: PlanChangeRequest,
     *   invoice: ?PlatformInvoice,
     *   payment_url: ?string,
     *   immediate_payment_required: bool,
     *   evaluation: array<string, mixed>
     * }
     */
    public function submitFromTenant(
        Tenant $tenant,
        User $actor,
        array $payload,
        ?Request $request = null
    ): array {
        $hasOpenRequest = PlanChangeRequest::query()
            ->where('tenant_id', $tenant->id)
            ->whereIn('status', PlanChangeRequest::OPEN_STATUSES)
            ->exists();

        if ($hasOpenRequest) {
            throw ValidationException::withMessages([
                'plan_change_request' => ['يوجد طلب تغيير باقة مفتوح حالياً لهذه المنشأة | An open plan change request already exists for this company.'],
            ]);
        }

        /** @var Plan|null $targetPlan */
        $targetPlan = Plan::query()
            ->where('id', $payload['requested_plan_id'])
            ->where('is_active', true)
            ->where(static function ($q) use ($tenant): void {
                $q->where('is_public', true);
                if ($tenant->plan_id) {
                    $q->orWhere('id', $tenant->plan_id);
                }
            })
            ->first();

        if ($targetPlan === null) {
            throw ValidationException::withMessages([
                'requested_plan_id' => ['الباقة المختارة غير متاحة للتغيير الذاتي | The selected plan is private or unavailable.'],
            ]);
        }

        $billingCycle = (string) ($payload['billing_cycle'] ?? PlanChangeRequest::CYCLE_MONTHLY);
        $requestCustomQuote = (bool) ($payload['request_custom_quote'] ?? false);
        $tenantNotes = isset($payload['tenant_notes']) ? trim((string) $payload['tenant_notes']) : null;

        $evaluation = $this->evaluatePlanChange($tenant, $targetPlan, $billingCycle, $requestCustomQuote);

        if ($evaluation['approval_mode'] === PlanChangeRequest::MODE_AUTO_SELF_SERVE) {
            [$createdRequest, $invoice] = DB::connection('pgsql')->transaction(function () use (
                $tenant,
                $actor,
                $targetPlan,
                $billingCycle,
                $tenantNotes,
                $evaluation,
                $request
            ): array {
                /** @var PlanChangeRequest $pcr */
                $pcr = PlanChangeRequest::query()->create([
                    'request_number' => $this->generateRequestNumber(),
                    'tenant_id' => $tenant->id,
                    'requested_by_user_id' => $actor->id,
                    'current_plan_id' => $tenant->plan_id,
                    'requested_plan_id' => $targetPlan->id,
                    'billing_cycle' => $billingCycle,
                    'change_type' => $evaluation['change_type'],
                    'approval_mode' => PlanChangeRequest::MODE_AUTO_SELF_SERVE,
                    'status' => PlanChangeRequest::STATUS_APPROVED_AWAITING_PAYMENT,
                    'quota_conflicts' => $evaluation['quota_conflicts'],
                    'tenant_notes' => $tenantNotes ?: null,
                    'reviewed_at' => now(),
                ]);

                $invoice = $this->billingService->createInvoice([
                    'tenant_id' => $tenant->id,
                    'plan_id' => $targetPlan->id,
                    'plan_change_request_id' => $pcr->id,
                    'invoice_purpose' => PlatformInvoice::PURPOSE_PLAN_CHANGE,
                    'billing_cycle' => $billingCycle,
                    'currency' => $evaluation['currency'],
                    'tax_rate' => self::DEFAULT_TAX_RATE,
                    'issue_date' => now()->toDateString(),
                    'due_date' => now()->addDays(7)->toDateString(),
                    'recipient_email' => $actor->email,
                    'send_email' => false,
                    'line_items' => [[
                        'description_ar' => "ترقية الاشتراك إلى {$targetPlan->name_ar} (".($billingCycle === 'yearly' ? 'سنوي' : 'شهري').')',
                        'description_en' => "Plan Upgrade to {$targetPlan->name_en} (".ucfirst($billingCycle).')',
                        'quantity' => '1.0000',
                        'unit_price' => $evaluation['target_price'],
                    ]],
                    'notes_ar' => "فاتورة ترقية باقة تلقائية — طلب رقم {$pcr->request_number}. سيتم تفعيل الباقة تلقائياً فور السداد.",
                    'notes_en' => "Self-serve upgrade invoice — Request {$pcr->request_number}. Plan activates automatically upon payment.",
                ], null, $request);

                $pcr->forceFill(['platform_invoice_id' => $invoice->id])->save();

                $this->notifications->notifyAllAdmins(
                    type: SuperAdminNotification::TYPE_PLAN_CHANGE_REQUESTED,
                    titleAr: "ترقية ذاتية جديدة ({$pcr->request_number})",
                    titleEn: "Self-serve upgrade started ({$pcr->request_number})",
                    bodyAr: sprintf('بدأت شركة %s ترقية ذاتية إلى باقة %s وتم إصدار فاتورة رقم %s.', $tenant->name, $targetPlan->name_ar, $invoice->invoice_number),
                    bodyEn: sprintf('%s initiated a self-serve upgrade to %s (Invoice %s).', $tenant->name, $targetPlan->name_en, $invoice->invoice_number),
                    actionUrl: '/subscriptions?tab=plan_changes',
                    data: [
                        'request_id' => $pcr->id,
                        'request_number' => $pcr->request_number,
                        'invoice_id' => $invoice->id,
                    ],
                );

                $this->auditLogger->record(
                    event: 'platform.plan_change.self_serve_created',
                    actor: $actor,
                    auditable: $pcr,
                    newValues: [
                        'request_number' => $pcr->request_number,
                        'requested_plan_id' => $targetPlan->id,
                        'billing_cycle' => $billingCycle,
                        'platform_invoice_id' => $invoice->id,
                    ],
                    request: $request,
                    tenantId: null,
                );

                return [$pcr, $invoice];
            });

            $invoice = $this->billingService->sendInvoiceEmail($invoice, null, $request);
            $paymentUrl = $this->billingService->buildTenantPaymentUrl($invoice);

            return [
                'request' => $createdRequest->fresh(['currentPlan:id,code,name_ar,name_en', 'requestedPlan:id,code,name_ar,name_en,price_monthly,price_yearly,currency', 'platformInvoice']) ?? $createdRequest,
                'invoice' => $invoice,
                'payment_url' => $paymentUrl,
                'immediate_payment_required' => true,
                'evaluation' => $evaluation,
            ];
        }

        /** @var PlanChangeRequest $pcr */
        $pcr = PlanChangeRequest::query()->create([
            'request_number' => $this->generateRequestNumber(),
            'tenant_id' => $tenant->id,
            'requested_by_user_id' => $actor->id,
            'current_plan_id' => $tenant->plan_id,
            'requested_plan_id' => $targetPlan->id,
            'billing_cycle' => $billingCycle,
            'change_type' => $evaluation['change_type'],
            'approval_mode' => PlanChangeRequest::MODE_ADMIN_REVIEW,
            'status' => PlanChangeRequest::STATUS_PENDING,
            'quota_conflicts' => $evaluation['quota_conflicts'],
            'tenant_notes' => $tenantNotes ?: null,
        ]);

        $this->notifications->notifyAllAdmins(
            type: SuperAdminNotification::TYPE_PLAN_CHANGE_REQUESTED,
            titleAr: "طلب تغيير باقة بانتظار المراجعة ({$pcr->request_number})",
            titleEn: "Plan change request pending review ({$pcr->request_number})",
            bodyAr: sprintf('قدّمت شركة %s طلب تغيير إلى باقة %s.', $tenant->name, $targetPlan->name_ar),
            bodyEn: sprintf('%s requested a plan change to %s.', $tenant->name, $targetPlan->name_en),
            actionUrl: '/subscriptions?tab=plan_changes',
            data: [
                'request_id' => $pcr->id,
                'request_number' => $pcr->request_number,
                'change_type' => $pcr->change_type,
                'quota_conflicts_count' => count($evaluation['quota_conflicts']),
            ],
        );

        $this->auditLogger->record(
            event: 'platform.plan_change.requested',
            actor: $actor,
            auditable: $pcr,
            newValues: [
                'request_number' => $pcr->request_number,
                'requested_plan_id' => $targetPlan->id,
                'change_type' => $pcr->change_type,
                'approval_mode' => $pcr->approval_mode,
                'quota_conflicts' => $evaluation['quota_conflicts'],
            ],
            request: $request,
            tenantId: null,
        );

        return [
            'request' => $pcr->fresh(['currentPlan:id,code,name_ar,name_en', 'requestedPlan:id,code,name_ar,name_en,price_monthly,price_yearly,currency', 'platformInvoice']) ?? $pcr,
            'invoice' => null,
            'payment_url' => null,
            'immediate_payment_required' => false,
            'evaluation' => $evaluation,
        ];
    }

    /**
     * Cancel an open plan change request from the Tenant Portal (strict tenant ownership check).
     */
    public function cancelByTenant(
        PlanChangeRequest $pcr,
        Tenant $tenant,
        User $actor,
        ?Request $request = null
    ): PlanChangeRequest {
        if ($pcr->tenant_id !== $tenant->id) {
            throw ValidationException::withMessages([
                'plan_change_request' => ['You are not authorized to cancel this plan change request.'],
            ]);
        }

        if (! in_array($pcr->status, PlanChangeRequest::OPEN_STATUSES, true)) {
            throw ValidationException::withMessages([
                'status' => ['Only pending or awaiting-payment plan change requests can be cancelled.'],
            ]);
        }

        return DB::connection('pgsql')->transaction(function () use ($pcr, $actor, $request): PlanChangeRequest {
            /** @var PlanChangeRequest $locked */
            $locked = PlanChangeRequest::query()->whereKey($pcr->id)->lockForUpdate()->firstOrFail();

            if ($locked->platform_invoice_id !== null) {
                /** @var PlatformInvoice|null $linkedInvoice */
                $linkedInvoice = PlatformInvoice::query()->whereKey($locked->platform_invoice_id)->lockForUpdate()->first();
                if ($linkedInvoice !== null && $linkedInvoice->status !== PlatformInvoice::STATUS_PAID) {
                    $linkedInvoice->forceFill(['status' => PlatformInvoice::STATUS_VOID])->save();
                }
            }

            $locked->forceFill(['status' => PlanChangeRequest::STATUS_CANCELLED])->save();

            $this->auditLogger->record(
                event: 'platform.plan_change.cancelled',
                actor: $actor,
                auditable: $locked,
                newValues: ['request_number' => $locked->request_number, 'status' => PlanChangeRequest::STATUS_CANCELLED],
                request: $request,
                tenantId: null,
            );

            return $locked->fresh(['currentPlan:id,code,name_ar,name_en', 'requestedPlan:id,code,name_ar,name_en', 'platformInvoice']) ?? $locked;
        });
    }

    /**
     * Super Admin approves a pending plan change request (with quota conflict guard, optional custom price, or instant activation).
     *
     * @param  array<string, mixed>  $payload
     * @return array{request: PlanChangeRequest, invoice: PlatformInvoice, payment_url: string}
     */
    public function approve(
        PlanChangeRequest $pcr,
        SuperAdmin $actor,
        array $payload = [],
        ?Request $request = null
    ): array {
        if ($pcr->status !== PlanChangeRequest::STATUS_PENDING) {
            throw ValidationException::withMessages([
                'status' => ['Only pending plan change requests can be approved.'],
            ]);
        }

        /** @var Tenant $tenant */
        $tenant = Tenant::query()->findOrFail($pcr->tenant_id);
        /** @var Plan $targetPlan */
        $targetPlan = Plan::query()->findOrFail($pcr->requested_plan_id);

        $liveConflicts = $this->detectQuotaConflicts($tenant, $targetPlan);
        $forceWithConflicts = (bool) ($payload['force_with_quota_conflicts'] ?? false);

        if ($liveConflicts !== [] && ! $forceWithConflicts) {
            throw ValidationException::withMessages([
                'quota_conflicts' => ['توجد تعارضات في حدود الاستهلاك الحالية مع الباقة المستهدفة؛ يرجى تأكيد التجاوز الصريح للمتابعة | Quota conflicts detected with target plan; explicit override confirmation is required.'],
            ]);
        }

        $activateImmediately = (bool) ($payload['activate_immediately'] ?? false);
        $adminNotes = isset($payload['admin_notes']) ? trim((string) $payload['admin_notes']) : null;

        $defaultPrice = $pcr->billing_cycle === PlanChangeRequest::CYCLE_YEARLY
            ? (string) $targetPlan->price_yearly
            : (string) $targetPlan->price_monthly;

        $customSubtotal = array_key_exists('custom_subtotal', $payload) && $payload['custom_subtotal'] !== null && $payload['custom_subtotal'] !== ''
            ? bcadd((string) $payload['custom_subtotal'], '0', 4)
            : null;
        $finalSubtotal = $customSubtotal ?? bcadd($defaultPrice, '0', 4);

        [$updatedRequest, $invoice] = DB::connection('pgsql')->transaction(function () use (
            $pcr,
            $tenant,
            $targetPlan,
            $actor,
            $liveConflicts,
            $customSubtotal,
            $finalSubtotal,
            $adminNotes,
            $request
        ): array {
            /** @var PlanChangeRequest $locked */
            $locked = PlanChangeRequest::query()->whereKey($pcr->id)->lockForUpdate()->firstOrFail();

            $invoice = $this->billingService->createInvoice([
                'tenant_id' => $tenant->id,
                'plan_id' => $targetPlan->id,
                'plan_change_request_id' => $locked->id,
                'invoice_purpose' => PlatformInvoice::PURPOSE_PLAN_CHANGE,
                'billing_cycle' => $locked->billing_cycle,
                'currency' => $targetPlan->currency ?: 'SAR',
                'tax_rate' => self::DEFAULT_TAX_RATE,
                'issue_date' => now()->toDateString(),
                'due_date' => now()->addDays(14)->toDateString(),
                'send_email' => false,
                'line_items' => [[
                    'description_ar' => "تغيير الاشتراك إلى {$targetPlan->name_ar} (".($locked->billing_cycle === 'yearly' ? 'سنوي' : 'شهري').')',
                    'description_en' => "Plan Change to {$targetPlan->name_en} (".ucfirst($locked->billing_cycle).')',
                    'quantity' => '1.0000',
                    'unit_price' => $finalSubtotal,
                ]],
                'notes_ar' => $adminNotes ?: "فاتورة تغيير الباقة — طلب رقم {$locked->request_number}.",
                'notes_en' => "Plan change invoice — Request {$locked->request_number}.",
            ], $actor, $request);

            $locked->forceFill([
                'status' => PlanChangeRequest::STATUS_APPROVED_AWAITING_PAYMENT,
                'quota_conflicts' => $liveConflicts,
                'custom_price_override' => $customSubtotal,
                'admin_notes' => $adminNotes,
                'platform_invoice_id' => $invoice->id,
                'reviewed_by' => $actor->id,
                'reviewed_at' => now(),
            ])->save();

            $this->auditLogger->record(
                event: 'platform.plan_change.approved',
                actor: $actor,
                auditable: $locked,
                newValues: [
                    'request_number' => $locked->request_number,
                    'custom_price_override' => $customSubtotal,
                    'platform_invoice_id' => $invoice->id,
                ],
                request: $request,
                tenantId: null,
            );

            return [$locked, $invoice];
        });

        $paymentUrl = $this->billingService->buildTenantPaymentUrl($invoice);
        $isZeroTotal = bccomp((string) $invoice->total, '0.0000', 4) <= 0;

        if ($activateImmediately || $isZeroTotal) {
            $invoice = $this->billingService->markInvoicePaid(
                invoice: $invoice,
                gatewayCode: (string) ($payload['payment_gateway_code'] ?? ($isZeroTotal ? 'zero_adjustment' : 'manual_admin')),
                reference: isset($payload['payment_reference']) && trim((string) $payload['payment_reference']) !== ''
                    ? trim((string) $payload['payment_reference'])
                    : (($isZeroTotal ? 'ZERO-' : 'ADMIN-').$updatedRequest->request_number),
                actor: $actor,
                request: $request,
                preserveExpiry: $isZeroTotal && $updatedRequest->change_type === PlanChangeRequest::TYPE_DOWNGRADE,
            );
        } else {
            $invoice = $this->billingService->sendInvoiceEmail($invoice, $actor, $request);
        }

        return [
            'request' => $updatedRequest->fresh(['tenant:id,name,slug,status', 'currentPlan:id,code,name_ar,name_en', 'requestedPlan:id,code,name_ar,name_en,price_monthly,price_yearly,currency', 'platformInvoice', 'reviewer:id,name,email']) ?? $updatedRequest,
            'invoice' => $invoice,
            'payment_url' => $paymentUrl,
        ];
    }

    /**
     * Super Admin rejects a pending plan change request with a reason and emails the tenant.
     */
    public function reject(
        PlanChangeRequest $pcr,
        SuperAdmin $actor,
        string $reason,
        ?string $adminNotes = null,
        ?Request $request = null
    ): PlanChangeRequest {
        if ($pcr->status !== PlanChangeRequest::STATUS_PENDING) {
            throw ValidationException::withMessages([
                'status' => ['Only pending plan change requests can be rejected.'],
            ]);
        }

        $pcr->loadMissing(['tenant', 'requestedPlan']);

        $pcr->forceFill([
            'status' => PlanChangeRequest::STATUS_REJECTED,
            'rejection_reason' => trim($reason),
            'admin_notes' => $adminNotes !== null ? trim($adminNotes) : $pcr->admin_notes,
            'reviewed_by' => $actor->id,
            'reviewed_at' => now(),
        ])->save();

        $this->auditLogger->record(
            event: 'platform.plan_change.rejected',
            actor: $actor,
            auditable: $pcr,
            newValues: [
                'request_number' => $pcr->request_number,
                'rejection_reason' => trim($reason),
            ],
            request: $request,
            tenantId: null,
        );

        if ($pcr->tenant !== null) {
            $recipient = $this->billingService->resolveTenantOwnerEmail($pcr->tenant);
            $provider = $this->mailService->applyRuntimeConfig();

            $mailable = new PlanChangeStatusMail(
                requestNumber: $pcr->request_number,
                tenantName: $pcr->tenant->name,
                planNameAr: $pcr->requestedPlan?->name_ar ?? 'الباقة المطلوبة',
                planNameEn: $pcr->requestedPlan?->name_en ?? 'Requested Plan',
                status: PlanChangeRequest::STATUS_REJECTED,
                reason: trim($reason),
            );

            Mail::to($recipient)->queue($mailable);

            $this->mailService->logDelivery(
                recipientEmail: $recipient,
                subject: $mailable->envelope()->subject ?? "Plan Change Rejected {$pcr->request_number}",
                templateKey: 'plan_change_status',
                status: EmailDeliveryLog::STATUS_QUEUED,
                tenantId: $pcr->tenant_id,
                provider: $provider,
                meta: [
                    'request_id' => $pcr->id,
                    'request_number' => $pcr->request_number,
                    'status' => PlanChangeRequest::STATUS_REJECTED,
                ],
            );
        }

        return $pcr->fresh(['tenant:id,name,slug,status', 'currentPlan:id,code,name_ar,name_en', 'requestedPlan:id,code,name_ar,name_en', 'reviewer:id,name,email']) ?? $pcr;
    }
}
