<?php

use App\Core\Tenancy\TenantContext;
use App\Mail\PlatformInvoiceMail;
use App\Mail\PlatformTestMail;
use App\Models\EmailDeliveryLog;
use App\Models\PaymentGateway;
use App\Models\Plan;
use App\Models\PlatformInvoice;
use App\Models\PlatformMailConfig;
use App\Models\PlatformSubscription;
use App\Models\SuperAdmin;
use App\Models\Tenant;
use App\Models\User;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;

function makeBillingAdminAndToken(): array
{
    $admin = SuperAdmin::query()->create([
        'name' => 'Commerce Super Admin',
        'email' => 'commerce-sa@platform.test',
        'password' => 'SuperPass123!',
        'is_active' => true,
    ]);

    $token = $admin->createToken('sa-commerce', ['guard:super_admin'])->plainTextToken;

    return [$admin, $token];
}

function makePlanAndTwoTenants(): array
{
    $plan = Plan::query()->create([
        'code' => 'biz-plan',
        'name_ar' => 'باقة الأعمال',
        'name_en' => 'Business Plan',
        'price_monthly' => '500.0000',
        'price_yearly' => '5000.0000',
        'currency' => 'SAR',
        'trial_days' => 14,
        'is_public' => true,
        'is_active' => true,
        'quotas' => ['max_users' => 10, 'max_branches' => 2, 'max_registers' => 2, 'max_storage_mb' => 2048],
        'features' => ['accounting_core' => true, 'pos_retail' => true],
    ]);

    $tenantA = Tenant::query()->create([
        'name' => 'شركة ألفا',
        'slug' => 'alpha-co',
        'status' => Tenant::STATUS_TRIAL,
        'plan_id' => $plan->id,
        'currency' => 'SAR',
        'features' => $plan->features,
    ]);

    $tenantB = Tenant::query()->create([
        'name' => 'شركة بيتا',
        'slug' => 'beta-co',
        'status' => Tenant::STATUS_ACTIVE,
        'plan_id' => $plan->id,
        'currency' => 'SAR',
        'features' => $plan->features,
    ]);

    /** @var TenantContext $ctx */
    $ctx = app(TenantContext::class);
    /** @var TenantRbacService $rbac */
    $rbac = app(TenantRbacService::class);

    $userA = $ctx->runForTenant($tenantA, static function () use ($tenantA, $rbac): User {
        $u = User::query()->create([
            'name' => 'مالك ألفا',
            'email' => 'owner@alpha.test',
            'password' => 'Password123!',
            'is_active' => true,
        ]);
        $u->forceFill(['email_verified_at' => now()])->save();
        $rbac->provisionDefaultsForCurrentTenant($tenantA, $u);

        return $u;
    });

    $userB = $ctx->runForTenant($tenantB, static function () use ($tenantB, $rbac): User {
        $u = User::query()->create([
            'name' => 'مالك بيتا',
            'email' => 'owner@beta.test',
            'password' => 'Password123!',
            'is_active' => true,
        ]);
        $u->forceFill(['email_verified_at' => now()])->save();
        $rbac->provisionDefaultsForCurrentTenant($tenantB, $u);

        return $u;
    });

    return [$plan, $tenantA, $userA, $tenantB, $userB];
}

