<?php

namespace App\Services\Platform;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\Rules\ValidTenantSlug;
use App\Mail\OnboardingReadyMail;
use App\Models\CheckoutSession;
use App\Models\EmailDeliveryLog;
use App\Models\PaymentGateway;
use App\Models\Plan;
use App\Models\PlatformInvoice;
use App\Models\PlatformSubscription;
use App\Models\SuperAdmin;
use App\Models\SuperAdminNotification;
use App\Models\Tenant;
use App\Models\TenantHandoffToken;
use App\Models\User;
use App\Services\Platform\Payments\PaymentGatewayManager;
use App\Services\Profile\SessionManagementService;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class SelfServeCheckoutService
{
    public const DEFAULT_VAT_RATE = '15.0000';

    public function __construct(
        private readonly PaymentGatewayManager $gatewayManager,
        private readonly TenantProvisioningService $provisioningService,
        private readonly PlatformBillingService $billingService,
        private readonly PlatformMailService $mailService,
        private readonly SuperAdminNotificationService $notifications,
        private readonly AuditLogger $auditLogger,
        private readonly SessionManagementService $sessionService,
    ) {}

    /**
     * Create or return an idempotent public checkout session with exact bcmath VAT totals.
     *
     * @param  array<string, mixed>  $payload
     * @return array{session: CheckoutSession, payment_instructions: array<string, mixed>, idempotent_replay: bool}
     */
    public function createSession(array $payload): array
    {
        $this->gatewayManager->ensureSeededGateways();

        $idempotencyKey = isset($payload['idempotency_key']) && trim((string) $payload['idempotency_key']) !== ''
            ? trim((string) $payload['idempotency_key'])
            : null;

        if ($idempotencyKey !== null) {
            /** @var CheckoutSession|null $existing */
            $existing = CheckoutSession::query()
                ->with('plan')
                ->where('idempotency_key', $idempotencyKey)
                ->first();

            if ($existing !== null) {
                $incomingEmail = isset($payload['payer_email']) && trim((string) $payload['payer_email']) !== ''
                    ? strtolower(trim((string) $payload['payer_email']))
                    : null;
                $planMatches = isset($payload['plan_id']) && $existing->plan_id === (string) $payload['plan_id'];
                $emailConflict = $existing->payer_email !== null
                    && $incomingEmail !== null
                    && $existing->payer_email !== $incomingEmail;

                if (! $planMatches || $emailConflict) {
                    throw new HttpResponseException(ApiResponse::error(
                        'Idempotency key conflict with an existing checkout session.',
                        409
                    ));
                }

                $gw = PaymentGateway::query()->where('code', $existing->gateway_code)->first();
                $instructions = $gw !== null
                    ? $this->gatewayManager->driver($gw->code)->initiatePayment($existing, $gw, $payload)
                    : [];

                return [
                    'session' => $existing,
                    'payment_instructions' => $instructions,
                    'idempotent_replay' => true,
                ];
            }
        }

        /** @var Plan|null $plan */
        $plan = Plan::query()
            ->where('id', $payload['plan_id'])
            ->where('is_active', true)
            ->where('is_public', true)
            ->first();

        if ($plan === null) {
            throw ValidationException::withMessages([
                'plan_id' => ['The selected plan is not available for public self-serve checkout.'],
            ]);
        }

        /** @var PaymentGateway $gateway */
        $gateway = PaymentGateway::query()
            ->where('code', (string) $payload['gateway_code'])
            ->where('is_enabled', true)
            ->first();

        if ($gateway === null) {
            throw ValidationException::withMessages([
                'gateway_code' => ['The selected payment gateway is not enabled.'],
            ]);
        }

        $cycle = (string) ($payload['billing_cycle'] ?? PlatformSubscription::CYCLE_MONTHLY);
        $subtotal = bcadd(
            (string) ($cycle === PlatformSubscription::CYCLE_YEARLY ? $plan->price_yearly : $plan->price_monthly),
            '0',
            4
        );
        $taxRate = self::DEFAULT_VAT_RATE;
        $taxAmount = bcmul($subtotal, bcdiv($taxRate, '100', 8), 4);
        $total = bcadd($subtotal, $taxAmount, 4);

        /** @var CheckoutSession $session */
        $session = CheckoutSession::query()->create([
            'session_token' => 'chk_'.Str::lower(Str::random(40)),
            'idempotency_key' => $idempotencyKey,
            'plan_id' => $plan->id,
            'billing_cycle' => $cycle,
            'gateway_code' => $gateway->code,
            'status' => CheckoutSession::STATUS_PENDING,
            'currency' => $plan->currency ?: 'SAR',
            'subtotal' => $subtotal,
            'tax_rate' => $taxRate,
            'tax_amount' => $taxAmount,
            'total' => $total,
            'payer_name' => isset($payload['payer_name']) ? trim((string) $payload['payer_name']) : null,
            'payer_email' => isset($payload['payer_email']) && trim((string) $payload['payer_email']) !== ''
                ? strtolower(trim((string) $payload['payer_email']))
                : null,
            'payer_phone' => isset($payload['payer_phone']) ? trim((string) $payload['payer_phone']) : null,
            'expires_at' => now()->addHours(24),
            'meta' => [
                'locale' => (string) ($payload['locale'] ?? 'ar'),
            ],
        ]);

        $driver = $this->gatewayManager->driver($gateway->code);
        $instructions = $driver->initiatePayment($session, $gateway, $payload);

        if (! empty($instructions['gateway_payment_id'])) {
            $session->forceFill(['gateway_payment_id' => (string) $instructions['gateway_payment_id']])->save();
        }

        return [
            'session' => $session->fresh(['plan']) ?? $session,
            'payment_instructions' => $instructions,
            'idempotent_replay' => false,
        ];
    }

    /**
     * Confirm payment through the configured gateway driver and issue a single-use onboarding token.
     *
     * @param  array<string, mixed>  $payload
     * @return array{session: CheckoutSession, onboarding_token: ?string, onboarding_url: ?string, paid: bool, message: string}
     */
    public function confirmPayment(CheckoutSession $session, array $payload = [], bool $sendOnboardingEmail = false): array
    {
        if ($session->status === CheckoutSession::STATUS_COMPLETED) {
            throw ValidationException::withMessages([
                'session' => ['This checkout session has already been completed.'],
            ]);
        }

        if ($session->status === CheckoutSession::STATUS_PAID) {
            throw ValidationException::withMessages([
                'session' => ['This checkout session has already been paid. Use the issued onboarding token to continue.'],
            ]);
        }

        if (
            $session->expires_at->isPast()
            && in_array($session->status, [CheckoutSession::STATUS_PENDING, CheckoutSession::STATUS_FAILED], true)
        ) {
            $session->forceFill(['status' => CheckoutSession::STATUS_EXPIRED])->save();
            throw ValidationException::withMessages([
                'session' => ['This checkout session has expired.'],
            ]);
        }

        /** @var PaymentGateway $gateway */
        $gateway = PaymentGateway::query()->where('code', $session->gateway_code)->firstOrFail();
        $driver = $this->gatewayManager->driver($gateway->code);

        if (! empty($payload['payer_name'])) {
            $session->payer_name = trim((string) $payload['payer_name']);
        }
        if (! empty($payload['payer_email'])) {
            $session->payer_email = strtolower(trim((string) $payload['payer_email']));
        }
        if (! empty($payload['payer_phone'])) {
            $session->payer_phone = trim((string) $payload['payer_phone']);
        }

        $verification = $driver->verifyCallback($session, $gateway, $payload);

        if (! $verification['paid']) {
            $session->forceFill([
                'status' => CheckoutSession::STATUS_FAILED,
                'gateway_payment_id' => $verification['gateway_payment_id'] ?? $session->gateway_payment_id,
                'meta' => array_merge($session->meta ?? [], ['last_failure' => $verification['message']]),
            ])->save();

            return [
                'session' => $session->fresh(['plan']) ?? $session,
                'onboarding_token' => null,
                'onboarding_url' => null,
                'paid' => false,
                'message' => (string) ($verification['message'] ?? 'Payment verification failed.'),
            ];
        }

        $plainOnboardingToken = 'onb_'.bin2hex(random_bytes(24));
        $onboardingExpiresAt = now()->addHours(24);
        $onboardingUrl = $this->buildOnboardingUrl($plainOnboardingToken);

        $session->forceFill([
            'status' => CheckoutSession::STATUS_PAID,
            'gateway_payment_id' => $verification['gateway_payment_id'] ?? $session->gateway_payment_id,
            'onboarding_token_hash' => hash('sha256', $plainOnboardingToken),
            'onboarding_expires_at' => $onboardingExpiresAt,
        ])->save();

        if ($sendOnboardingEmail && ! empty($session->payer_email)) {
            $session->loadMissing('plan');
            $this->queueOnboardingReadyMail($session, $plainOnboardingToken, $onboardingUrl, $onboardingExpiresAt);
        }

        return [
            'session' => $session->fresh(['plan']) ?? $session,
            'onboarding_token' => $plainOnboardingToken,
            'onboarding_url' => $onboardingUrl,
            'paid' => true,
            'message' => (string) ($verification['message'] ?? 'Payment confirmed.'),
        ];
    }

    /**
     * Store a bank transfer receipt privately and alert Super Admins for manual review.
     *
     * @param  array<string, mixed>  $payer
     */
    public function uploadBankReceipt(CheckoutSession $session, UploadedFile $file, array $payer): CheckoutSession
    {
        if ($session->gateway_code !== PaymentGateway::CODE_BANK_TRANSFER) {
            throw ValidationException::withMessages([
                'gateway_code' => ['Receipt uploads are only allowed for direct bank transfer checkout sessions.'],
            ]);
        }

        if (in_array($session->status, [CheckoutSession::STATUS_COMPLETED, CheckoutSession::STATUS_PAID], true)) {
            throw ValidationException::withMessages([
                'session' => ['This checkout session is already paid or completed.'],
            ]);
        }

        $ext = strtolower($file->getClientOriginalExtension() ?: $file->guessExtension() ?: 'bin');
        $relativePath = sprintf(
            'platform/bank-receipts/%s/%s/%s.%s',
            now()->format('Y'),
            now()->format('m'),
            Str::uuid7()->toString(),
            $ext
        );

        Storage::disk('local_private')->put($relativePath, (string) file_get_contents($file->getRealPath()));

        $session->forceFill([
            'status' => CheckoutSession::STATUS_AWAITING_BANK_APPROVAL,
            'payer_name' => trim((string) ($payer['payer_name'] ?? $session->payer_name ?? '')),
            'payer_email' => strtolower(trim((string) ($payer['payer_email'] ?? $session->payer_email ?? ''))),
            'payer_phone' => isset($payer['payer_phone']) ? trim((string) $payer['payer_phone']) : $session->payer_phone,
            'bank_receipt_path' => $relativePath,
            'bank_receipt_original_name' => $file->getClientOriginalName(),
            'bank_rejection_reason' => null,
        ])->save();

        $session->loadMissing('plan');

        $this->notifications->notifyAllAdmins(
            type: SuperAdminNotification::TYPE_BANK_TRANSFER_PENDING,
            titleAr: 'إيصال تحويل بنكي جديد بانتظار المراجعة',
            titleEn: 'New Bank Transfer Receipt Pending Approval',
            bodyAr: sprintf('رفع %s إيصال تحويل بمبلغ %s %s لباقة %s.', $session->payer_name ?: $session->payer_email, number_format((float) $session->total, 2), $session->currency, $session->plan?->name_ar ?? ''),
            bodyEn: sprintf('%s uploaded a bank transfer receipt of %s %s for %s.', $session->payer_name ?: $session->payer_email, number_format((float) $session->total, 2), $session->currency, $session->plan?->name_en ?? ''),
            actionUrl: '/subscriptions?tab=bank_transfers',
            data: ['checkout_session_id' => $session->id, 'session_token' => $session->session_token],
        );

        return $session->fresh(['plan']) ?? $session;
    }

    /**
     * Super Admin approves a bank transfer, issues a single-use onboarding token, and emails the link.
     *
     * @return array{session: CheckoutSession, emailed_to: string}
     */
    public function approveBankTransfer(
        CheckoutSession $session,
        SuperAdmin $actor,
        ?Request $request = null
    ): array {
        if ($session->status !== CheckoutSession::STATUS_AWAITING_BANK_APPROVAL) {
            throw ValidationException::withMessages([
                'status' => ['Only checkout sessions awaiting bank approval can be approved.'],
            ]);
        }

        if (empty($session->payer_email)) {
            throw ValidationException::withMessages([
                'payer_email' => ['Payer email is required before sending the onboarding link.'],
            ]);
        }

        $session->loadMissing('plan');
        $plainOnboardingToken = 'onb_'.bin2hex(random_bytes(24));
        $expiresAt = now()->addHours(48);
        $onboardingUrl = $this->buildOnboardingUrl($plainOnboardingToken);

        $session->forceFill([
            'status' => CheckoutSession::STATUS_PAID,
            'bank_reviewed_by' => $actor->id,
            'bank_reviewed_at' => now(),
            'bank_rejection_reason' => null,
            'gateway_payment_id' => $session->gateway_payment_id ?: 'BANK-'.now()->format('YmdHis'),
            'onboarding_token_hash' => hash('sha256', $plainOnboardingToken),
            'onboarding_expires_at' => $expiresAt,
        ])->save();

        $this->queueOnboardingReadyMail($session, $plainOnboardingToken, $onboardingUrl, $expiresAt);

        $this->auditLogger->record(
            event: 'platform.checkout.bank_approved',
            actor: $actor,
            auditable: $session,
            newValues: [
                'session_token' => $session->session_token,
                'payer_email' => $session->payer_email,
                'total' => (string) $session->total,
            ],
            request: $request,
            tenantId: null,
        );

        return [
            'session' => $session->fresh(['plan', 'reviewer:id,name,email']) ?? $session,
            'emailed_to' => $session->payer_email,
        ];
    }

    public function rejectBankTransfer(
        CheckoutSession $session,
        SuperAdmin $actor,
        string $reason,
        ?Request $request = null
    ): CheckoutSession {
        if ($session->status !== CheckoutSession::STATUS_AWAITING_BANK_APPROVAL) {
            throw ValidationException::withMessages([
                'status' => ['Only checkout sessions awaiting bank approval can be rejected.'],
            ]);
        }

        $session->forceFill([
            'status' => CheckoutSession::STATUS_FAILED,
            'bank_reviewed_by' => $actor->id,
            'bank_reviewed_at' => now(),
            'bank_rejection_reason' => trim($reason),
        ])->save();

        $this->auditLogger->record(
            event: 'platform.checkout.bank_rejected',
            actor: $actor,
            auditable: $session,
            newValues: [
                'session_token' => $session->session_token,
                'reason' => trim($reason),
            ],
            request: $request,
            tenantId: null,
        );

        return $session->fresh(['plan', 'reviewer:id,name,email']) ?? $session;
    }

    /**
     * Check whether a requested company subdomain slug is valid, unreserved, and available.
     *
     * @return array{slug: string, available: bool, reason: ?string}
     */
    public function checkSlugAvailability(string $rawSlug): array
    {
        $normalized = strtolower(trim($rawSlug));

        if (! ValidTenantSlug::isValidFormat($normalized)) {
            return ['slug' => $normalized, 'available' => false, 'reason' => 'invalid_format'];
        }

        if (ValidTenantSlug::isReserved($normalized)) {
            return ['slug' => $normalized, 'available' => false, 'reason' => 'reserved'];
        }

        if (Tenant::withTrashed()->where('slug', $normalized)->exists()) {
            return ['slug' => $normalized, 'available' => false, 'reason' => 'taken'];
        }

        return ['slug' => $normalized, 'available' => true, 'reason' => null];
    }

    /**
     * Atomically consume a paid onboarding token, provision tenant + subscription + paid invoice,
     * queue the invoice email, burn the onboarding token, and issue a 2-minute one-time handoff token.
     *
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    public function completeOnboarding(array $payload, ?Request $request = null): array
    {
        $plainToken = trim((string) ($payload['onboarding_token'] ?? ''));
        $tokenHash = hash('sha256', $plainToken);

        $slugCheck = $this->checkSlugAvailability((string) ($payload['slug'] ?? ''));
        if (! $slugCheck['available']) {
            throw ValidationException::withMessages([
                'slug' => ["The chosen subdomain slug is unavailable ({$slugCheck['reason']})."],
            ]);
        }

        $result = DB::connection('pgsql')->transaction(function () use ($tokenHash, $payload, $slugCheck, $request): array {
            /** @var CheckoutSession|null $session */
            $session = CheckoutSession::query()
                ->where('onboarding_token_hash', $tokenHash)
                ->lockForUpdate()
                ->first();

            if ($session === null || $session->status !== CheckoutSession::STATUS_PAID || $session->provisioned_tenant_id !== null) {
                throw ValidationException::withMessages([
                    'onboarding_token' => ['This onboarding link is invalid or has already been used.'],
                ]);
            }

            if ($session->onboarding_expires_at !== null && $session->onboarding_expires_at->isPast()) {
                $session->forceFill(['status' => CheckoutSession::STATUS_EXPIRED])->save();
                throw ValidationException::withMessages([
                    'onboarding_token' => ['This onboarding link has expired.'],
                ]);
            }

            /** @var Plan $plan */
            $plan = Plan::query()->findOrFail($session->plan_id);
            $startsAt = now();
            $endsAt = $session->billing_cycle === PlatformSubscription::CYCLE_YEARLY
                ? $startsAt->copy()->addYear()
                : $startsAt->copy()->addMonth();

            $provisioned = $this->provisioningService->provision([
                'name' => trim((string) $payload['company_name']),
                'slug' => $slugCheck['slug'],
                'plan_id' => $plan->id,
                'status' => Tenant::STATUS_ACTIVE,
                'subscription_ends_at' => $endsAt,
                'locale' => (string) ($payload['locale'] ?? 'ar'),
                'currency' => (string) ($payload['currency'] ?? $plan->currency ?? 'SAR'),
                'timezone' => (string) ($payload['timezone'] ?? 'Asia/Riyadh'),
                'coa_template' => $payload['industry_template'] ?? $payload['coa_template'] ?? null,
                'settings' => [
                    'name_ar' => trim((string) ($payload['company_name_ar'] ?? $payload['company_name'])),
                    'name_en' => trim((string) ($payload['company_name_en'] ?? $payload['company_name'])),
                    'vat_number' => $payload['vat_number'] ?? null,
                    'cr_number' => $payload['cr_number'] ?? null,
                    'vat_rate' => '15.0000',
                    'hijri_enabled' => true,
                ],
                'admin_name' => trim((string) $payload['admin_name']),
                'admin_email' => strtolower(trim((string) $payload['admin_email'])),
                'admin_password' => (string) $payload['admin_password'],
            ], null, $request);

            /** @var Tenant $tenant */
            $tenant = $provisioned['tenant'];
            /** @var User $adminUser */
            $adminUser = $provisioned['admin_user'];

            $subscription = $this->billingService->createSubscription([
                'tenant_id' => $tenant->id,
                'plan_id' => $plan->id,
                'billing_cycle' => $session->billing_cycle,
                'status' => PlatformSubscription::STATUS_ACTIVE,
                'price_amount' => (string) $session->subtotal,
                'currency' => $session->currency,
                'starts_at' => $startsAt->toIso8601String(),
                'ends_at' => $endsAt->toIso8601String(),
                'auto_renew' => true,
                'notes' => "Self-serve checkout session {$session->session_token}",
            ], null, $request);

            $invoice = $this->billingService->createInvoice([
                'tenant_id' => $tenant->id,
                'subscription_id' => $subscription->id,
                'plan_id' => $plan->id,
                'billing_cycle' => $session->billing_cycle,
                'status' => PlatformInvoice::STATUS_PAID,
                'paid_at' => now()->toIso8601String(),
                'currency' => $session->currency,
                'tax_rate' => (string) $session->tax_rate,
                'recipient_email' => $adminUser->email,
                'payment_gateway_code' => $session->gateway_code,
                'payment_reference' => $session->gateway_payment_id ?: $session->session_token,
                'line_items' => [[
                    'description_ar' => "اشتراك {$plan->name_ar} (".($session->billing_cycle === 'yearly' ? 'سنوي' : 'شهري').')',
                    'description_en' => "{$plan->name_en} Subscription (".ucfirst($session->billing_cycle).')',
                    'quantity' => '1.0000',
                    'unit_price' => (string) $session->subtotal,
                ]],
                'send_email' => true,
            ], null, $request);

            // Burn onboarding token so it cannot be reused
            $session->forceFill([
                'status' => CheckoutSession::STATUS_COMPLETED,
                'onboarding_token_hash' => null,
                'provisioned_tenant_id' => $tenant->id,
                'platform_invoice_id' => $invoice->id,
            ])->save();

            // Issue one-time 2-minute handoff token for immediate auto-login into apps/tenant
            $plainHandoffToken = 'hnd_'.bin2hex(random_bytes(24));
            TenantHandoffToken::query()->create([
                'tenant_id' => $tenant->id,
                'user_id' => $adminUser->id,
                'token_hash' => hash('sha256', $plainHandoffToken),
                'expires_at' => now()->addMinutes(2),
            ]);

            $this->notifications->notifyAllAdmins(
                type: SuperAdminNotification::TYPE_NEW_SUBSCRIPTION,
                titleAr: "اشتراك وتأسيس شركة جديدة: {$tenant->name}",
                titleEn: "New Self-Serve Tenant Subscription: {$tenant->name}",
                bodyAr: sprintf('انضمت شركة %s (%s) على باقة %s بمبلغ %s %s.', $tenant->name, $tenant->slug, $plan->name_ar, number_format((float) $invoice->total, 2), $invoice->currency),
                bodyEn: sprintf('%s (%s) subscribed to %s (%s %s).', $tenant->name, $tenant->slug, $plan->name_en, number_format((float) $invoice->total, 2), $invoice->currency),
                actionUrl: '/tenants',
                data: ['tenant_id' => $tenant->id, 'invoice_id' => $invoice->id, 'invoice_number' => $invoice->invoice_number],
            );

            $portalUrl = $this->buildTenantPortalUrl($tenant->slug);
            $handoffUrl = sprintf('%s/auth/handoff?token=%s&tenant=%s', rtrim($portalUrl, '/'), urlencode($plainHandoffToken), urlencode($tenant->slug));

            return [
                'tenant' => [
                    'id' => $tenant->id,
                    'name' => $tenant->name,
                    'slug' => $tenant->slug,
                    'status' => $tenant->status,
                ],
                'tenant_slug' => $tenant->slug,
                'portal_url' => $portalUrl,
                'handoff_url' => $handoffUrl,
                'handoff_token' => $plainHandoffToken,
                'invoice_number' => $invoice->invoice_number,
                'invoice_id' => $invoice->id,
                'subscription_id' => $subscription->id,
            ];
        });

        return $result;
    }

    /**
     * Exchange a one-time short-lived handoff token for a real Sanctum Bearer token on the target tenant.
     *
     * @return array<string, mixed>
     */
    public function exchangeHandoffToken(string $plainToken, Tenant $tenant, ?Request $request = null): array
    {
        $tokenHash = hash('sha256', trim($plainToken));

        return DB::connection('pgsql')->transaction(function () use ($tokenHash, $tenant, $request): array {
            /** @var TenantHandoffToken|null $handoff */
            $handoff = TenantHandoffToken::query()
                ->where('token_hash', $tokenHash)
                ->lockForUpdate()
                ->first();

            if (
                $handoff === null
                || $handoff->tenant_id !== $tenant->id
                || $handoff->used_at !== null
                || $handoff->expires_at->isPast()
            ) {
                throw ValidationException::withMessages([
                    'token' => ['This instant login link is invalid, expired, or has already been used.'],
                ]);
            }

            // Burn token atomically before issuing Sanctum token
            $handoff->forceFill(['used_at' => now()])->save();

            /** @var User|null $user */
            $user = User::query()->find($handoff->user_id);
            if ($user === null || ! $user->is_active) {
                throw ValidationException::withMessages([
                    'token' => ['Target company user account is unavailable.'],
                ]);
            }

            $plainTextToken = $this->sessionService->issueToken(
                $user,
                'tenant-onboarding-handoff',
                ['guard:tenant', 'tenant:'.$tenant->id],
                $request
            )->plainTextToken;

            $this->auditLogger->record(
                event: 'tenant.auth.handoff_login',
                actor: $user,
                auditable: $user,
                request: $request,
                tenantId: $tenant->id,
            );

            return [
                'token_type' => 'Bearer',
                'token' => $plainTextToken,
                'tenant' => [
                    'id' => $tenant->id,
                    'name' => $tenant->name,
                    'slug' => $tenant->slug,
                    'status' => $tenant->status,
                    'locale' => $tenant->locale,
                    'currency' => $tenant->currency,
                    'timezone' => $tenant->timezone,
                ],
                'user' => [
                    'id' => $user->id,
                    'tenant_id' => $user->tenant_id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'locale' => $user->locale,
                    'is_active' => $user->is_active,
                    'email_verified_at' => $user->email_verified_at?->toIso8601String(),
                ],
            ];
        });
    }

    private function queueOnboardingReadyMail(
        CheckoutSession $session,
        string $plainOnboardingToken,
        string $onboardingUrl,
        \DateTimeInterface $expiresAt
    ): void {
        if (empty($session->payer_email)) {
            return;
        }

        $provider = $this->mailService->applyRuntimeConfig();

        $mailable = new OnboardingReadyMail(
            payerName: $session->payer_name ?: 'عميلنا العزيز',
            planNameAr: $session->plan?->name_ar ?? 'باقة المنصة',
            planNameEn: $session->plan?->name_en ?? 'Platform Plan',
            onboardingUrl: $onboardingUrl,
            onboardingToken: $plainOnboardingToken,
            total: (string) $session->total,
            currency: $session->currency,
            expiresAtIso: $expiresAt->format(\DateTimeInterface::ATOM),
        );

        Mail::to($session->payer_email)->queue($mailable);

        $this->mailService->logDelivery(
            recipientEmail: $session->payer_email,
            subject: $mailable->envelope()->subject ?? 'Onboarding Ready',
            templateKey: 'onboarding_ready',
            status: EmailDeliveryLog::STATUS_QUEUED,
            provider: $provider,
            meta: ['checkout_session_id' => $session->id],
        );
    }

    private function buildOnboardingUrl(string $plainToken): string
    {
        $webBase = rtrim((string) config('app.web_url', 'http://localhost:3000'), '/');

        return "{$webBase}/onboarding?token=".urlencode($plainToken);
    }

    private function buildTenantPortalUrl(string $slug): string
    {
        if (! app()->environment('production')) {
            return rtrim((string) config('app.tenant_portal_url', 'http://localhost:5175'), '/');
        }

        $configured = trim((string) config('app.tenant_portal_url', ''));
        if ($configured !== '' && str_contains($configured, '{slug}')) {
            return rtrim(str_replace('{slug}', $slug, $configured), '/');
        }

        $baseDomain = (string) config('tenancy.base_domain', 'domain.com');

        return sprintf('https://%s.%s', $slug, $baseDomain);
    }
}
