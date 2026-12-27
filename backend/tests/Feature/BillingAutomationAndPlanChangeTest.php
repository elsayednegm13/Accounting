<?php

use App\Core\Tenancy\TenantContext;
use App\Mail\PlanChangeStatusMail;
use App\Mail\PlatformInvoiceMail;
use App\Mail\PlatformInvoiceReminderMail;
use App\Mail\PlatformPaymentReceiptMail;
use App\Models\Branch;
use App\Models\PaymentGateway;
use App\Models\Plan;
use App\Models\PlanChangeRequest;
use App\Models\PlatformInvoice;
use App\Models\PlatformSubscription;
use App\Models\SuperAdmin;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Platform\PlatformBillingService;
use App\Services\Platform\TenantFeatureService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Mail;

/**
 * Helper to create an isolated Super Admin + Tenant with Owner token and optional branches.
 *
 * @return array{admin: SuperAdmin, sa_token: string, tenant: Tenant, owner: User, tenant_token: string, headers: array<string, string>}
 */
function setupBillingTestActors(Plan $plan, string $slug, string $tenantStatus = Tenant::STATUS_ACTIVE, int $branchCount = 1): array
{
    $admin = SuperAdmin::query()->firstOrCreate(
        ['email' => 'billing-sa@accounting.local'],
        [
            'name' => 'Billing Admin',
            'password' => 'ChangeMe123!',
            'is_active' => true,
        ]
    );
    $saToken = $admin->createToken('sa-billing', ['super_admin'])->plainTextToken;

    $tenant = Tenant::query()->create([
        'name' => 'شركة '.$slug,
        'slug' => $slug,
        'status' => $tenantStatus,
        'plan_id' => $plan->id,
        'deployment_preset' => $plan->preset_type ?? TenantFeatureService::PRESET_FULL_SUITE,
        'features' => $plan->features ?? [],
        'subscription_ends_at' => now()->addDays(10),
    ]);

    $context = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);

    /** @var User $owner */
    $owner = $context->runForTenant($tenant, static function () use ($tenant, $slug, $rbac, $branchCount): User {
        $user = User::query()->create([
            'tenant_id' => $tenant->id,
            'name' => 'مالك الشركة',
            'email' => "owner@{$slug}.test",
            'password' => 'Password123!',
        ]);
        $rbac->provisionDefaultsForCurrentTenant($tenant, $user);

        // provisionDefaultsForCurrentTenant already creates 1 main branch (`MAIN`), so add any extra branches needed
        for ($i = 2; $i <= $branchCount; $i++) {
            Branch::query()->create([
                'tenant_id' => $tenant->id,
                'code' => 'BR-0'.$i,
                'name_ar' => "فرع {$i}",
                'name_en' => "Branch {$i}",
                'is_main' => false,
                'is_active' => true,
            ]);
        }

        return $user;
    });

    $tenantToken = $owner->createToken('tenant-billing', ['tenant:'.$tenant->id])->plainTextToken;

    return [
        'admin' => $admin,
        'sa_token' => $saToken,
        'tenant' => $tenant,
        'owner' => $owner,
        'tenant_token' => $tenantToken,
        'headers' => [
            'X-Tenant-Slug' => $tenant->slug,
            'Authorization' => 'Bearer '.$tenantToken,
        ],
    ];
}