it('issues a 15% VAT platform invoice with exact NUMERIC(18,4), generates real Gotenberg PDF, emails via queue, logs delivery, and activates subscription on payment', function (): void {
    Mail::fake();

    [, $saToken] = makeBillingAdminAndToken();
    [$plan, $tenantA, $userA, $tenantB, $userB] = makePlanAndTwoTenants();
    $headers = ['Authorization' => 'Bearer '.$saToken];

    // 1. Create a trial subscription for Tenant A
    $subRes = $this->postJson('/api/v1/super-admin/subscriptions', [
        'tenant_id' => $tenantA->id,
        'plan_id' => $plan->id,
        'billing_cycle' => 'monthly',
        'status' => 'trial',
        'price_amount' => '500.0000',
    ], $headers)->assertCreated();

    $subscriptionId = $subRes->json('data.subscription.id');

    // 2. Issue Platform Invoice with send_email = true (500.0000 + 15% = 575.0000)
    $invRes = $this->postJson('/api/v1/super-admin/invoices', [
        'tenant_id' => $tenantA->id,
        'subscription_id' => $subscriptionId,
        'plan_id' => $plan->id,
        'billing_cycle' => 'monthly',
        'tax_rate' => '15.0000',
        'send_email' => true,
        'line_items' => [
            [
                'description_ar' => 'اشتراك باقة الأعمال - شهري',
                'description_en' => 'Business Plan - Monthly',
                'quantity' => '1',
                'unit_price' => '500.0000',
            ],
        ],
    ], $headers)->assertCreated();

    $invoiceId = $invRes->json('data.invoice.id');
    expect($invRes->json('data.invoice.subtotal'))->toBe('500.0000');
    expect($invRes->json('data.invoice.tax_amount'))->toBe('75.0000');
    expect($invRes->json('data.invoice.total'))->toBe('575.0000');
    expect($invRes->json('data.invoice.recipient_email'))->toBe('owner@alpha.test');
    expect($invRes->json('data.invoice.zatca_qr_tlv'))->not->toBeEmpty();
    expect($invRes->json('data.invoice.last_emailed_at'))->not->toBeNull();

    // 3. Verify PlatformInvoiceMail was queued to tenant's registered email & logged in email_delivery_logs
    Mail::assertQueued(PlatformInvoiceMail::class, static function (PlatformInvoiceMail $mail): bool {
        return $mail->hasTo('owner@alpha.test') && $mail->total === '575.0000';
    });

    expect(
        EmailDeliveryLog::query()
            ->where('recipient_email', 'owner@alpha.test')
            ->where('template_key', 'platform_invoice')
            ->exists()
    )->toBeTrue();

    // 4. Generate real PDF via Gotenberg 8
    $pdfRes = $this->get("/api/v1/super-admin/invoices/{$invoiceId}/pdf", $headers);
    $pdfRes->assertOk();
    expect($pdfRes->headers->get('Content-Type'))->toContain('application/pdf');
    expect(str_starts_with($pdfRes->getContent(), '%PDF-'))->toBeTrue();

    // 5. Mark invoice paid and verify linked subscription & tenant status become active
    $this->postJson("/api/v1/super-admin/invoices/{$invoiceId}/mark-paid", [
        'payment_gateway_code' => 'bank_transfer',
        'payment_reference' => 'TRX-ALPHA-99',
    ], $headers)
        ->assertOk()
        ->assertJsonPath('data.invoice.status', PlatformInvoice::STATUS_PAID);

    expect(PlatformSubscription::query()->find($subscriptionId)?->status)->toBe(PlatformSubscription::STATUS_ACTIVE);
    expect(Tenant::query()->find($tenantA->id)?->status)->toBe(Tenant::STATUS_ACTIVE);

    // 6. Strict tenant billing isolation: Tenant A accesses its invoice PDF; Tenant B is blocked (403)
    $tokenA = $userA->createToken('a-tok', ['guard:tenant', 'tenant:'.$tenantA->id])->plainTextToken;
    $tokenB = $userB->createToken('b-tok', ['guard:tenant', 'tenant:'.$tenantB->id])->plainTextToken;

    $this->getJson('/api/v1/tenant/billing/invoices', [
        'Authorization' => 'Bearer '.$tokenA,
        'X-Tenant-Slug' => $tenantA->slug,
    ])
        ->assertOk()
        ->assertJsonCount(1, 'data.invoices');

    $tenantPdfRes = $this->get("/api/v1/tenant/billing/invoices/{$invoiceId}/pdf", [
        'Authorization' => 'Bearer '.$tokenA,
        'X-Tenant-Slug' => $tenantA->slug,
    ]);
    $tenantPdfRes->assertOk();
    expect(str_starts_with($tenantPdfRes->getContent(), '%PDF-'))->toBeTrue();

    $this->getJson('/api/v1/tenant/billing/invoices', [
        'Authorization' => 'Bearer '.$tokenB,
        'X-Tenant-Slug' => $tenantB->slug,
    ])
        ->assertOk()
        ->assertJsonCount(0, 'data.invoices');

    $this->get("/api/v1/tenant/billing/invoices/{$invoiceId}/pdf", [
        'Authorization' => 'Bearer '.$tokenB,
        'X-Tenant-Slug' => $tenantB->slug,
    ])->assertStatus(403);
});

