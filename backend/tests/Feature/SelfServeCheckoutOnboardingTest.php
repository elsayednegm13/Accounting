<?php

use App\Mail\OnboardingReadyMail;
use App\Mail\PlatformInvoiceMail;
use App\Models\CheckoutSession;
use App\Models\Plan;
use App\Models\PlatformInvoice;
use App\Models\PlatformSubscription;
use App\Models\SuperAdmin;
use App\Models\SuperAdminNotification;
use App\Models\Tenant;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Mail;

function makeCheckoutPlanAndAdmin(): array
{
    $admin = SuperAdmin::query()->create([
        'name' => 'Onboarding Admin',
        'email' => 'onb-admin@platform.test',
        'password' => 'SuperPass123!',
        'is_active' => true,
    ]);

    $plan = Plan::query()->create([
        'code' => 'retail-growth',
        'name_ar' => 'باقة النمو والتجزئة',
        'name_en' => 'Retail Growth Plan',
        'price_monthly' => '400.0000',
        'price_yearly' => '4000.0000',
        'currency' => 'SAR',
        'trial_days' => 14,
        'is_public' => true,
        'is_active' => true,
        'quotas' => ['max_users' => 10, 'max_branches' => 3, 'max_registers' => 5, 'max_storage_mb' => 4096],
        'features' => ['accounting_core' => true, 'pos_retail' => true, 'inventory' => true],
    ]);

    $saToken = $admin->createToken('sa-onb', ['guard:super_admin'])->plainTextToken;

    return [$admin, $saToken, $plan];
}

it('executes full self-serve sandbox checkout, slug validation, tenant provisioning, single-use onboarding token, and single-use handoff login', function (): void {
    Mail::fake();

    [, , $plan] = makeCheckoutPlanAndAdmin();

    // 1. Create checkout session with Idempotency-Key (400.0000 + 15% = 460.0000)
    $idemKey = 'idem-checkout-001';
    $sessionRes = $this->postJson('/api/v1/public/checkout/sessions', [
        'plan_id' => $plan->id,
        'billing_cycle' => 'monthly',
        'gateway_code' => 'sandbox',
        'payer_name' => 'طارق العتيبي',
        'payer_email' => 'tariq@noor-retail.test',
    ], ['Idempotency-Key' => $idemKey])->assertCreated();

    $sessionToken = $sessionRes->json('data.session.session_token');
    expect($sessionRes->json('data.session.subtotal'))->toBe('400.0000');
    expect($sessionRes->json('data.session.tax_amount'))->toBe('60.0000');
    expect($sessionRes->json('data.session.total'))->toBe('460.0000');

    // Replay with same Idempotency-Key returns same session without duplicate
    $replayRes = $this->postJson('/api/v1/public/checkout/sessions', [
        'plan_id' => $plan->id,
        'billing_cycle' => 'monthly',
        'gateway_code' => 'sandbox',
    ], ['Idempotency-Key' => $idemKey])->assertOk();
    expect($replayRes->json('data.session.session_token'))->toBe($sessionToken);
    expect($replayRes->json('data.idempotent_replay'))->toBeTrue();

    // 2. Confirm sandbox payment and obtain single-use onboarding_token
    $confirmRes = $this->postJson("/api/v1/public/checkout/sessions/{$sessionToken}/confirm", [
        'payer_name' => 'طارق العتيبي',
        'payer_email' => 'tariq@noor-retail.test',
    ])->assertOk();

    $onboardingToken = $confirmRes->json('data.onboarding_token');
    expect($onboardingToken)->toStartWith('onb_');

    // 3. Check slug availability: reserved subdomain rejected, valid slug accepted
    $this->getJson('/api/v1/public/onboarding/check-slug?slug=superadmin')
        ->assertOk()
        ->assertJsonPath('data.available', false)
        ->assertJsonPath('data.reason', 'reserved');

    $this->getJson('/api/v1/public/onboarding/check-slug?slug=noor-retail')
        ->assertOk()
        ->assertJsonPath('data.available', true);

    // 4. Complete onboarding -> provisions tenant, active subscription, paid invoice, queued mail, and 2-min handoff token
    $completeRes = $this->postJson('/api/v1/public/onboarding/complete', [
        'onboarding_token' => $onboardingToken,
        'company_name' => 'شركة نور للتجزئة',
        'slug' => 'noor-retail',
        'industry_template' => 'retail',
        'admin_name' => 'طارق العتيبي',
        'admin_email' => 'tariq@noor-retail.test',
        'admin_password' => 'StrongPass123!',
    ])->assertCreated();

    $handoffToken = $completeRes->json('data.handoff_token');
    $invoiceNumber = $completeRes->json('data.invoice_number');
    expect($completeRes->json('data.tenant_slug'))->toBe('noor-retail');
    expect($handoffToken)->toStartWith('hnd_');
    expect($invoiceNumber)->toStartWith('PINV-');

    $tenant = Tenant::query()->where('slug', 'noor-retail')->first();
    expect($tenant)->not->toBeNull();
    expect($tenant->status)->toBe(Tenant::STATUS_ACTIVE);

    expect(PlatformSubscription::query()->where('tenant_id', $tenant->id)->where('status', 'active')->exists())->toBeTrue();
    expect(PlatformInvoice::query()->where('tenant_id', $tenant->id)->where('status', 'paid')->exists())->toBeTrue();

    Mail::assertQueued(PlatformInvoiceMail::class, static fn (PlatformInvoiceMail $m): bool => $m->hasTo('tariq@noor-retail.test'));

    // 5. Reusing onboarding_token MUST fail with 422
    $this->postJson('/api/v1/public/onboarding/complete', [
        'onboarding_token' => $onboardingToken,
        'company_name' => 'Duplicate Attempt',
        'slug' => 'noor-retail-2',
        'admin_name' => 'Dup',
        'admin_email' => 'dup@noor-retail.test',
        'admin_password' => 'StrongPass123!',
    ])->assertStatus(422);

    // 6. Exchange one-time handoff token for real Sanctum Bearer token on target tenant
    $handoffRes = $this->postJson('/api/v1/tenant/auth/handoff-exchange', [
        'token' => $handoffToken,
    ], ['X-Tenant-Slug' => 'noor-retail'])->assertOk();

    $bearerToken = $handoffRes->json('data.token');
    expect($bearerToken)->not->toBeEmpty();

    // Immediately load tenant bootstrap using the exchanged Bearer token
    $this->getJson('/api/v1/tenant/bootstrap', [
        'Authorization' => 'Bearer '.$bearerToken,
        'X-Tenant-Slug' => 'noor-retail',
    ])
        ->assertOk()
        ->assertJsonPath('data.tenant.slug', 'noor-retail')
        ->assertJsonPath('data.user.email', 'tariq@noor-retail.test');

    // 7. Reusing handoff token a second time MUST fail with 422
    $this->postJson('/api/v1/tenant/auth/handoff-exchange', [
        'token' => $handoffToken,
    ], ['X-Tenant-Slug' => 'noor-retail'])->assertStatus(422);
});

