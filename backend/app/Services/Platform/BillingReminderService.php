<?php

namespace App\Services\Platform;

use App\Core\Audit\AuditLogger;
use App\Core\Tenancy\TenantCacheService;
use App\Mail\PlatformInvoiceReminderMail;
use App\Models\EmailDeliveryLog;
use App\Models\PlatformInvoice;
use App\Models\PlatformSubscription;
use App\Models\SuperAdmin;
use App\Models\Tenant;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\ValidationException;

class BillingReminderService
{
    public function __construct(
        private readonly PlatformCacheService $platformCache,
        private readonly PlatformBillingService $billingService,
        private readonly PlatformMailService $mailService,
        private readonly TenantCacheService $tenantCache,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * Send an immediate manual payment reminder email with the direct tenant payment URL.
     */
    public function sendManualReminder(
        PlatformInvoice $invoice,
        SuperAdmin $actor,
        ?Request $request = null
    ): PlatformInvoice {
        if (! in_array($invoice->status, [PlatformInvoice::STATUS_ISSUED, PlatformInvoice::STATUS_OVERDUE], true)) {
            throw ValidationException::withMessages([
                'status' => ['Payment reminders can only be sent for issued or overdue invoices.'],
            ]);
        }

        return $this->dispatchReminder($invoice, $actor, $request);
    }

    /**
     * Execute the full daily billing automation cycle:
     * 1) Mark past-due issued invoices as overdue.
     * 2) Generate auto-renewal invoices for expiring active subscriptions & email direct pay link.
     * 3) Dispatch scheduled / overdue payment reminders (deduplicated within 24h & capped by max_reminders).
     * 4) Optionally auto-suspend tenants with overdue invoices past auto_suspend_overdue_days (disabled when 0).
     *
     * @return array{
     *   marked_overdue: int,
     *   renewal_invoices_created: int,
     *   reminders_sent: int,
     *   tenants_suspended: int,
     *   ran_at: string
     * }
     */
    public function runAutomationCycle(?SuperAdmin $actor = null, ?Request $request = null): array
    {
        $config = $this->platformCache->getBillingAutomationConfig();
        $today = now()->startOfDay();

        // 1) Transition past-due issued invoices to overdue
        $markedOverdue = PlatformInvoice::query()
            ->where('status', PlatformInvoice::STATUS_ISSUED)
            ->whereDate('due_date', '<', $today->toDateString())
            ->update([
                'status' => PlatformInvoice::STATUS_OVERDUE,
                'updated_at' => now(),
            ]);

        // 2) Auto-generate renewal invoices for active subscriptions expiring within window
        $renewalWindowEnd = now()->addDays($config['auto_renewal_days_before']);
        $expiringSubs = PlatformSubscription::query()
            ->with(['tenant', 'plan'])
            ->where('status', PlatformSubscription::STATUS_ACTIVE)
            ->where('auto_renew', true)
            ->whereNotNull('ends_at')
            ->where('ends_at', '<=', $renewalWindowEnd)
            ->where('ends_at', '>=', now()->subDays(1))
            ->get();

        $renewalInvoicesCreated = 0;
        $newlyGeneratedInvoiceIds = [];

        foreach ($expiringSubs as $sub) {
            if ($sub->tenant === null || $sub->plan === null) {
                continue;
            }

            $alreadyHasOpenRenewal = PlatformInvoice::query()
                ->where('tenant_id', $sub->tenant_id)
                ->where('invoice_purpose', PlatformInvoice::PURPOSE_RENEWAL)
                ->whereIn('status', [PlatformInvoice::STATUS_ISSUED, PlatformInvoice::STATUS_OVERDUE])
                ->where('created_at', '>=', now()->subDays(max(30, $config['auto_renewal_days_before'] + 7)))
                ->exists();

            if ($alreadyHasOpenRenewal) {
                continue;
            }

            $renewalInvoice = $this->billingService->createInvoice([
                'tenant_id' => $sub->tenant_id,
                'subscription_id' => $sub->id,
                'plan_id' => $sub->plan_id,
                'invoice_purpose' => PlatformInvoice::PURPOSE_RENEWAL,
                'billing_cycle' => $sub->billing_cycle,
                'currency' => $sub->currency ?: ($sub->plan->currency ?: 'SAR'),
                'tax_rate' => '15.0000',
                'issue_date' => $today->toDateString(),
                'due_date' => $sub->ends_at->toDateString(),
                'send_email' => true,
                'line_items' => [[
                    'description_ar' => "تجديد اشتراك {$sub->plan->name_ar} (".($sub->billing_cycle === 'yearly' ? 'سنوي' : 'شهري').')',
                    'description_en' => "Subscription Renewal — {$sub->plan->name_en} (".ucfirst($sub->billing_cycle).')',
                    'quantity' => '1.0000',
                    'unit_price' => (string) $sub->price_amount,
                ]],
                'notes_ar' => 'فاتورة تجديد تلقائية لضمان استمرار عمل منشأتكم دون انقطاع.',
                'notes_en' => 'Automatic renewal invoice to keep your company workspace running smoothly.',
            ], $actor, $request);

            $renewalInvoicesCreated++;
            $newlyGeneratedInvoiceIds[] = $renewalInvoice->id;
        }

        // 3) Send scheduled / overdue reminders with 24-hour anti-spam deduplication
        $remindersSent = 0;
        $scheduleDays = $config['reminder_schedule_days'];
        $maxReminders = $config['max_reminders_per_invoice'];
        $cutoff24h = now()->subHours(24);

        $openInvoices = PlatformInvoice::query()
            ->with('tenant')
            ->whereIn('status', [PlatformInvoice::STATUS_ISSUED, PlatformInvoice::STATUS_OVERDUE])
            ->where('reminder_count', '<', $maxReminders)
            ->where(static function ($q) use ($cutoff24h): void {
                $q->whereNull('last_reminded_at')
                    ->orWhere('last_reminded_at', '<=', $cutoff24h);
            })
            ->get();

        foreach ($openInvoices as $invoice) {
            if (in_array($invoice->id, $newlyGeneratedInvoiceIds, true)) {
                continue;
            }

            if ($invoice->due_date === null) {
                continue;
            }

            $isOverdue = $invoice->status === PlatformInvoice::STATUS_OVERDUE
                || $invoice->due_date->copy()->startOfDay()->lt($today);

            $daysUntilDue = (int) $today->diffInDays($invoice->due_date->copy()->startOfDay(), false);
            $matchesSchedule = $isOverdue || in_array($daysUntilDue, $scheduleDays, true);

            if (! $matchesSchedule) {
                continue;
            }

            $this->dispatchReminder($invoice, $actor, $request);
            $remindersSent++;
        }

        // 4) Optional auto-suspend when auto_suspend_overdue_days > 0
        $tenantsSuspended = 0;
        $suspendAfterDays = (int) $config['auto_suspend_overdue_days'];
        if ($suspendAfterDays > 0) {
            $suspendCutoff = $today->copy()->subDays($suspendAfterDays)->toDateString();

            $overdueTenantIds = PlatformInvoice::query()
                ->where('status', PlatformInvoice::STATUS_OVERDUE)
                ->whereDate('due_date', '<=', $suspendCutoff)
                ->distinct()
                ->pluck('tenant_id');

            foreach ($overdueTenantIds as $tenantId) {
                /** @var Tenant|null $tenant */
                $tenant = Tenant::query()->find($tenantId);
                if ($tenant === null || $tenant->status === Tenant::STATUS_SUSPENDED) {
                    continue;
                }

                $oldStatus = $tenant->status;
                $tenant->forceFill(['status' => Tenant::STATUS_SUSPENDED])->save();
                $this->tenantCache->forget($tenant);

                $this->auditLogger->record(
                    event: 'platform.tenant.auto_suspended_overdue',
                    actor: $actor,
                    auditable: $tenant,
                    oldValues: ['status' => $oldStatus],
                    newValues: ['status' => Tenant::STATUS_SUSPENDED, 'auto_suspend_overdue_days' => $suspendAfterDays],
                    request: $request,
                    tenantId: null,
                );

                $tenantsSuspended++;
            }
        }

        return [
            'marked_overdue' => $markedOverdue,
            'renewal_invoices_created' => $renewalInvoicesCreated,
            'reminders_sent' => $remindersSent,
            'tenants_suspended' => $tenantsSuspended,
            'ran_at' => now()->toIso8601String(),
        ];
    }

    private function dispatchReminder(
        PlatformInvoice $invoice,
        ?SuperAdmin $actor = null,
        ?Request $request = null
    ): PlatformInvoice {
        $invoice->loadMissing('tenant');
        $recipient = $invoice->recipient_email
            ?: ($invoice->tenant ? $this->billingService->resolveTenantOwnerEmail($invoice->tenant) : null);

        if (empty($recipient)) {
            throw ValidationException::withMessages([
                'recipient_email' => ['No recipient email is configured for this invoice.'],
            ]);
        }

        $paymentUrl = $this->billingService->buildTenantPaymentUrl($invoice);
        $isOverdue = $invoice->status === PlatformInvoice::STATUS_OVERDUE
            || ($invoice->due_date !== null && $invoice->due_date->copy()->startOfDay()->lt(now()->startOfDay()));
        $nextReminderNumber = ((int) $invoice->reminder_count) + 1;

        $provider = $this->mailService->applyRuntimeConfig();

        $mailable = new PlatformInvoiceReminderMail(
            invoiceId: $invoice->id,
            invoiceNumber: $invoice->invoice_number,
            tenantName: $invoice->tenant?->name ?? 'Company',
            dueDate: $invoice->due_date ? $invoice->due_date->format('Y-m-d') : now()->format('Y-m-d'),
            total: (string) $invoice->total,
            currency: $invoice->currency,
            paymentUrl: $paymentUrl,
            isOverdue: $isOverdue,
            reminderNumber: $nextReminderNumber,
        );

        Mail::to($recipient)->queue($mailable);

        $invoice->forceFill([
            'reminder_count' => $nextReminderNumber,
            'last_reminded_at' => now(),
        ])->save();

        $this->mailService->logDelivery(
            recipientEmail: $recipient,
            subject: $mailable->envelope()->subject ?? "Payment Reminder {$invoice->invoice_number}",
            templateKey: 'platform_invoice_reminder',
            status: EmailDeliveryLog::STATUS_QUEUED,
            tenantId: $invoice->tenant_id,
            provider: $provider,
            meta: [
                'invoice_id' => $invoice->id,
                'invoice_number' => $invoice->invoice_number,
                'reminder_number' => $nextReminderNumber,
                'payment_url' => $paymentUrl,
            ],
        );

        $this->auditLogger->record(
            event: 'platform.invoice.reminder_sent',
            actor: $actor,
            auditable: $invoice,
            newValues: [
                'invoice_number' => $invoice->invoice_number,
                'reminder_count' => $nextReminderNumber,
                'recipient_email' => $recipient,
                'payment_url' => $paymentUrl,
            ],
            request: $request,
            tenantId: null,
        );

        return $invoice->fresh(['tenant:id,name,slug,status,settings', 'plan:id,code,name_ar,name_en', 'subscription', 'planChangeRequest']) ?? $invoice;
    }
}
