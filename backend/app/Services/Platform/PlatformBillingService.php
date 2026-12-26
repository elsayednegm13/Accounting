<?php

namespace App\Services\Platform;

use App\Core\Audit\AuditLogger;
use App\Core\Tenancy\TenantCacheService;
use App\Core\Tenancy\TenantContext;
use App\Mail\PlatformInvoiceMail;
use App\Models\EmailDeliveryLog;
use App\Models\Plan;
use App\Models\PlatformInvoice;
use App\Models\PlatformSetting;
use App\Models\PlatformSubscription;
use App\Models\SuperAdmin;
use App\Models\SuperAdminNotification;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Operations\ZatcaQrService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\ValidationException;

class PlatformBillingService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly TenantCacheService $tenantCache,
        private readonly ZatcaQrService $zatcaQr,
        private readonly PlatformMailService $mailService,
        private readonly SuperAdminNotificationService $notifications,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function generateInvoiceNumber(): string
    {
        $row = DB::connection('pgsql')->selectOne("SELECT nextval('platform_invoice_number_seq') AS seq");
        $seq = (int) ($row->seq ?? 1);

        return sprintf('PINV-%s-%04d', now()->format('Y'), $seq);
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
            $taxRate = $this->normalizeDecimal($data['tax_rate'] ?? '15.0000');
            $currency = strtoupper(trim((string) ($data['currency'] ?? $plan?->currency ?? $tenant->currency ?? 'SAR')));

            $rawItems = is_array($data['line_items'] ?? null) ? $data['line_items'] : [];
            if ($rawItems === [] && $plan !== null) {
                $cycle = (string) ($data['billing_cycle'] ?? PlatformSubscription::CYCLE_MONTHLY);
                $unitPrice = $cycle === PlatformSubscription::CYCLE_YEARLY
                    ? (string) $plan->price_yearly
                    : (string) $plan->price_monthly;
                $rawItems = [[
                    'description_ar' => "اشتراك {$plan->name_ar} (".($cycle === 'yearly' ? 'سنوي' : 'شهري').')',
                    'description_en' => "{$plan->name_en} Subscription (".ucfirst($cycle).')',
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
                'status' => $status,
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

        return $invoice->fresh(['tenant:id,name,slug,status,settings', 'plan:id,code,name_ar,name_en', 'subscription']) ?? $invoice;
    }

    /**
     * Queue the subscription invoice email to the tenant's registered email and log delivery.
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
            ],
        );

        $this->auditLogger->record(
            event: 'platform.invoice.emailed',
            actor: $actor,
            auditable: $invoice,
            newValues: [
                'invoice_number' => $invoice->invoice_number,
                'recipient_email' => $recipient,
            ],
            request: $request,
            tenantId: null,
        );

        return $invoice->fresh(['tenant:id,name,slug,status,settings', 'plan:id,code,name_ar,name_en', 'subscription']) ?? $invoice;
    }

    /**
     * Mark a platform invoice as paid and activate its linked subscription & tenant.
     */
    public function markInvoicePaid(
        PlatformInvoice $invoice,
        string $gatewayCode,
        ?string $reference = null,
        ?SuperAdmin $actor = null,
        ?Request $request = null
    ): PlatformInvoice {
        return DB::connection('pgsql')->transaction(function () use ($invoice, $gatewayCode, $reference, $actor, $request): PlatformInvoice {
            if ($invoice->status === PlatformInvoice::STATUS_VOID) {
                throw ValidationException::withMessages([
                    'status' => ['Cannot mark a voided invoice as paid.'],
                ]);
            }

            $invoice->forceFill([
                'status' => PlatformInvoice::STATUS_PAID,
                'paid_at' => now(),
                'payment_gateway_code' => $gatewayCode,
                'payment_reference' => $reference,
            ])->save();

            /** @var Tenant|null $tenant */
            $tenant = Tenant::query()->find($invoice->tenant_id);
            if ($invoice->subscription_id !== null) {
                /** @var PlatformSubscription|null $sub */
                $sub = PlatformSubscription::query()->find($invoice->subscription_id);
                if ($sub !== null) {
                    $sub->forceFill(['status' => PlatformSubscription::STATUS_ACTIVE])->save();
                    if ($tenant !== null && $sub->plan !== null) {
                        $this->syncTenantWithSubscription($tenant, $sub->plan, $sub);
                    }
                }
            } elseif ($tenant !== null && $tenant->status !== Tenant::STATUS_ACTIVE) {
                $tenant->forceFill(['status' => Tenant::STATUS_ACTIVE])->save();
                $this->tenantCache->forget($tenant);
            }

            $this->auditLogger->record(
                event: 'platform.invoice.paid',
                actor: $actor,
                auditable: $invoice,
                newValues: [
                    'invoice_number' => $invoice->invoice_number,
                    'payment_gateway_code' => $gatewayCode,
                    'payment_reference' => $reference,
                    'total' => (string) $invoice->total,
                ],
                request: $request,
                tenantId: null,
            );

            $this->notifications->notifyAllAdmins(
                type: SuperAdminNotification::TYPE_PAYMENT_RECEIVED,
                titleAr: "تم تحصيل فاتورة {$invoice->invoice_number}",
                titleEn: "Payment received for {$invoice->invoice_number}",
                bodyAr: sprintf('تم تأكيد سداد مبلغ %s %s لشركة %s.', number_format((float) $invoice->total, 2), $invoice->currency, $tenant?->name ?? ''),
                bodyEn: sprintf('Confirmed payment of %s %s from %s.', number_format((float) $invoice->total, 2), $invoice->currency, $tenant?->name ?? ''),
                actionUrl: '/billing',
                data: ['invoice_id' => $invoice->id, 'invoice_number' => $invoice->invoice_number],
            );

            return $invoice->fresh(['tenant:id,name,slug,status,settings', 'plan:id,code,name_ar,name_en', 'subscription']) ?? $invoice;
        });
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

        return $invoice->fresh(['tenant:id,name,slug,status,settings', 'plan:id,code,name_ar,name_en', 'subscription']) ?? $invoice;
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