it('completes bank transfer receipt upload, Super Admin notification & approval, onboarding email, and company provisioning', function (): void {
    Mail::fake();

    [$admin, $saToken, $plan] = makeCheckoutPlanAndAdmin();
    $saHeaders = ['Authorization' => 'Bearer '.$saToken];

    // 1. Create bank_transfer checkout session
    $sessionRes = $this->postJson('/api/v1/public/checkout/sessions', [
        'plan_id' => $plan->id,
        'billing_cycle' => 'yearly',
        'gateway_code' => 'bank_transfer',
    ])->assertCreated();

    $sessionId = $sessionRes->json('data.session.id');
    $sessionToken = $sessionRes->json('data.session.session_token');

    // 2. Upload bank transfer receipt
    $receipt = UploadedFile::fake()->create('transfer-receipt.pdf', 120, 'application/pdf');
    $this->post("/api/v1/public/checkout/sessions/{$sessionToken}/bank-receipt", [
        'payer_name' => 'نورة القحطاني',
        'payer_email' => 'noura@qahwa-house.test',
        'payer_phone' => '+966501112233',
        'receipt' => $receipt,
    ], ['Accept' => 'application/json'])
        ->assertOk()
        ->assertJsonPath('data.session.status', CheckoutSession::STATUS_AWAITING_BANK_APPROVAL);

    // Super Admin receives immediate notification
    expect(
        SuperAdminNotification::query()
            ->where('super_admin_id', $admin->id)
            ->where('type', SuperAdminNotification::TYPE_BANK_TRANSFER_PENDING)
            ->whereNull('read_at')
            ->exists()
    )->toBeTrue();

    // Super Admin can preview uploaded receipt safely
    $this->get("/api/v1/super-admin/checkout-sessions/{$sessionId}/receipt", $saHeaders)->assertOk();

    // 3. Super Admin approves transfer -> queues OnboardingReadyMail with token
    $this->postJson("/api/v1/super-admin/checkout-sessions/{$sessionId}/approve-bank", [], $saHeaders)
        ->assertOk()
        ->assertJsonPath('data.emailed_to', 'noura@qahwa-house.test');

    $capturedToken = '';
    Mail::assertQueued(OnboardingReadyMail::class, static function (OnboardingReadyMail $mail) use (&$capturedToken): bool {
        $capturedToken = $mail->onboardingToken;

        return $mail->hasTo('noura@qahwa-house.test') && str_starts_with($mail->onboardingToken, 'onb_');
    });

    expect($capturedToken)->toStartWith('onb_');

    // 4. Customer completes onboarding using the emailed token
    $this->postJson('/api/v1/public/onboarding/complete', [
        'onboarding_token' => $capturedToken,
        'company_name' => 'بيت القهوة المختصة',
        'slug' => 'qahwa-house',
        'industry_template' => 'fnb',
        'admin_name' => 'نورة القحطاني',
        'admin_email' => 'noura@qahwa-house.test',
        'admin_password' => 'StrongPass123!',
    ])
        ->assertCreated()
        ->assertJsonPath('data.tenant_slug', 'qahwa-house');

    expect(Tenant::query()->where('slug', 'qahwa-house')->where('status', Tenant::STATUS_ACTIVE)->exists())->toBeTrue();
});