it('executes instant self-serve plan upgrade with direct email pay link, atomic auto-upgrade, and idempotent payment protection', function (): void {
    Mail::fake();

    $starterPlan = Plan::query()->create([
        'code' => 'p17-starter',
        'preset_type' => TenantFeatureService::PRESET_FULL_SUITE,
        'name_ar' => 'الباقة الأساسية',
        'name_en' => 'Starter Plan',
        'price_monthly' => '200.0000',
        'price_yearly' => '2000.0000',
        'currency' => 'SAR',
        'quotas' => ['max_users' => 5, 'max_branches' => 1, 'max_registers' => 2, 'max_storage_mb' => 2048],
        'features' => TenantFeatureService::PRESETS[TenantFeatureService::PRESET_FULL_SUITE],
        'is_public' => true,
        'is_active' => true,
    ]);

    $enterprisePlan = Plan::query()->create([
        'code' => 'p17-enterprise',
        'preset_type' => TenantFeatureService::PRESET_FULL_SUITE,
        'name_ar' => 'باقة الشركات المتكاملة',
        'name_en' => 'Enterprise Suite',
        'price_monthly' => '600.0000',
        'price_yearly' => '6000.0000',
        'currency' => 'SAR',
        'quotas' => ['max_users' => 50, 'max_branches' => 10, 'max_registers' => 25, 'max_storage_mb' => 20480],
        'features' => TenantFeatureService::PRESETS[TenantFeatureService::PRESET_FULL_SUITE],
        'is_public' => true,
        'is_active' => true,
    ]);

    $ctx = setupBillingTestActors($starterPlan, 'upgrade-fast-co');
    $originalExpiry = $ctx['tenant']->subscription_ends_at->copy();

    // 1. Billing overview shows enterprise plan eligible for immediate self-serve upgrade
    $overview = $this->withHeaders($ctx['headers'])
        ->getJson('/api/v1/tenant/billing/overview')
        ->assertOk();

    expect($overview->json('data.allow_self_serve_upgrades'))->toBeTrue();

    // 2. Submit upgrade request -> auto_self_serve immediately issues invoice & emails direct pay URL
    $submit = $this->withHeaders($ctx['headers'])
        ->postJson('/api/v1/tenant/billing/plan-change-requests', [
            'requested_plan_id' => $enterprisePlan->id,
            'billing_cycle' => 'monthly',
        ])
        ->assertCreated();

    $submit->assertJsonPath('data.immediate_payment_required', true)
        ->assertJsonPath('data.request.approval_mode', PlanChangeRequest::MODE_AUTO_SELF_SERVE)
        ->assertJsonPath('data.request.status', PlanChangeRequest::STATUS_APPROVED_AWAITING_PAYMENT)
        ->assertJsonPath('data.invoice.subtotal', '600.0000')
        ->assertJsonPath('data.invoice.tax_amount', '90.0000')
        ->assertJsonPath('data.invoice.total', '690.0000');

    $invoiceId = (string) $submit->json('data.invoice.id');
    $requestId = (string) $submit->json('data.request.id');
    $expectedPath = "/billing/pay/{$invoiceId}?tenant=upgrade-fast-co";

    expect((string) $submit->json('data.payment_url'))->toContain($expectedPath);

    Mail::assertQueued(PlatformInvoiceMail::class, static function (PlatformInvoiceMail $mail) use ($expectedPath): bool {
        return $mail->hasTo('owner@upgrade-fast-co.test')
            && $mail->paymentUrl !== null
            && str_contains($mail->paymentUrl, $expectedPath);
    });

    // 3. Tenant pays invoice directly via sandbox gateway -> atomic upgrade + subscription extension + receipt mail
    $payRes = $this->withHeaders(array_merge($ctx['headers'], ['Idempotency-Key' => 'idem-upgrade-001']))
        ->postJson("/api/v1/tenant/billing/invoices/{$invoiceId}/pay", [
            'gateway_code' => PaymentGateway::CODE_SANDBOX,
        ])
        ->assertOk();

    $payRes->assertJsonPath('data.paid', true)
        ->assertJsonPath('data.idempotent_replay', false)
        ->assertJsonPath('data.invoice.status', PlatformInvoice::STATUS_PAID);

    $updatedTenant = Tenant::query()->findOrFail($ctx['tenant']->id);
    $updatedRequest = PlanChangeRequest::query()->findOrFail($requestId);

    expect($updatedTenant->plan_id)->toBe($enterprisePlan->id)
        ->and($updatedTenant->status)->toBe(Tenant::STATUS_ACTIVE)
        ->and($updatedTenant->subscription_ends_at->greaterThan($originalExpiry->copy()->addDays(25)))->toBeTrue()
        ->and($updatedRequest->status)->toBe(PlanChangeRequest::STATUS_COMPLETED)
        ->and($updatedRequest->completed_at)->not->toBeNull();

    $expiryAfterFirstPay = $updatedTenant->subscription_ends_at->toIso8601String();

    Mail::assertQueued(PlatformPaymentReceiptMail::class, 1);

    // 4. Duplicate payment call for the same invoice -> strict idempotency (no double extension, no second email)
    $replay = $this->withHeaders(array_merge($ctx['headers'], ['Idempotency-Key' => 'idem-upgrade-001']))
        ->postJson("/api/v1/tenant/billing/invoices/{$invoiceId}/pay", [
            'gateway_code' => PaymentGateway::CODE_SANDBOX,
        ])
        ->assertOk();

    $replay->assertJsonPath('data.paid', true)
        ->assertJsonPath('data.idempotent_replay', true);

    expect(Tenant::query()->findOrFail($ctx['tenant']->id)->subscription_ends_at->toIso8601String())
        ->toBe($expiryAfterFirstPay);

    Mail::assertQueued(PlatformPaymentReceiptMail::class, 1);
});

