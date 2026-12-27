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
use App\Services\Operations\ZatcaQrService;
use App\Services\Platform\Payments\PaymentGatewayManager;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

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
     * extending subscription duration, applying linked plan changes, reactivating suspended/trial tenants,
     * invalidating Redis caches, notifying Super Admins, and queueing the payment receipt email.
     */
    public function markInvoicePaid(
        PlatformInvoice $invoice,
        string $gatewayCode,
        ?string $reference = null,
        ?SuperAdmin $actor = null,
        ?Request $request = null,
        ?string $idempotencyKey = null,
        ?User $tenantActor = null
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

            // Strict idempotency: already-paid invoices return immediately without double extension or duplicate emails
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
            $currentEndsAt = $tenant?->subscription_ends_at ?? $sub?->ends_at;
            $extensionBase = ($currentEndsAt !== null && $currentEndsAt->isFuture())
                ? $currentEndsAt->copy()
                : $paidAt->copy();
            $newEndsAt = $cycle === PlatformSubscription::CYCLE_YEARLY
                ? $extensionBase->copy()->addYear()
                : $extensionBase->copy()->addMonth();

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
                    $newEndsAt = $pcrCycle === PlatformSubscription::CYCLE_YEARLY
                        ? $extensionBase->copy()->addYear()
                        : $extensionBase->copy()->addMonth();

                    if ($tenant !== null && $targetPlan !== null) {
                        $tenantUpdates = [
                            'plan_id' => $targetPlan->id,
                            'status' => Tenant::STATUS_ACTIVE,
                            'subscription_ends_at' => $newEndsAt,
                            'features' => is_array($targetPlan->features) ? $targetPlan->features : [],
                        ];

                        // Preserve manual Super Admin feature_overrides when present
                        if (empty($tenant->feature_overrides)) {
                            $tenantUpdates['deployment_preset'] = $targetPlan->preset_type ?: TenantFeatureService::PRESET_FULL_SUITE;
                        }

                        $tenant->forceFill($tenantUpdates)->save();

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
                        $this->syncTenantWithSubscription($tenant, $targetPlan, $sub);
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

        // Queue payment receipt email strictly once (only when state transitioned to paid)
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

        // Build an ephemeral CheckoutSession object to reuse the exact PaymentGatewayDriverInterface contract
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
     * Store a tenant bank transfer receipt privately on a platform invoice and notify Super Admins.
     */
    public function uploadInvoiceBankReceipt(
        PlatformInvoice $invoice,
        Tenant $tenant,
        UploadedFile $file,
        ?User $actor = null,
        ?Request $request = null
    ): PlatformInvoice {
        if ($invoice->tenant_id !== $tenant->id) {
            throw ValidationException::withMessages([
                'invoice' => ['You are not authorized to upload a receipt for this invoice.'],
            ]);
        }

        if (in_array($invoice->status, [PlatformInvoice::STATUS_PAID, PlatformInvoice::STATUS_VOID], true)) {
            throw ValidationException::withMessages([
                'invoice' => ['Cannot upload a bank receipt for a paid or voided invoice.'],
            ]);
        }

        $ext = strtolower($file->getClientOriginalExtension() ?: $file->guessExtension() ?: 'bin');
        $relativePath = sprintf(
            'platform/invoice-receipts/%s/%s/%s.%s',
            now()->format('Y'),
            now()->format('m'),
            Str::uuid7()->toString(),
            $ext
        );

        Storage::disk('local_private')->put($relativePath, (string) file_get_contents($file->getRealPath()));

        $invoice->forceFill([
            'payment_gateway_code' => PaymentGateway::CODE_BANK_TRANSFER,
            'bank_transfer_status' => PlatformInvoice::BANK_PENDING_REVIEW,
            'bank_receipt_path' => $relativePath,
            'bank_receipt_original_name' => $file->getClientOriginalName(),
            'bank_rejection_reason' => null,
            'bank_reviewed_by' => null,
            'bank_reviewed_at' => null,
        ])->save();

        $this->notifications->notifyAllAdmins(
            type: SuperAdminNotification::TYPE_BANK_TRANSFER_PENDING,
            titleAr: "إيصال تحويل بنكي للفاتورة {$invoice->invoice_number}",
            titleEn: "Bank receipt uploaded for {$invoice->invoice_number}",
            bodyAr: sprintf('رفعت شركة %s إيصال تحويل بنكي للفاتورة %s بمبلغ %s %s بانتظار المراجعة.', $tenant->name, $invoice->invoice_number, number_format((float) $invoice->total, 2), $invoice->currency),
            bodyEn: sprintf('%s uploaded a bank transfer receipt for invoice %s (%s %s).', $tenant->name, $invoice->invoice_number, number_format((float) $invoice->total, 2), $invoice->currency),
            actionUrl: '/billing',
            data: [
                'invoice_id' => $invoice->id,
                'invoice_number' => $invoice->invoice_number,
                'tenant_id' => $tenant->id,
            ],
        );

        $this->auditLogger->record(
            event: 'platform.invoice.bank_receipt_uploaded',
            actor: $actor,
            auditable: $invoice,
            newValues: [
                'invoice_number' => $invoice->invoice_number,
                'bank_transfer_status' => PlatformInvoice::BANK_PENDING_REVIEW,
                'bank_receipt_original_name' => $invoice->bank_receipt_original_name,
            ],
            request: $request,
            tenantId: null,
        );

        return $invoice->fresh(['tenant:id,name,slug,status,settings', 'plan:id,code,name_ar,name_en', 'subscription', 'planChangeRequest']) ?? $invoice;
    }

    /**
     * Super Admin approves an uploaded bank transfer receipt on a platform invoice -> atomic markInvoicePaid.
     */
    public function approveInvoiceBankTransfer(
        PlatformInvoice $invoice,
        SuperAdmin $actor,
        ?string $reference = null,
        ?Request $request = null
    ): PlatformInvoice {
        if ($invoice->status === PlatformInvoice::STATUS_VOID) {
            throw ValidationException::withMessages([
                'invoice' => ['Cannot approve bank transfer on a voided invoice.'],
            ]);
        }

        if ($invoice->bank_transfer_status !== PlatformInvoice::BANK_PENDING_REVIEW && empty($invoice->bank_receipt_path)) {
            throw ValidationException::withMessages([
                'bank_transfer_status' => ['No pending bank transfer receipt found on this invoice.'],
            ]);
        }

        return $this->markInvoicePaid(
            invoice: $invoice,
            gatewayCode: PaymentGateway::CODE_BANK_TRANSFER,
            reference: $reference ?: ('BANK-'.$invoice->invoice_number),
            actor: $actor,
            request: $request,
        );
    }

    /**
     * Super Admin rejects an uploaded bank transfer receipt on a platform invoice with a clear reason.
     */
    public function rejectInvoiceBankTransfer(
        PlatformInvoice $invoice,
        SuperAdmin $actor,
        string $reason,
        ?Request $request = null
    ): PlatformInvoice {
        if ($invoice->status === PlatformInvoice::STATUS_PAID) {
            throw ValidationException::withMessages([
                'invoice' => ['Cannot reject a bank transfer for an already paid invoice.'],
            ]);
        }

        $invoice->forceFill([
            'bank_transfer_status' => PlatformInvoice::BANK_REJECTED,
            'bank_rejection_reason' => trim($reason),
            'bank_reviewed_by' => $actor->id,
            'bank_reviewed_at' => now(),
        ])->save();

        $this->auditLogger->record(
            event: 'platform.invoice.bank_transfer_rejected',
            actor: $actor,
            auditable: $invoice,
            newValues: [
                'invoice_number' => $invoice->invoice_number,
                'bank_transfer_status' => PlatformInvoice::BANK_REJECTED,
                'reason' => trim($reason),
            ],
            request: $request,
            tenantId: null,
        );

        return $invoice->fresh(['tenant:id,name,slug,status,settings', 'plan:id,code,name_ar,name_en', 'subscription', 'planChangeRequest']) ?? $invoice;
    }

    public function voidInvoice(PlatformInvoice $invoice, SuperAdmin $actor, ?Request $request = null): PlatformInvoice
    {
        if ($invoice->status === PlatformInvoice::STATUS_PAID) {
            throw ValidationException::withMessages([
                'status' => ['Paid platform invoices cannot be voided directly.'],
            ]);
        }

        $invoice->forceFill(['status' => PlatformInvoice::STATUS_VOID])->save();

        $this->auditLogger->record(
            event: 'platform.invoice.voided',
            actor: $actor,
            auditable: $invoice,
            newValues: ['invoice_number' => $invoice->invoice_number, 'status' => PlatformInvoice::STATUS_VOID],
            request: $request,
            tenantId: null,
        );

        return $invoice->fresh(['tenant:id,name,slug,status,settings', 'plan:id,code,name_ar,name_en', 'subscription', 'planChangeRequest']) ?? $invoice;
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

    private function syncTenantWithSubscription(Tenant $tenant, Plan $plan, PlatformSubscription $subscription): void
    {
        $mappedTenantStatus = match ($subscription->status) {
            PlatformSubscription::STATUS_ACTIVE => Tenant::STATUS_ACTIVE,
            PlatformSubscription::STATUS_TRIAL => Tenant::STATUS_TRIAL,
            PlatformSubscription::STATUS_PAST_DUE => Tenant::STATUS_GRACE,
            PlatformSubscription::STATUS_EXPIRED => Tenant::STATUS_READONLY,
            PlatformSubscription::STATUS_CANCELLED => Tenant::STATUS_SUSPENDED,
            default => $tenant->status,
        };

        $mergedFeatures = array_merge(
            is_array($plan->features) ? $plan->features : [],
            is_array($tenant->features) ? $tenant->features : []
        );

        $tenant->forceFill([
            'plan_id' => $plan->id,
            'status' => $mappedTenantStatus,
            'subscription_ends_at' => $subscription->ends_at,
            'features' => $mergedFeatures,
        ])->save();

        $this->tenantCache->forget($tenant);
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

    private function normalizeDecimal(mixed $value): string
    {
        $str = trim((string) $value);
        if ($str === '' || ! is_numeric($str)) {
            return '0.0000';
        }

        return bcadd($str, '0', 4);
    }
}
