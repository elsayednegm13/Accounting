<?php

use App\Mail\LeadReplyMail;
use App\Mail\PlatformInvoiceMail;
use App\Mail\QuoteRequestAckMail;
use App\Models\ContactLead;
use App\Models\Plan;
use App\Models\SuperAdmin;
use App\Models\SuperAdminNotification;
use App\Models\Tenant;
use Illuminate\Support\Facades\Mail;

function makeLeadsAdminAndPlan(): array
{
    $admin = SuperAdmin::query()->create([
        'name' => 'Leads Super Admin',
        'email' => 'leads-sa@platform.test',
        'password' => 'SuperPass123!',
        'is_active' => true,
    ]);

    $plan = Plan::query()->create([
        'code' => 'enterprise-fnb',
        'name_ar' => 'باقة المطاعم المتكاملة',
        'name_en' => 'F&B Enterprise',
        'price_monthly' => '799.0000',
        'price_yearly' => '7990.0000',
        'currency' => 'SAR',
        'trial_days' => 14,
        'is_public' => true,
        'is_active' => true,
        'quotas' => ['max_users' => 50, 'max_branches' => 10, 'max_registers' => 25, 'max_storage_mb' => 51200],
        'features' => ['accounting_core' => true, 'pos_retail' => true, 'pos_fnb' => true, 'inventory' => true],
    ]);

    $token = $admin->createToken('sa-leads', ['guard:super_admin'])->plainTextToken;

    return [$admin, $token, $plan];
}

it('captures quote requests and public contacts into contact_leads, creates unread Super Admin notifications, replies, converts to invoice, updates form config, and marks notifications read', function (): void {
    Mail::fake();

    [$admin, $saToken, $plan] = makeLeadsAdminAndPlan();
    $headers = ['Authorization' => 'Bearer '.$saToken];

    // 1. Public quote request -> creates ContactLead + queues QuoteRequestAckMail + notifies Super Admin
    $quoteRes = $this->postJson('/api/v1/public/quote-requests', [
        'name' => 'فهد السبيعي',
        'email' => 'fahad@almas-group.test',
        'phone' => '+966550001122',
        'company_name' => 'مجموعة الماس للمطاعم',
        'employees_count' => '25-50',
        'branches_count' => 8,
        'interested_plan_id' => $plan->id,
        'subject' => 'عرض سعر سنوي لثمانية فروع',
        'message' => 'نحتاج عرض سعر مخصص يشمل التدريب ونقاط البيع وشاشة المطبخ.',
    ])->assertCreated();

    $leadId = $quoteRes->json('data.lead.id');
    expect($quoteRes->json('data.lead.lead_number'))->toStartWith('LEAD-');
    expect($quoteRes->json('data.lead.inquiry_type'))->toBe(ContactLead::TYPE_QUOTE_REQUEST);

    Mail::assertQueued(QuoteRequestAckMail::class, static fn (QuoteRequestAckMail $m): bool => $m->hasTo('fahad@almas-group.test'));

    // 2. Existing POST /api/v1/public/contact MUST preserve exact 201 + ticket_number contract AND record lead + notification
    $contactRes = $this->postJson('/api/v1/public/contact', [
        'requester_name' => 'عبدالله الشهري',
        'requester_email' => 'abdullah@visitor.test',
        'department' => 'sales',
        'subject' => 'استفسار عن الباقة السنوية',
        'message' => 'هل يوجد خصم للاشتراك السنوي للشركات الناشئة؟',
    ])->assertCreated();

    expect($contactRes->json('data.ticket.ticket_number'))->toStartWith('TKT-');
    expect(ContactLead::query()->where('email', 'abdullah@visitor.test')->exists())->toBeTrue();

    // 3. Super Admin notifications endpoint shows both unread notifications
    $notifRes = $this->getJson('/api/v1/super-admin/notifications', $headers)->assertOk();
    expect($notifRes->json('data.unread_count'))->toBeGreaterThanOrEqual(2);
    $firstNotifId = $notifRes->json('data.notifications.0.id');

    // Mark single notification read
    $this->postJson("/api/v1/super-admin/notifications/{$firstNotifId}/read", [], $headers)->assertOk();
    expect(SuperAdminNotification::query()->find($firstNotifId)?->read_at)->not->toBeNull();

    // Mark all read
    $this->postJson('/api/v1/super-admin/notifications/read-all', [], $headers)->assertOk();
    $this->getJson('/api/v1/super-admin/notifications', $headers)
        ->assertOk()
        ->assertJsonPath('data.unread_count', 0);

    // 4. Super Admin replies directly to lead via queued LeadReplyMail
    $this->postJson("/api/v1/super-admin/leads/{$leadId}/reply", [
        'subject' => 'عرض السعر المخصص لمجموعة الماس',
        'body' => 'يسعدنا تقديم عرض سنوي خاص بقيمة 7500 ريال غير شامل الضريبة.',
        'status' => ContactLead::STATUS_QUOTED,
    ], $headers)
        ->assertOk()
        ->assertJsonPath('data.lead.status', ContactLead::STATUS_QUOTED);

    Mail::assertQueued(LeadReplyMail::class, static fn (LeadReplyMail $m): bool => $m->hasTo('fahad@almas-group.test'));

    // 5. Super Admin converts lead directly into Company + Subscription + Invoice (auto-emailed)
    $convertRes = $this->postJson("/api/v1/super-admin/leads/{$leadId}/convert-to-invoice", [
        'plan_id' => $plan->id,
        'billing_cycle' => 'yearly',
        'custom_price' => '7500.0000',
        'company_name' => 'مجموعة الماس للمطاعم',
        'slug' => 'almas-dining',
        'admin_password' => 'StrongPass123!',
        'send_email' => true,
    ], $headers)->assertCreated();

    expect($convertRes->json('data.lead.status'))->toBe(ContactLead::STATUS_CONVERTED);
    expect($convertRes->json('data.invoice.subtotal'))->toBe('7500.0000');
    expect($convertRes->json('data.invoice.tax_amount'))->toBe('1125.0000');
    expect($convertRes->json('data.invoice.total'))->toBe('8625.0000');
    expect(Tenant::query()->where('slug', 'almas-dining')->exists())->toBeTrue();

    Mail::assertQueued(PlatformInvoiceMail::class, static fn (PlatformInvoiceMail $m): bool => $m->hasTo('fahad@almas-group.test'));

    // 6. Update website contact form config and confirm persistence
    $this->putJson('/api/v1/super-admin/contact-form-config', [
        'show_company_field' => true,
        'show_phone_field' => true,
        'show_branches_field' => false,
        'show_employees_field' => true,
        'show_plan_selector' => true,
        'notification_email' => 'enterprise@accounting.local',
        'auto_reply_ar' => 'شكراً لتواصلك، سيتصل بك مستشار المبيعات قريباً.',
        'auto_reply_en' => 'Thank you! A sales advisor will contact you shortly.',
    ], $headers)
        ->assertOk()
        ->assertJsonPath('data.config.show_branches_field', false)
        ->assertJsonPath('data.config.notification_email', 'enterprise@accounting.local');
});
