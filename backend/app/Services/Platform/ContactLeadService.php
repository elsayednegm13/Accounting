<?php

namespace App\Services\Platform;

use App\Core\Audit\AuditLogger;
use App\Mail\LeadReplyMail;
use App\Mail\QuoteRequestAckMail;
use App\Models\ContactLead;
use App\Models\EmailDeliveryLog;
use App\Models\Plan;
use App\Models\PlatformSetting;
use App\Models\PlatformSubscription;
use App\Models\SuperAdmin;
use App\Models\SuperAdminNotification;
use App\Models\Tenant;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class ContactLeadService
{
    public const CONFIG_KEY = 'contact_form_config';

    public function __construct(
        private readonly PlatformMailService $mailService,
        private readonly SuperAdminNotificationService $notifications,
        private readonly TenantProvisioningService $provisioningService,
        private readonly PlatformBillingService $billingService,
        private readonly PlatformCacheService $cacheService,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function generateLeadNumber(): string
    {
        $row = DB::connection('pgsql')->selectOne("SELECT nextval('contact_lead_number_seq') AS seq");
        $seq = (int) ($row->seq ?? 1);

        return sprintf('LEAD-%s-%04d', now()->format('Y'), $seq);
    }

    /**
     * Record a companion ContactLead whenever a public website contact ticket arrives
     * (preserving 100% compatibility with existing POST /api/v1/public/contact).
     *
     * @param  array<string, mixed>  $ticket
     * @param  array<string, mixed>  $validated
     */
    public function createFromWebsiteContact(array $ticket, array $validated): ContactLead
    {
        $inquiryType = match ((string) ($validated['department'] ?? 'general')) {
            'sales' => ContactLead::TYPE_SALES,
            'technical', 'accounting_support', 'billing' => ContactLead::TYPE_SUPPORT,
            default => ContactLead::TYPE_GENERAL,
        };

        /** @var ContactLead $lead */
        $lead = ContactLead::query()->create([
            'lead_number' => $this->generateLeadNumber(),
            'inquiry_type' => $inquiryType,
            'name' => trim((string) $validated['requester_name']),
            'email' => strtolower(trim((string) $validated['requester_email'])),
            'phone' => isset($validated['requester_phone']) && trim((string) $validated['requester_phone']) !== ''
                ? trim((string) $validated['requester_phone'])
                : null,
            'company_name' => isset($validated['requester_company']) && trim((string) $validated['requester_company']) !== ''
                ? trim((string) $validated['requester_company'])
                : null,
            'subject' => trim((string) $validated['subject']),
            'message' => trim((string) $validated['message']),
            'status' => ContactLead::STATUS_NEW,
            'support_ticket_id' => $ticket['id'] ?? null,
        ]);

        $this->notifications->notifyAllAdmins(
            type: SuperAdminNotification::TYPE_NEW_TICKET,
            titleAr: "رسالة تواصل جديدة من الموقع ({$lead->lead_number})",
            titleEn: "New Website Contact Inquiry ({$lead->lead_number})",
            bodyAr: "{$lead->name}: {$lead->subject}",
            bodyEn: "{$lead->name}: {$lead->subject}",
            actionUrl: '/leads',
            data: ['lead_id' => $lead->id, 'lead_number' => $lead->lead_number, 'ticket_number' => $ticket['ticket_number'] ?? null],
        );

        return $lead;
    }

    /**
     * Create a dedicated custom Quote Request / Demo lead from the public site,
     * send bilingual acknowledgement email via Queue, and notify all Super Admins.
     *
     * @param  array<string, mixed>  $validated
     */
    public function createQuoteRequest(array $validated): ContactLead
    {
        /** @var ContactLead $lead */
        $lead = ContactLead::query()->create([
            'lead_number' => $this->generateLeadNumber(),
            'inquiry_type' => (string) ($validated['inquiry_type'] ?? ContactLead::TYPE_QUOTE_REQUEST),
            'name' => trim((string) $validated['name']),
            'email' => strtolower(trim((string) $validated['email'])),
            'phone' => isset($validated['phone']) && trim((string) $validated['phone']) !== '' ? trim((string) $validated['phone']) : null,
            'company_name' => isset($validated['company_name']) && trim((string) $validated['company_name']) !== '' ? trim((string) $validated['company_name']) : null,
            'employees_count' => isset($validated['employees_count']) ? trim((string) $validated['employees_count']) : null,
            'branches_count' => isset($validated['branches_count']) ? (int) $validated['branches_count'] : null,
            'interested_plan_id' => $validated['interested_plan_id'] ?? null,
            'subject' => trim((string) ($validated['subject'] ?? 'طلب عرض سعر مخصص')),
            'message' => trim((string) $validated['message']),
            'status' => ContactLead::STATUS_NEW,
        ]);

        $formConfig = $this->getContactFormConfig();
        $provider = $this->mailService->applyRuntimeConfig();

        $mailable = new QuoteRequestAckMail(
            leadNumber: $lead->lead_number,
            requesterName: $lead->name,
            companyName: $lead->company_name,
            autoReplyAr: (string) ($formConfig['auto_reply_ar'] ?? 'شكراً لتواصلك معنا! تم استلام طلب عرض السعر وسيتواصل معك فريق المبيعات خلال ساعات العمل.'),
            autoReplyEn: (string) ($formConfig['auto_reply_en'] ?? 'Thank you for contacting us! We have received your quote request and our sales team will reply shortly.'),
        );

        Mail::to($lead->email)->queue($mailable);

        $this->mailService->logDelivery(
            recipientEmail: $lead->email,
            subject: $mailable->envelope()->subject ?? "Quote Request {$lead->lead_number}",
            templateKey: 'quote_request_ack',
            status: EmailDeliveryLog::STATUS_QUEUED,
            provider: $provider,
            meta: ['lead_id' => $lead->id, 'lead_number' => $lead->lead_number],
        );

        $this->notifications->notifyAllAdmins(
            type: SuperAdminNotification::TYPE_NEW_LEAD,
            titleAr: "طلب عرض سعر جديد ({$lead->lead_number})",
            titleEn: "New Quote Request ({$lead->lead_number})",
            bodyAr: sprintf('%s%s — %s', $lead->name, $lead->company_name ? " ({$lead->company_name})" : '', $lead->subject),
            bodyEn: sprintf('%s%s — %s', $lead->name, $lead->company_name ? " ({$lead->company_name})" : '', $lead->subject),
            actionUrl: '/leads',
            data: ['lead_id' => $lead->id, 'lead_number' => $lead->lead_number, 'inquiry_type' => $lead->inquiry_type],
        );

        return $lead->load('interestedPlan:id,code,name_ar,name_en');
    }

    /**
     * Reply directly to a contact lead via queued email and log delivery.
     */
    public function replyToLead(
        ContactLead $lead,
        SuperAdmin $admin,
        string $subject,
        string $body,
        ?string $newStatus = null,
        ?Request $request = null
    ): ContactLead {
        $provider = $this->mailService->applyRuntimeConfig();

        $mailable = new LeadReplyMail(
            leadNumber: $lead->lead_number,
            recipientName: $lead->name,
            subjectLine: trim($subject),
            replyBody: trim($body),
            responderName: $admin->name,
        );

        Mail::to($lead->email)->queue($mailable);

        $this->mailService->logDelivery(
            recipientEmail: $lead->email,
            subject: $mailable->envelope()->subject ?? $subject,
            templateKey: 'lead_reply',
            status: EmailDeliveryLog::STATUS_QUEUED,
            provider: $provider,
            meta: ['lead_id' => $lead->id, 'lead_number' => $lead->lead_number],
        );

        $targetStatus = $newStatus ?? ($lead->status === ContactLead::STATUS_NEW ? ContactLead::STATUS_CONTACTED : $lead->status);
        $lead->forceFill([
            'status' => $targetStatus,
            'assigned_to' => $lead->assigned_to ?? $admin->id,
            'last_replied_at' => now(),
        ])->save();

        $this->auditLogger->record(
            event: 'platform.lead.replied',
            actor: $admin,
            auditable: $lead,
            newValues: ['lead_number' => $lead->lead_number, 'status' => $lead->status],
            request: $request,
            tenantId: null,
        );

        return $lead->fresh(['interestedPlan:id,code,name_ar,name_en', 'convertedTenant:id,name,slug', 'convertedInvoice:id,invoice_number,total,currency,status']) ?? $lead;
    }

    /**
     * Convert a contact/quote lead directly into a Tenant (new or existing) + Subscription + Platform Invoice.
     *
     * @param  array<string, mixed>  $data
     * @return array{lead: ContactLead, tenant: Tenant, subscription: PlatformSubscription, invoice: \App\Models\PlatformInvoice}
     */
    public function convertToInvoice(
        ContactLead $lead,
        SuperAdmin $admin,
        array $data,
        ?Request $request = null
    ): array {
        return DB::connection('pgsql')->transaction(function () use ($lead, $admin, $data, $request): array {
            /** @var Plan $plan */
            $plan = Plan::query()->findOrFail($data['plan_id'] ?? $lead->interested_plan_id);

            if (! empty($data['tenant_id'])) {
                /** @var Tenant $tenant */
                $tenant = Tenant::query()->findOrFail($data['tenant_id']);
            } else {
                if (empty($data['slug'])) {
                    throw ValidationException::withMessages([
                        'slug' => ['A company subdomain slug is required when provisioning a new tenant from a lead.'],
                    ]);
                }

                $provisioned = $this->provisioningService->provision([
                    'name' => trim((string) ($data['company_name'] ?? $lead->company_name ?? $lead->name)),
                    'slug' => strtolower(trim((string) $data['slug'])),
                    'plan_id' => $plan->id,
                    'status' => Tenant::STATUS_ACTIVE,
                    'admin_name' => trim((string) ($data['admin_name'] ?? $lead->name)),
                    'admin_email' => strtolower(trim((string) ($data['admin_email'] ?? $lead->email))),
                    'admin_password' => (string) ($data['admin_password'] ?? 'TempPass!'.Str::random(8)),
                ], $admin, $request);

                /** @var Tenant $tenant */
                $tenant = $provisioned['tenant'];
            }

            $cycle = (string) ($data['billing_cycle'] ?? PlatformSubscription::CYCLE_MONTHLY);
            $subscription = $this->billingService->createSubscription([
                'tenant_id' => $tenant->id,
                'plan_id' => $plan->id,
                'billing_cycle' => $cycle,
                'status' => PlatformSubscription::STATUS_ACTIVE,
                'price_amount' => $data['custom_price'] ?? ($cycle === PlatformSubscription::CYCLE_YEARLY ? $plan->price_yearly : $plan->price_monthly),
                'currency' => $plan->currency,
                'notes' => "Converted from lead {$lead->lead_number}",
            ], $admin, $request);

            $invoice = $this->billingService->createInvoice([
                'tenant_id' => $tenant->id,
                'subscription_id' => $subscription->id,
                'plan_id' => $plan->id,
                'billing_cycle' => $cycle,
                'recipient_email' => strtolower(trim((string) ($data['recipient_email'] ?? $lead->email))),
                'line_items' => [[
                    'description_ar' => "اشتراك {$plan->name_ar} (".($cycle === 'yearly' ? 'سنوي' : 'شهري').')',
                    'description_en' => "{$plan->name_en} Subscription (".ucfirst($cycle).')',
                    'quantity' => '1.0000',
                    'unit_price' => (string) $subscription->price_amount,
                ]],
                'notes_ar' => $data['notes_ar'] ?? "فاتورة اشتراك ناتجة عن طلب عرض السعر {$lead->lead_number}",
                'notes_en' => $data['notes_en'] ?? "Subscription invoice converted from quote request {$lead->lead_number}",
                'send_email' => (bool) ($data['send_email'] ?? true),
            ], $admin, $request);

            $lead->forceFill([
                'status' => ContactLead::STATUS_CONVERTED,
                'assigned_to' => $lead->assigned_to ?? $admin->id,
                'converted_tenant_id' => $tenant->id,
                'converted_invoice_id' => $invoice->id,
            ])->save();

            $this->auditLogger->record(
                event: 'platform.lead.converted',
                actor: $admin,
                auditable: $lead,
                newValues: [
                    'lead_number' => $lead->lead_number,
                    'tenant_id' => $tenant->id,
                    'invoice_id' => $invoice->id,
                    'invoice_number' => $invoice->invoice_number,
                ],
                request: $request,
                tenantId: null,
            );

            return [
                'lead' => $lead->fresh(['interestedPlan:id,code,name_ar,name_en', 'convertedTenant:id,name,slug', 'convertedInvoice:id,invoice_number,total,currency,status']) ?? $lead,
                'tenant' => $tenant,
                'subscription' => $subscription,
                'invoice' => $invoice,
            ];
        });
    }

    /**
     * @return array<string, mixed>
     */
    public function getContactFormConfig(): array
    {
        /** @var PlatformSetting|null $row */
        $row = PlatformSetting::query()->where('key', self::CONFIG_KEY)->first();

        $defaults = [
            'show_company_field' => true,
            'show_phone_field' => true,
            'show_branches_field' => true,
            'show_employees_field' => true,
            'show_plan_selector' => true,
            'notification_email' => 'sales@accounting.local',
            'auto_reply_ar' => 'شكراً لتواصلك معنا! تم استلام طلبك بنجاح وسيتواصل معك فريقنا خلال ساعات العمل الرسمية.',
            'auto_reply_en' => 'Thank you for reaching out! We have received your inquiry and our team will contact you shortly.',
        ];

        if ($row === null) {
            return $defaults;
        }

        return [
            'show_company_field' => (bool) data_get($row->meta, 'show_company_field', $defaults['show_company_field']),
            'show_phone_field' => (bool) data_get($row->meta, 'show_phone_field', $defaults['show_phone_field']),
            'show_branches_field' => (bool) data_get($row->meta, 'show_branches_field', $defaults['show_branches_field']),
            'show_employees_field' => (bool) data_get($row->meta, 'show_employees_field', $defaults['show_employees_field']),
            'show_plan_selector' => (bool) data_get($row->meta, 'show_plan_selector', $defaults['show_plan_selector']),
            'notification_email' => (string) data_get($row->meta, 'notification_email', $defaults['notification_email']),
            'auto_reply_ar' => (string) data_get($row->value_ar, 'auto_reply', $defaults['auto_reply_ar']),
            'auto_reply_en' => (string) data_get($row->value_en, 'auto_reply', $defaults['auto_reply_en']),
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function updateContactFormConfig(array $data, SuperAdmin $admin, ?Request $request = null): array
    {
        $current = $this->getContactFormConfig();
        $merged = array_merge($current, $data);

        $setting = PlatformSetting::query()->updateOrCreate(
            ['key' => self::CONFIG_KEY],
            [
                'group' => 'contact_form',
                'value_ar' => ['auto_reply' => (string) $merged['auto_reply_ar']],
                'value_en' => ['auto_reply' => (string) $merged['auto_reply_en']],
                'meta' => [
                    'show_company_field' => (bool) $merged['show_company_field'],
                    'show_phone_field' => (bool) $merged['show_phone_field'],
                    'show_branches_field' => (bool) $merged['show_branches_field'],
                    'show_employees_field' => (bool) $merged['show_employees_field'],
                    'show_plan_selector' => (bool) $merged['show_plan_selector'],
                    'notification_email' => strtolower(trim((string) $merged['notification_email'])),
                ],
                'updated_by' => $admin->id,
            ]
        );

        $this->cacheService->forgetPublicSite();

        $this->auditLogger->record(
            event: 'platform.contact_form_config.updated',
            actor: $admin,
            auditable: $setting,
            newValues: $merged,
            request: $request,
            tenantId: null,
        );

        return $this->getContactFormConfig();
    }
}
