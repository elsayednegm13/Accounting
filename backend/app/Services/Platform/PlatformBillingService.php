<?php

namespace App\Services\Platform;

use App\Core\Audit\AuditLogger;
use App\Core\Tenancy\TenantCacheService;
use App\Core\Tenancy\TenantContext;
use App\Mail\PlatformInvoiceMail;
use App\Mail\PlatformPaymentReceiptMail;
use App\Models\CheckoutSession;
use App\Models\EmailDeliveryLog;
use App\Models\PaymentGateway;
use App\Models\Plan;
use App\Models\PlanChangeRequest;
use App\Models\PlatformInvoice;
use App\Models\PlatformSetting;
use App\Models\PlatformSubscription;
use App\Models\SuperAdmin;
use App\Models\SuperAdminNotification;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Auth\UnifiedTenantAuthService;
use App\Services\Operations\ZatcaQrService;
use App\Services\Platform\Payments\PaymentGatewayManager;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;

class PlatformBillingService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly TenantCacheService $tenantCache,
        private readonly PlatformCacheService $platformCache,
        private readonly ZatcaQrService $zatcaQr,
        private readonly PlatformMailService $mailService,
        private readonly SuperAdminNotificationService $notifications,
        private readonly PaymentGatewayManager $gatewayManager,
        private readonly AuditLogger $auditLogger,
        private readonly PlatformSubscriptionService $subscriptionService,
        private readonly PlatformInvoiceBankReviewService $bankReviewService,
    ) {}

    public function generateInvoiceNumber(): string
    {
        $row = DB::connection('pgsql')->selectOne("SELECT nextval('platform_invoice_number_seq') AS seq");
        $seq = (int) ($row->seq ?? 1);

        return sprintf('PINV-%s-%04d', now()->format('Y'), $seq);
    }

    /**
     * Build the canonical direct tenant payment URL embedded in invoice & reminder emails.
     */
    public function buildTenantPaymentUrl(PlatformInvoice $invoice): string
    {
        $invoice->loadMissing('tenant:id,slug');
        $slug = strtolower(trim((string) ($invoice->tenant?->slug ?? '')));
        $baseDomain = strtolower(trim((string) config('tenancy.base_domain', 'localhost')));
        $configuredPortal = trim((string) config('app.tenant_portal_url', 'http://localhost:5175'));

        if (app()->environment('production') && $baseDomain !== '' && $baseDomain !== 'localhost' && $slug !== '') {
            $portalBase = "https://{$slug}.{$baseDomain}";
        } elseif (str_contains($configuredPortal, '{slug}') && $slug !== '') {
            $portalBase = str_replace('{slug}', $slug, $configuredPortal);
        } else {
            $portalBase = rtrim($configuredPortal !== '' ? $configuredPortal : 'http://localhost:5175', '/');
        }

        $query = $slug !== '' ? '?tenant='.urlencode($slug) : '';

        return rtrim($portalBase, '/')."/billing/pay/{$invoice->id}{$query}";
    }

    /**
     * Delegate subscription creation to PlatformSubscriptionService.
     *
     * @param  array<string, mixed>  $data
     */
    public function createSubscription(array $data, ?SuperAdmin $actor = null, ?Request $request = null): PlatformSubscription
    {
        return $this->subscriptionService->createSubscription($data, $actor, $request);
    }

    /**
     * Delegate subscription update to PlatformSubscriptionService.
     *
     * @param  array<string, mixed>  $data
     */
    public function updateSubscription(
        PlatformSubscription $subscription,
        array $data,
        SuperAdmin $actor,
        ?Request $request = null
    ): PlatformSubscription {
        return $this->subscriptionService->updateSubscription($subscription, $data, $actor, $request);
    }

    /**
     * Issue a new platform tax invoice with exact bcmath NUMERIC(18,4) math and ZATCA TLV QR.
     *
     * @param  array<string, mixed>  $data
     */
    public function createInvoice(array $data, ?SuperAdmin $actor = null, ?Request $request = null): PlatformInvoice
    {
        $sendEmail = (bool) ($data['send_email'] ?? false);

        /** @var PlatformInvoice $invoice */
        $invoice = DB::connection('pgsql')->transaction(function () use ($data, $actor, $request): PlatformInvoice {
            /** @var Tenant $tenant */
            $tenant = Tenant::query()->findOrFail($data['tenant_id']);

            /** @var Plan|null $plan */
            $plan = ! empty($data['plan_id'])
                ? Plan::query()->find($data['plan_id'])
                : ($tenant->plan_id ? Plan::query()->find($tenant->plan_id) : null);

            $subscriptionId = $data['subscription_id'] ?? null;
            $billingCycle = (string) ($data['billing_cycle'] ?? PlatformSubscription::CYCLE_MONTHLY);
            $invoicePurpose = (string) ($data['invoice_purpose'] ?? PlatformInvoice::PURPOSE_SUBSCRIPTION);
            $planChangeRequestId = $data['plan_change_request_id'] ?? null;
            $taxRate = $this->normalizeDecimal($data['tax_rate'] ?? '15.0000');
            $currency = strtoupper(trim((string) ($data['currency'] ?? $plan?->currency ?? $tenant->currency ?? 'SAR')));

            $rawItems = is_array($data['line_items'] ?? null) ? $data['line_items'] : [];
            if ($rawItems === [] && $plan !== null) {
                $unitPrice = $billingCycle === PlatformSubscription::CYCLE_YEARLY
                    ? (string) $plan->price_yearly
                    : (string) $plan->price_monthly;
                $rawItems = [[
                    'description_ar' => "اشتراك {$plan->name_ar} (".($billingCycle === 'yearly' ? 'سنوي' : 'شهري').')',
                    'description_en' => "{$plan->name_en} Subscription (".ucfirst($billingCycle).')',
                    'quantity' => '1.0000',
                    'unit_price' => $unitPrice,
                ]];
            }

            if ($rawItems === []) {
                throw ValidationException::withMessages([
                    'line_items' => ['At least one line item or a valid plan is required to issue an invoice.'],
                ]);
            }

            $normalizedLines = [];
            $subtotal = '0.0000';
            foreach ($rawItems as $line) {
                $qty = $this->normalizeDecimal($line['quantity'] ?? '1');
                $unitPrice = $this->normalizeDecimal($line['unit_price'] ?? '0');
                $lineSubtotal = bcmul($qty, $unitPrice, 4);
                $subtotal = bcadd($subtotal, $lineSubtotal, 4);

                $normalizedLines[] = [
                    'description_ar' => trim((string) ($line['description_ar'] ?? $line['description'] ?? 'بند اشتراك')),
                    'description_en' => trim((string) ($line['description_en'] ?? $line['description'] ?? 'Subscription Item')),
                    'quantity' => $qty,
                    'unit_price' => $unitPrice,
                    'subtotal' => $lineSubtotal,
                    'total' => $lineSubtotal,
                ];
            }

            $taxAmount = bcmul($subtotal, bcdiv($taxRate, '100', 8), 4);
            $total = bcadd($subtotal, $taxAmount, 4);

            $issueDate = isset($data['issue_date']) ? now()->parse((string) $data['issue_date'])->toDateString() : now()->toDateString();
            $dueDate = isset($data['due_date']) ? now()->parse((string) $data['due_date'])->toDateString() : now()->addDays(14)->toDateString();

            $recipientEmail = isset($data['recipient_email']) && trim((string) $data['recipient_email']) !== ''
                ? strtolower(trim((string) $data['recipient_email']))
                : $this->resolveTenantOwnerEmail($tenant);

            $status = (string) ($data['status'] ?? PlatformInvoice::STATUS_ISSUED);
            $paidAt = $status === PlatformInvoice::STATUS_PAID
                ? (isset($data['paid_at']) ? now()->parse((string) $data['paid_at']) : now())
                : null;

            $qrTlv = $this->buildPlatformZatcaQr($total, $taxAmount);

            /** @var PlatformInvoice $created */
            $created = PlatformInvoice::query()->create([
                'invoice_number' => $this->generateInvoiceNumber(),
                'tenant_id' => $tenant->id,
                'subscription_id' => $subscriptionId,
                'plan_id' => $plan?->id,
                'plan_change_request_id' => $planChangeRequestId,
                'status' => $status,
                'invoice_purpose' => $invoicePurpose,
                'billing_cycle' => $billingCycle,
                'issue_date' => $issueDate,
                'due_date' => $dueDate,
                'paid_at' => $paidAt,
                'currency' => $currency,
                'subtotal' => $subtotal,
                'tax_rate' => $taxRate,
                'tax_amount' => $taxAmount,
                'total' => $total,
                'recipient_email' => $recipientEmail,
                'payment_gateway_code' => $data['payment_gateway_code'] ?? null,
                'payment_reference' => $data['payment_reference'] ?? null,
                'line_items' => $normalizedLines,
                'notes_ar' => $data['notes_ar'] ?? 'شكراً لاختياركم منصتنا السحابية.',
                'notes_en' => $data['notes_en'] ?? 'Thank you for choosing our cloud platform.',
                'zatca_qr_tlv' => $qrTlv,
                'created_by' => $actor?->id,
            ]);

            $this->auditLogger->record(
                event: 'platform.invoice.created',
                actor: $actor,
                auditable: $created,
                newValues: [
                    'invoice_number' => $created->invoice_number,
                    'tenant_id' => $tenant->id,
                    'invoice_purpose' => $invoicePurpose,
                    'billing_cycle' => $billingCycle,
                    'status' => $created->status,
                    'subtotal' => $subtotal,
                    'tax_amount' => $taxAmount,
                    'total' => $total,
                    'recipient_email' => $recipientEmail,
                ],
                request: $request,
                tenantId: null,
            );

            return $created;
        });

        if ($sendEmail) {
            $invoice = $this->sendInvoiceEmail($invoice, $actor, $request);
        }

        return $invoice->fresh(['tenant:id,name,slug,status,settings', 'plan:id,code,name_ar,name_en', 'subscription', 'planChangeRequest']) ?? $invoice;
    }

    /**
     * Queue the subscription invoice email (with direct payment link) to the tenant's registered email.
     */
    public function sendInvoiceEmail(
        PlatformInvoice $invoice,
        ?SuperAdmin $actor = null,
        ?Request $request = null,
        ?string $overrideEmail = null
    ): PlatformInvoice {
        $invoice->loadMissing(['tenant', 'plan']);
        $recipient = $overrideEmail !== null && trim($overrideEmail) !== ''
            ? strtolower(trim($overrideEmail))
            : $invoice->recipient_email;

        $provider = $this->mailService->applyRuntimeConfig();
        $paymentUrl = $this->buildTenantPaymentUrl($invoice);

        $pdfBase64 = null;
        if (! app()->environment('testing')) {
            try {
                $pdfBytes = app(PlatformInvoicePdfService::class)->generatePdf($invoice);
                $pdfBase64 = base64_encode($pdfBytes);
            } catch (\Throwable) {
                $pdfBase64 = null;
            }
        }

        $mailable = new PlatformInvoiceMail(
            invoiceId: $invoice->id,
            invoiceNumber: $invoice->invoice_number,
            tenantName: $invoice->tenant?->name ?? 'Company',
            issueDate: $invoice->issue_date ? $invoice->issue_date->format('Y-m-d') : now()->format('Y-m-d'),
            dueDate: $invoice->due_date ? $invoice->due_date->format('Y-m-d') : now()->format('Y-m-d'),
            status: $invoice->status,
            currency: $invoice->currency,
            subtotal: (string) $invoice->subtotal,
            taxRate: (string) $invoice->tax_rate,
            taxAmount: (string) $invoice->tax_amount,
            total: (string) $invoice->total,
            lineItems: is_array($invoice->line_items) ? $invoice->line_items : [],
            pdfBase64: $pdfBase64,
            notesAr: $invoice->notes_ar,
            notesEn: $invoice->notes_en,
            paymentUrl: $paymentUrl,
        );

        Mail::to($recipient)->queue($mailable);

        $invoice->forceFill([
            'recipient_email' => $recipient,
            'last_emailed_at' => now(),
        ])->save();

        $this->mailService->logDelivery(
            recipientEmail: $recipient,
            subject: $mailable->envelope()->subject ?? "Platform Invoice {$invoice->invoice_number}",
            templateKey: 'platform_invoice',
            status: EmailDeliveryLog::STATUS_QUEUED,
            tenantId: $invoice->tenant_id,
            provider: $provider,
            meta: [
                'invoice_id' => $invoice->id,
                'invoice_number' => $invoice->invoice_number,
                'total' => (string) $invoice->total,
                'currency' => $invoice->currency,
                'payment_url' => $paymentUrl,
            ],
        );

        $this->auditLogger->record(
            event: 'platform.invoice.emailed',
            actor: $actor,
            auditable: $invoice,
            newValues: [
                'invoice_number' => $invoice->invoice_number,
                'recipient_email' => $recipient,
                'payment_url' => $paymentUrl,
            ],
            request: $request,
            tenantId: null,
        );

        return $invoice->fresh(['tenant:id,name,slug,status,settings', 'plan:id,code,name_ar,name_en', 'subscription', 'planChangeRequest']) ?? $invoice;
    }

    /**
     * Atomically mark a platform invoice as paid (with row locking and strict idempotency),
     * extending subscription duration, applying linked plan changes & reconciling overrides,
     * reactivating suspended/trial tenants, invalidating Redis caches, notifying Super Admins,
     * and queueing the payment receipt email.
     */
    public function markInvoicePaid(
        PlatformInvoice $invoice,
        string $gatewayCode,
        ?string $reference = null,
        ?SuperAdmin $actor = null,
        ?Request $request = null,
        ?string $idempotencyKey = null,
        ?User $tenantActor = null,
        bool $preserveExpiry = false
    ): PlatformInvoice {
        $receiptContext = null;

        /** @var PlatformInvoice $paidInvoice */
        $paidInvoice = DB::connection('pgsql')->transaction(function () use (
            $invoice,
            $gatewayCode,
            $reference,
            $actor,
            $request,
            $idempotencyKey,
            $tenantActor,
            $preserveExpiry,
            &$receiptContext
        ): PlatformInvoice {
            /** @var PlatformInvoice $locked */
            $locked = PlatformInvoice::query()
                ->whereKey($invoice->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->status === PlatformInvoice::STATUS_VOID) {
                throw ValidationException::withMessages([
                    'status' => ['Cannot mark a voided invoice as paid.'],
                ]);
            }

            if ($locked->status === PlatformInvoice::STATUS_PAID) {
                return $locked;
            }

            $paidAt = now();
            $invoiceUpdates = [
                'status' => PlatformInvoice::STATUS_PAID,
                'paid_at' => $paidAt,
                'payment_gateway_code' => $gatewayCode,
                'payment_reference' => $reference,
            ];

            if ($idempotencyKey !== null && trim($idempotencyKey) !== '') {
                $invoiceUpdates['payment_idempotency_key'] = trim($idempotencyKey);
            }

            if ($locked->bank_transfer_status === PlatformInvoice::BANK_PENDING_REVIEW) {
                $invoiceUpdates['bank_transfer_status'] = PlatformInvoice::BANK_APPROVED;
                $invoiceUpdates['bank_rejection_reason'] = null;
                $invoiceUpdates['bank_reviewed_by'] = $actor?->id;
                $invoiceUpdates['bank_reviewed_at'] = $paidAt;
            }

            $locked->forceFill($invoiceUpdates)->save();

            /** @var Tenant|null $tenant */
            $tenant = Tenant::query()->whereKey($locked->tenant_id)->lockForUpdate()->first();
            /** @var PlatformSubscription|null $sub */
            $sub = $locked->subscription_id !== null
                ? PlatformSubscription::query()->whereKey($locked->subscription_id)->lockForUpdate()->first()
                : ($tenant !== null
                    ? PlatformSubscription::query()
                        ->where('tenant_id', $tenant->id)
                        ->orderByDesc('created_at')
                        ->lockForUpdate()
                        ->first()
                    : null);

            $cycle = $locked->billing_cycle ?: ($sub?->billing_cycle ?: PlatformSubscription::CYCLE_MONTHLY);

            // Preserve all remaining paid days: extend from max(now(), current subscription_ends_at)
            // When $preserveExpiry is true (e.g., $0 downgrade), retain current future expiry without free extension.
            $currentEndsAt = $tenant?->subscription_ends_at ?? $sub?->ends_at;
            $extensionBase = ($currentEndsAt !== null && $currentEndsAt->isFuture())
                ? $currentEndsAt->copy()
                : $paidAt->copy();
            $newEndsAt = ($preserveExpiry && $currentEndsAt !== null && $currentEndsAt->isFuture())
                ? $currentEndsAt->copy()
                : ($cycle === PlatformSubscription::CYCLE_YEARLY
                    ? $extensionBase->copy()->addYear()
                    : $extensionBase->copy()->addMonth());

            $activePlan = null;

            if ($locked->plan_change_request_id !== null) {
                /** @var PlanChangeRequest|null $pcr */
                $pcr = PlanChangeRequest::query()
                    ->whereKey($locked->plan_change_request_id)
                    ->lockForUpdate()
                    ->first();

                if ($pcr !== null) {
                    /** @var Plan|null $targetPlan */
                    $targetPlan = Plan::query()->find($pcr->requested_plan_id);
                    $activePlan = $targetPlan;
                    $pcrCycle = $pcr->billing_cycle ?: $cycle;
                    $newEndsAt = ($preserveExpiry && $currentEndsAt !== null && $currentEndsAt->isFuture())
                        ? $currentEndsAt->copy()
                        : ($pcrCycle === PlatformSubscription::CYCLE_YEARLY
                            ? $extensionBase->copy()->addYear()
                            : $extensionBase->copy()->addMonth());

                    if ($tenant !== null && $targetPlan !== null) {
                        $reconciled = $this->subscriptionService->reconcileTenantOverridesOnPlanChange($tenant, $targetPlan);

                        $tenant->forceFill([
                            'plan_id' => $targetPlan->id,
                            'status' => Tenant::STATUS_ACTIVE,
                            'subscription_ends_at' => $newEndsAt,
                            'features' => is_array($targetPlan->features) ? $targetPlan->features : [],
                            'feature_overrides' => $reconciled['feature_overrides'],
                            'quota_overrides' => $reconciled['quota_overrides'],
                            'deployment_preset' => $reconciled['deployment_preset'],
                        ])->save();

                        if ($sub !== null) {
                            $sub->forceFill([
                                'plan_id' => $targetPlan->id,
                                'billing_cycle' => $pcrCycle,
                                'status' => PlatformSubscription::STATUS_ACTIVE,
                                'price_amount' => (string) $locked->subtotal,
                                'currency' => $locked->currency,
                                'starts_at' => $paidAt,
                                'ends_at' => $newEndsAt,
                                'cancelled_at' => null,
                            ])->save();
                        } else {
                            $sub = PlatformSubscription::query()->create([
                                'tenant_id' => $tenant->id,
                                'plan_id' => $targetPlan->id,
                                'billing_cycle' => $pcrCycle,
                                'status' => PlatformSubscription::STATUS_ACTIVE,
                                'price_amount' => (string) $locked->subtotal,
                                'currency' => $locked->currency,
                                'starts_at' => $paidAt,
                                'ends_at' => $newEndsAt,
                                'auto_renew' => true,
                                'created_by' => $actor?->id,
                            ]);
                        }

                        if ($locked->subscription_id !== $sub->id) {
                            $locked->forceFill(['subscription_id' => $sub->id])->save();
                        }
                    }

                    $pcr->forceFill([
                        'status' => PlanChangeRequest::STATUS_COMPLETED,
                        'completed_at' => $paidAt,
                    ])->save();
                }
            } elseif ($tenant !== null) {
                $targetPlan = $locked->plan_id
                    ? Plan::query()->find($locked->plan_id)
                    : ($sub?->plan_id ? Plan::query()->find($sub->plan_id) : ($tenant->plan_id ? Plan::query()->find($tenant->plan_id) : null));
                $activePlan = $targetPlan;

                if ($sub !== null) {
                    $sub->forceFill([
                        'status' => PlatformSubscription::STATUS_ACTIVE,
                        'ends_at' => $newEndsAt,
                        'cancelled_at' => null,
                    ])->save();

                    if ($targetPlan !== null) {
                        $this->subscriptionService->syncTenantWithSubscription($tenant, $targetPlan, $sub);
                    } else {
                        $tenant->forceFill([
                            'status' => Tenant::STATUS_ACTIVE,
                            'subscription_ends_at' => $newEndsAt,
                        ])->save();
                    }
                } else {
                    $tenant->forceFill([
                        'status' => Tenant::STATUS_ACTIVE,
                        'subscription_ends_at' => $newEndsAt,
                    ])->save();
                }
            }

            if ($tenant !== null) {
                $this->upgradeBillingRecoveryTokens($tenant);
                $this->tenantCache->forget($tenant);
                $this->platformCache->forgetPublicSite();
            }

            $this->auditLogger->record(
                event: 'platform.invoice.paid',
                actor: $actor ?? $tenantActor,
                auditable: $locked,
                newValues: [
                    'invoice_number' => $locked->invoice_number,
                    'payment_gateway_code' => $gatewayCode,
                    'payment_reference' => $reference,
                    'total' => (string) $locked->total,
                    'subscription_ends_at' => $newEndsAt->toIso8601String(),
                    'plan_change_request_id' => $locked->plan_change_request_id,
                ],
                request: $request,
                tenantId: null,
            );

            $this->notifications->notifyAllAdmins(
                type: SuperAdminNotification::TYPE_PAYMENT_RECEIVED,
                titleAr: "تم تحصيل فاتورة {$locked->invoice_number}",
                titleEn: "Payment received for {$locked->invoice_number}",
                bodyAr: sprintf('تم تأكيد سداد مبلغ %s %s لشركة %s وتفعيل الاشتراك تلقائياً.', number_format((float) $locked->total, 2), $locked->currency, $tenant?->name ?? ''),
                bodyEn: sprintf('Confirmed payment of %s %s from %s with automatic activation.', number_format((float) $locked->total, 2), $locked->currency, $tenant?->name ?? ''),
                actionUrl: '/billing',
                data: [
                    'invoice_id' => $locked->id,
                    'invoice_number' => $locked->invoice_number,
                    'plan_change_request_id' => $locked->plan_change_request_id,
                ],
            );

            $receiptContext = [
                'recipient' => $locked->recipient_email ?: ($tenant ? $this->resolveTenantOwnerEmail($tenant) : null),
                'invoice_id' => $locked->id,
                'invoice_number' => $locked->invoice_number,
                'tenant_id' => $locked->tenant_id,
                'tenant_name' => $tenant?->name ?? 'Company',
                'total' => (string) $locked->total,
                'currency' => $locked->currency,
                'paid_at' => $paidAt->format('Y-m-d H:i'),
                'plan_name_ar' => $activePlan?->name_ar,
                'plan_name_en' => $activePlan?->name_en,
                'subscription_ends_at' => $newEndsAt->format('Y-m-d'),
                'payment_reference' => $reference,
            ];

            return $locked;
        });

        if ($receiptContext !== null && ! empty($receiptContext['recipient'])) {
            $provider = $this->mailService->applyRuntimeConfig();
            $mailable = new PlatformPaymentReceiptMail(
                invoiceNumber: $receiptContext['invoice_number'],
                tenantName: $receiptContext['tenant_name'],
                total: $receiptContext['total'],
                currency: $receiptContext['currency'],
                paidAt: $receiptContext['paid_at'],
                planNameAr: $receiptContext['plan_name_ar'],
                planNameEn: $receiptContext['plan_name_en'],
                subscriptionEndsAt: $receiptContext['subscription_ends_at'],
                paymentReference: $receiptContext['payment_reference'],
            );

            Mail::to($receiptContext['recipient'])->queue($mailable);

            $this->mailService->logDelivery(
                recipientEmail: $receiptContext['recipient'],
                subject: $mailable->envelope()->subject ?? "Payment Receipt {$receiptContext['invoice_number']}",
                templateKey: 'platform_payment_receipt',
                status: EmailDeliveryLog::STATUS_QUEUED,
                tenantId: $receiptContext['tenant_id'],
                provider: $provider,
                meta: [
                    'invoice_id' => $receiptContext['invoice_id'],
                    'invoice_number' => $receiptContext['invoice_number'],
                    'total' => $receiptContext['total'],
                    'currency' => $receiptContext['currency'],
                ],
            );
        }

        return $paidInvoice->fresh(['tenant:id,name,slug,status,settings,plan_id,subscription_ends_at', 'plan:id,code,name_ar,name_en', 'subscription', 'planChangeRequest']) ?? $paidInvoice;
    }

    /**
     * Pay a platform invoice directly from the Tenant Portal using an enabled online gateway driver.
     *
     * @param  array<string, mixed>  $payload
     * @return array{invoice: PlatformInvoice, paid: bool, idempotent_replay: bool, message: string}
     */
    public function payInvoiceByTenant(
        PlatformInvoice $invoice,
        Tenant $tenant,
        string $gatewayCode,
        array $payload = [],
        ?string $idempotencyKey = null,
        ?User $actor = null,
        ?Request $request = null
    ): array {
        if ($invoice->tenant_id !== $tenant->id) {
            throw ValidationException::withMessages([
                'invoice' => ['You are not authorized to pay this invoice.'],
            ]);
        }

        if ($invoice->status === PlatformInvoice::STATUS_VOID) {
            throw ValidationException::withMessages([
                'invoice' => ['Voided invoices cannot be paid.'],
            ]);
        }

        if ($invoice->status === PlatformInvoice::STATUS_PAID) {
            return [
                'invoice' => $invoice->fresh(['tenant:id,name,slug,status,plan_id,subscription_ends_at', 'plan:id,code,name_ar,name_en', 'subscription', 'planChangeRequest']) ?? $invoice,
                'paid' => true,
                'idempotent_replay' => true,
                'message' => 'Invoice is already paid.',
            ];
        }

        if ($gatewayCode === PaymentGateway::CODE_BANK_TRANSFER) {
            throw ValidationException::withMessages([
                'gateway_code' => ['Use the bank receipt upload endpoint for direct bank transfers.'],
            ]);
        }

        $this->gatewayManager->ensureSeededGateways();

        /** @var PaymentGateway|null $gateway */
        $gateway = PaymentGateway::query()
            ->where('code', $gatewayCode)
            ->where('is_enabled', true)
            ->first();

        if ($gateway === null) {
            throw ValidationException::withMessages([
                'gateway_code' => ['The selected payment gateway is not enabled.'],
            ]);
        }

        $driver = $this->gatewayManager->driver($gateway->code);

        $ephemeralSession = new CheckoutSession([
            'session_token' => 'inv_'.$invoice->id,
            'plan_id' => $invoice->plan_id,
            'billing_cycle' => $invoice->billing_cycle ?: PlatformSubscription::CYCLE_MONTHLY,
            'gateway_code' => $gateway->code,
            'currency' => $invoice->currency,
            'subtotal' => (string) $invoice->subtotal,
            'tax_rate' => (string) $invoice->tax_rate,
            'tax_amount' => (string) $invoice->tax_amount,
            'total' => (string) $invoice->total,
            'payer_name' => $actor?->name ?? $tenant->name,
            'payer_email' => $actor?->email ?? $invoice->recipient_email,
        ]);

        $init = $driver->initiatePayment($ephemeralSession, $gateway, $payload);
        if (! empty($init['gateway_payment_id'])) {
            $ephemeralSession->gateway_payment_id = (string) $init['gateway_payment_id'];
        }

        $verification = $driver->verifyCallback($ephemeralSession, $gateway, $payload);
        if (! $verification['paid']) {
            return [
                'invoice' => $invoice,
                'paid' => false,
                'idempotent_replay' => false,
                'message' => (string) ($verification['message'] ?? 'Payment was not approved.'),
            ];
        }

        $paid = $this->markInvoicePaid(
            invoice: $invoice,
            gatewayCode: $gateway->code,
            reference: $verification['gateway_payment_id'] ?? ('PAY-'.$invoice->invoice_number),
            actor: null,
            request: $request,
            idempotencyKey: $idempotencyKey,
            tenantActor: $actor,
        );

        return [
            'invoice' => $paid,
            'paid' => true,
            'idempotent_replay' => false,
            'message' => (string) ($verification['message'] ?? 'Payment confirmed and subscription activated.'),
        ];
    }

    /**
     * Delegate bank receipt upload to PlatformInvoiceBankReviewService.
     */
    public function uploadInvoiceBankReceipt(
        PlatformInvoice $invoice,
        Tenant $tenant,
        UploadedFile $file,
        ?User $actor = null,
        ?Request $request = null
    ): PlatformInvoice {
        return $this->bankReviewService->uploadInvoiceBankReceipt($invoice, $tenant, $file, $actor, $request);
    }

    /**
     * Delegate bank transfer approval to PlatformInvoiceBankReviewService -> atomic markInvoicePaid.
     */
    public function approveInvoiceBankTransfer(
        PlatformInvoice $invoice,
        SuperAdmin $actor,
        ?string $reference = null,
        ?Request $request = null
    ): PlatformInvoice {
        return $this->bankReviewService->approveInvoiceBankTransfer(
            invoice: $invoice,
            actor: $actor,
            markPaidCallback: fn (PlatformInvoice $inv, string $gateway, string $ref, SuperAdmin $admin, ?Request $req): PlatformInvoice => $this->markInvoicePaid(
                invoice: $inv,
                gatewayCode: $gateway,
                reference: $ref,
                actor: $admin,
                request: $req,
            ),
            reference: $reference,
            request: $request,
        );
    }

    /**
     * Delegate bank transfer rejection to PlatformInvoiceBankReviewService.
     */
    public function rejectInvoiceBankTransfer(
        PlatformInvoice $invoice,
        SuperAdmin $actor,
        string $reason,
        ?Request $request = null
    ): PlatformInvoice {
        return $this->bankReviewService->rejectInvoiceBankTransfer($invoice, $actor, $reason, $request);
    }

    /**
     * Void an unpaid platform invoice and cascade cancellation to any linked open PlanChangeRequest.
     */
    public function voidInvoice(PlatformInvoice $invoice, SuperAdmin $actor, ?Request $request = null): PlatformInvoice
    {
        return DB::connection('pgsql')->transaction(function () use ($invoice, $actor, $request): PlatformInvoice {
            /** @var PlatformInvoice $locked */
            $locked = PlatformInvoice::query()->whereKey($invoice->id)->lockForUpdate()->firstOrFail();

            if ($locked->status === PlatformInvoice::STATUS_PAID) {
                throw ValidationException::withMessages([
                    'status' => ['Paid platform invoices cannot be voided directly.'],
                ]);
            }

            $locked->forceFill(['status' => PlatformInvoice::STATUS_VOID])->save();

            // Cascade: cancel linked open plan change request so the tenant is not deadlocked
            if ($locked->plan_change_request_id !== null) {
                PlanChangeRequest::query()
                    ->whereKey($locked->plan_change_request_id)
                    ->whereIn('status', PlanChangeRequest::OPEN_STATUSES)
                    ->update([
                        'status' => PlanChangeRequest::STATUS_CANCELLED,
                        'updated_at' => now(),
                    ]);
            }

            $this->auditLogger->record(
                event: 'platform.invoice.voided',
                actor: $actor,
                auditable: $locked,
                newValues: [
                    'invoice_number' => $locked->invoice_number,
                    'status' => PlatformInvoice::STATUS_VOID,
                    'plan_change_request_id' => $locked->plan_change_request_id,
                ],
                request: $request,
                tenantId: null,
            );

            return $locked->fresh(['tenant:id,name,slug,status,settings', 'plan:id,code,name_ar,name_en', 'subscription', 'planChangeRequest']) ?? $locked;
        });
    }

    /**
     * Resolve the registered primary admin/owner email for a tenant under strict PostgreSQL RLS.
     */
    public function resolveTenantOwnerEmail(Tenant $tenant): string
    {
        $email = $this->tenantContext->runForTenant($tenant, static function (): ?string {
            /** @var User|null $user */
            $user = User::query()->orderBy('created_at')->first();

            return $user?->email;
        });

        return $email ?: "billing@{$tenant->slug}.local";
    }

    private function buildPlatformZatcaQr(string $totalWithVat, string $vatTotal): string
    {
        $branding = PlatformSetting::query()->where('key', 'branding')->first();
        $sellerName = (string) data_get($branding?->value_ar, 'platform_name', 'Accounting Platform');
        $vatNumber = (string) data_get($branding?->meta, 'vat_number', '310000000000003');

        return $this->zatcaQr->encodeTlv(
            sellerName: $sellerName,
            vatNumber: $vatNumber,
            timestampIso: now()->utc()->format('Y-m-d\TH:i:s\Z'),
            totalWithVat: number_format((float) $totalWithVat, 2, '.', ''),
            vatTotal: number_format((float) $vatTotal, 2, '.', ''),
        );
    }

    private function upgradeBillingRecoveryTokens(Tenant $tenant): void
    {
        $tenantAbility = 'tenant:'.$tenant->id;
        $recoveryAbility = UnifiedTenantAuthService::ABILITY_BILLING_RECOVERY;

        PersonalAccessToken::query()
            ->where('tokenable_type', User::class)
            ->where('abilities', 'like', '%"'.$tenantAbility.'"%')
            ->where('abilities', 'like', '%"'.$recoveryAbility.'"%')
            ->get()
            ->each(static function (PersonalAccessToken $token) use ($tenantAbility): void {
                $token->forceFill([
                    'abilities' => ['guard:tenant', $tenantAbility, '*'],
                ])->save();
            });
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