it('routes downgrades with quota conflicts to admin review, enforces conflict override & custom pricing, and honors global self-serve toggle', function (): void {
    Mail::fake();

    $smallPlan = Plan::query()->create([
        'code' => 'p17-small',
        'preset_type' => TenantFeatureService::PRESET_FULL_SUITE,
        'name_ar' => 'الباقة الصغيرة',
        'name_en' => 'Small Plan',
        'price_monthly' => '150.0000',
        'price_yearly' => '1500.0000',
        'currency' => 'SAR',
        'quotas' => ['max_users' => 5, 'max_branches' => 1, 'max_registers' => 1, 'max_storage_mb' => 1024],
        'features' => TenantFeatureService::PRESETS[TenantFeatureService::PRESET_FULL_SUITE],
        'is_public' => true,
        'is_active' => true,
    ]);

    $bigPlan = Plan::query()->create([
        'code' => 'p17-big',
        'preset_type' => TenantFeatureService::PRESET_FULL_SUITE,
        'name_ar' => 'الباقة الكبيرة',
        'name_en' => 'Big Plan',
        'price_monthly' => '500.0000',
        'price_yearly' => '5000.0000',
        'currency' => 'SAR',
        'quotas' => ['max_users' => 30, 'max_branches' => 5, 'max_registers' => 10, 'max_storage_mb' => 10240],
        'features' => TenantFeatureService::PRESETS[TenantFeatureService::PRESET_FULL_SUITE],
        'is_public' => true,
        'is_active' => true,
    ]);

    $ultraPlan = Plan::query()->create([
        'code' => 'p17-ultra',
        'preset_type' => TenantFeatureService::PRESET_FULL_SUITE,
        'name_ar' => 'الباقة الشاملة',
        'name_en' => 'Ultra Plan',
        'price_monthly' => '900.0000',
        'price_yearly' => '9000.0000',
        'currency' => 'SAR',
        'quotas' => ['max_users' => 100, 'max_branches' => 20, 'max_registers' => 50, 'max_storage_mb' => 51200],
        'features' => TenantFeatureService::PRESETS[TenantFeatureService::PRESET_FULL_SUITE],
        'is_public' => true,
        'is_active' => true,
    ]);

    // Tenant currently has 2 active branches on Big Plan -> downgrading to Small Plan (max_branches=1) triggers conflict
    $ctx = setupBillingTestActors($bigPlan, 'downgrade-check-co', Tenant::STATUS_ACTIVE, 2);

    $downRes = $this->withHeaders($ctx['headers'])
        ->postJson('/api/v1/tenant/billing/plan-change-requests', [
            'requested_plan_id' => $smallPlan->id,
            'billing_cycle' => 'monthly',
            'tenant_notes' => 'نرغب في تقليص الباقة حالياً',
        ])
        ->assertCreated();

    $downRes->assertJsonPath('data.immediate_payment_required', false)
        ->assertJsonPath('data.request.change_type', PlanChangeRequest::TYPE_DOWNGRADE)
        ->assertJsonPath('data.request.approval_mode', PlanChangeRequest::MODE_ADMIN_REVIEW)
        ->assertJsonPath('data.request.status', PlanChangeRequest::STATUS_PENDING);

    $conflicts = $downRes->json('data.request.quota_conflicts');
    expect($conflicts)->toBeArray()
        ->and(collect($conflicts)->firstWhere('metric', 'branches'))->toMatchArray([
            'metric' => 'branches',
            'current' => 2,
            'target_limit' => 1,
        ]);

    $pcrId = (string) $downRes->json('data.request.id');

    // Super Admin approval WITHOUT force_with_quota_conflicts -> rejected with 422
    $this->withHeader('Authorization', 'Bearer '.$ctx['sa_token'])
        ->postJson("/api/v1/super-admin/plan-change-requests/{$pcrId}/approve", [
            'custom_subtotal' => '120.0000',
        ])
        ->assertUnprocessable();

    // Super Admin approval WITH force_with_quota_conflicts + custom discount subtotal -> succeeds with exact bcmath 15% VAT
    $approveRes = $this->withHeader('Authorization', 'Bearer '.$ctx['sa_token'])
        ->postJson("/api/v1/super-admin/plan-change-requests/{$pcrId}/approve", [
            'force_with_quota_conflicts' => true,
            'custom_subtotal' => '120.0000',
            'admin_notes' => 'خصم خاص معتمد للعميل',
        ])
        ->assertOk();

    $approveRes->assertJsonPath('data.request.status', PlanChangeRequest::STATUS_APPROVED_AWAITING_PAYMENT)
        ->assertJsonPath('data.request.custom_price_override', '120.0000')
        ->assertJsonPath('data.invoice.subtotal', '120.0000')
        ->assertJsonPath('data.invoice.tax_amount', '18.0000')
        ->assertJsonPath('data.invoice.total', '138.0000');

    Mail::assertQueued(PlatformInvoiceMail::class, 1);

    // Cancel that open request from tenant side so we can test the global self-serve toggle
    $this->withHeaders($ctx['headers'])
        ->postJson("/api/v1/tenant/billing/plan-change-requests/{$pcrId}/cancel")
        ->assertOk()
        ->assertJsonPath('data.request.status', PlanChangeRequest::STATUS_CANCELLED);

    // Disable global allow_self_serve_upgrades -> even a clean upgrade to Ultra Plan goes to admin_review (pending)
    $this->withHeader('Authorization', 'Bearer '.$ctx['sa_token'])
        ->putJson('/api/v1/super-admin/billing/automation-settings', [
            'allow_self_serve_upgrades' => false,
        ])
        ->assertOk()
        ->assertJsonPath('data.config.allow_self_serve_upgrades', false);

    $manualUpgrade = $this->withHeaders($ctx['headers'])
        ->postJson('/api/v1/tenant/billing/plan-change-requests', [
            'requested_plan_id' => $ultraPlan->id,
            'billing_cycle' => 'monthly',
        ])
        ->assertCreated();

    $manualUpgrade->assertJsonPath('data.immediate_payment_required', false)
        ->assertJsonPath('data.request.approval_mode', PlanChangeRequest::MODE_ADMIN_REVIEW)
        ->assertJsonPath('data.request.status', PlanChangeRequest::STATUS_PENDING);

    // Reject flow sends PlanChangeStatusMail
    $upgradeId = (string) $manualUpgrade->json('data.request.id');
    $this->withHeader('Authorization', 'Bearer '.$ctx['sa_token'])
        ->postJson("/api/v1/super-admin/plan-change-requests/{$upgradeId}/reject", [
            'reason' => 'يرجى التواصل مع مدير الحساب لتخصيص العقد السنوي',
        ])
        ->assertOk()
        ->assertJsonPath('data.request.status', PlanChangeRequest::STATUS_REJECTED);

    Mail::assertQueued(PlanChangeStatusMail::class, 1);
});