it('encrypts payment gateway & Resend secrets at rest, never leaks plaintext keys publicly, and logs test emails', function (): void {
    Mail::fake();

    [, $saToken] = makeBillingAdminAndToken();
    $headers = ['Authorization' => 'Bearer '.$saToken];

    // Update Moyasar with secret keys
    $rawSecret = 'sk_test_moyasar_super_secret_987654321';
    $rawWebhook = 'whsec_moyasar_signature_key_555';

    $gwUpdate = $this->putJson('/api/v1/super-admin/payment-gateways/moyasar', [
        'is_enabled' => true,
        'mode' => 'sandbox',
        'public_config' => ['publishable_key' => 'pk_test_moyasar_12345'],
        'secret_key' => $rawSecret,
        'webhook_secret' => $rawWebhook,
    ], $headers)->assertOk();

    expect($gwUpdate->json('data.gateway.has_secret_key'))->toBeTrue();
    expect($gwUpdate->json('data.gateway.has_webhook_secret'))->toBeTrue();
    expect(json_encode($gwUpdate->json()))->not->toContain($rawSecret);
    expect(json_encode($gwUpdate->json()))->not->toContain($rawWebhook);

    // Raw DB column must be encrypted (not containing plaintext secret)
    $rawDbValue = (string) DB::connection('pgsql')
        ->table('payment_gateways')
        ->where('code', PaymentGateway::CODE_MOYASAR)
        ->value('credentials_encrypted');
    expect($rawDbValue)->not->toBeEmpty();
    expect($rawDbValue)->not->toContain($rawSecret);

    // Public checkout options MUST never expose secret keys or encrypted column
    $publicRes = $this->getJson('/api/v1/public/checkout/options')->assertOk();
    $publicBody = $publicRes->getContent();
    expect($publicBody)->toContain('pk_test_moyasar_12345');
    expect($publicBody)->not->toContain($rawSecret);
    expect($publicBody)->not->toContain($rawWebhook);
    expect($publicBody)->not->toContain('credentials_encrypted');

    // Update Resend mail config with encrypted API key & send test email
    $resendKey = 're_live_secret_token_abcd1234';
    $mailUpdate = $this->putJson('/api/v1/super-admin/integrations/mail', [
        'driver' => PlatformMailConfig::DRIVER_RESEND,
        'is_active' => true,
        'from_name' => 'Accounting Billing',
        'from_email' => 'billing@accounting.local',
        'domain_name' => 'accounting.local',
        'domain_verified' => true,
        'resend_api_key' => $resendKey,
    ], $headers)->assertOk();

    expect($mailUpdate->json('data.config.has_api_key'))->toBeTrue();
    expect($mailUpdate->json('data.config.api_key_preview'))->toBe('re_****1234');
    expect(json_encode($mailUpdate->json()))->not->toContain($resendKey);

    $rawMailDb = (string) DB::connection('pgsql')
        ->table('platform_mail_configs')
        ->value('credentials_encrypted');
    expect($rawMailDb)->not->toContain($resendKey);

    $testRes = $this->postJson('/api/v1/super-admin/integrations/mail/test', [
        'to_email' => 'verify@company.test',
    ], $headers)->assertOk();

    expect($testRes->json('data.config.last_test_status'))->toBe('success');
    Mail::assertSent(PlatformTestMail::class, static fn (PlatformTestMail $m): bool => $m->hasTo('verify@company.test'));

    $this->getJson('/api/v1/super-admin/integrations/mail/logs', $headers)
        ->assertOk()
        ->assertJsonPath('data.logs.0.recipient_email', 'verify@company.test')
        ->assertJsonPath('data.logs.0.status', EmailDeliveryLog::STATUS_SENT);
});