it('auto-reactivates suspended tenants upon bank receipt approval and runs scheduled/manual billing reminders with 24h deduplication', function (): void {
    Mail::fake();

    $plan = Plan::query()->create([
        'code' => 'p17-standard',
        'name_ar' => 'باقة الأعمال',
        'name_en' => 'Business Plan',
        'price_monthly' => '300.0000',
        'price_yearly' => '3000.0000',
        'currency' => 'SAR',
        'is_public' => true,
        'is_active' => true,
    ]);

    // 1) Suspended tenant uploads bank receipt on its unpaid invoice -> Super Admin approves -> auto-reactivated to active
    $suspendedCtx = setupBillingTestActors($plan, 'suspended-recover-co', Tenant::STATUS_SUSPENDED);
    /** @var PlatformInvoice $suspendedInvoice */
    $suspendedInvoice = app(PlatformBillingService::class)->createInvoice([
        'tenant_id' => $suspendedCtx['tenant']->id,
        'plan_id' => $plan->id,
        'due_date' => now()->subDays(2)->toDateString(),
        'send_email' => false,
    ], $suspendedCtx['admin']);

    // Upload private bank receipt while suspended (billing recovery path allowed, operational routes remain 403)
    $this->withHeaders($suspendedCtx['headers'])
        ->post("/api/v1/tenant/billing/invoices/{$suspendedInvoice->id}/bank-receipt", [
            'receipt' => UploadedFile::fake()->create('transfer-slip.pdf', 120, 'application/pdf'),
        ])
        ->assertOk()
        ->assertJsonPath('data.invoice.bank_transfer_status', PlatformInvoice::BANK_PENDING_REVIEW);

    // Super Admin previews receipt cleanly with nosniff
    $this->withHeader('Authorization', 'Bearer '.$suspendedCtx['sa_token'])
        ->get("/api/v1/super-admin/invoices/{$suspendedInvoice->id}/receipt")
        ->assertOk()
        ->assertHeader('X-Content-Type-Options', 'nosniff');

    // Super Admin approves bank transfer -> invoice paid & suspended tenant automatically restored to active!
    $this->withHeader('Authorization', 'Bearer '.$suspendedCtx['sa_token'])
        ->postJson("/api/v1/super-admin/invoices/{$suspendedInvoice->id}/approve-bank", [
            'payment_reference' => 'BANK-RECOVER-881',
        ])
        ->assertOk()
        ->assertJsonPath('data.invoice.status', PlatformInvoice::STATUS_PAID)
        ->assertJsonPath('data.invoice.bank_transfer_status', PlatformInvoice::BANK_APPROVED);

    expect(Tenant::query()->findOrFail($suspendedCtx['tenant']->id)->status)->toBe(Tenant::STATUS_ACTIVE);
    Mail::assertQueued(PlatformPaymentReceiptMail::class, 1);

    // 2) Scheduled automation & manual reminders test
    $activeCtx = setupBillingTestActors($plan, 'reminder-cycle-co', Tenant::STATUS_ACTIVE);

    // Expiring active subscription (ends in 5 days, within default 7-day auto_renewal_days_before window)
    PlatformSubscription::query()->create([
        'tenant_id' => $activeCtx['tenant']->id,
        'plan_id' => $plan->id,
        'billing_cycle' => PlatformSubscription::CYCLE_MONTHLY,
        'status' => PlatformSubscription::STATUS_ACTIVE,
        'price_amount' => '300.0000',
        'currency' => 'SAR',
        'starts_at' => now()->subDays(25),
        'ends_at' => now()->addDays(5),
        'auto_renew' => true,
    ]);

    // Past-due issued invoice -> should be flipped to overdue AND receive a reminder email
    $pastDueInvoice = app(PlatformBillingService::class)->createInvoice([
        'tenant_id' => $activeCtx['tenant']->id,
        'plan_id' => $plan->id,
        'issue_date' => now()->subDays(10)->toDateString(),
        'due_date' => now()->subDays(3)->toDateString(),
        'send_email' => false,
    ], $activeCtx['admin']);

    // Run Artisan command first time
    expect(Artisan::call('platform:process-billing-reminders'))->toBe(0);

    $pastDueFresh = PlatformInvoice::query()->findOrFail($pastDueInvoice->id);
    expect($pastDueFresh->status)->toBe(PlatformInvoice::STATUS_OVERDUE)
        ->and($pastDueFresh->reminder_count)->toBe(1)
        ->and($pastDueFresh->last_reminded_at)->not->toBeNull();

    $renewalCount = PlatformInvoice::query()
        ->where('tenant_id', $activeCtx['tenant']->id)
        ->where('invoice_purpose', PlatformInvoice::PURPOSE_RENEWAL)
        ->count();
    expect($renewalCount)->toBe(1);

    Mail::assertQueued(PlatformInvoiceReminderMail::class, static function (PlatformInvoiceReminderMail $mail) use ($pastDueInvoice): bool {
        return str_contains($mail->paymentUrl, "/billing/pay/{$pastDueInvoice->id}?tenant=reminder-cycle-co")
            && $mail->isOverdue === true;
    });

    // Run automation cycle a second time immediately via Super Admin endpoint -> 0 duplicate renewals & 0 duplicate reminders (24h dedup)
    $secondRun = $this->withHeader('Authorization', 'Bearer '.$activeCtx['sa_token'])
        ->postJson('/api/v1/super-admin/billing/run-reminders')
        ->assertOk();

    $secondRun->assertJsonPath('data.marked_overdue', 0)
        ->assertJsonPath('data.renewal_invoices_created', 0)
        ->assertJsonPath('data.reminders_sent', 0);

    // Manual reminder by Super Admin always works on open/overdue invoices and increments reminder_count
    $this->withHeader('Authorization', 'Bearer '.$activeCtx['sa_token'])
        ->postJson("/api/v1/super-admin/invoices/{$pastDueInvoice->id}/send-reminder")
        ->assertOk()
        ->assertJsonPath('data.invoice.reminder_count', 2);
});
