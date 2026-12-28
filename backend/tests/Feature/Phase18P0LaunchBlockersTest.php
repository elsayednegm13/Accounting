<?php

use App\Core\Tenancy\TenantContext;
use App\Mail\OnboardingReadyMail;
use App\Models\Account;
use App\Models\Branch;
use App\Models\CheckoutSession;
use App\Models\Contact;
use App\Models\Item;
use App\Models\PaymentGateway;
use App\Models\Plan;
use App\Models\PlatformInvoice;
use App\Models\PlatformSetting;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Platform\Payments\PaymentGatewayManager;
use App\Services\Platform\Payments\StripeDriver;
use App\Services\Platform\PlatformInvoicePdfService;
use App\Services\Platform\TenantProvisioningService;
use App\Services\Print\GotenbergPdfService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;

function makePhase18Plan(): Plan
{
    return Plan::query()->create([
        'code' => 'p18-pro-'.uniqid(),
        'name_ar' => 'باقة الاختبار المتقدمة',
        'name_en' => 'Phase 18 Pro Plan',
        'price_monthly' => '300.0000',
        'price_yearly' => '3000.0000',
        'currency' => 'SAR',
        'trial_days' => 14,
        'is_public' => true,
        'is_active' => true,
        'quotas' => ['max_users' => 10, 'max_branches' => 3, 'max_registers' => 3, 'max_storage_mb' => 2048],
        'features' => ['accounting_core' => true, 'pos_retail' => true, 'pos_fnb' => true, 'inventory' => true],
    ]);
}

it('hardens sandbox webhooks: fails closed on empty secret, blocks cross-gateway/disabled webhooks, validates HMAC, and queues OnboardingReadyMail', function (): void {
    Mail::fake();

    $plan = makePhase18Plan();
    app(PaymentGatewayManager::class)->ensureSeededGateways();

    /** @var PaymentGateway $sandbox */
    $sandbox = PaymentGateway::query()->where('code', PaymentGateway::CODE_SANDBOX)->firstOrFail();
    $sandbox->forceFill(['is_enabled' => true, 'credentials_encrypted' => null])->save();

    /** @var PaymentGateway $moyasar */
    $moyasar = PaymentGateway::query()->where('code', PaymentGateway::CODE_MOYASAR)->firstOrFail();
    $moyasar->forceFill(['is_enabled' => true, 'mode' => PaymentGateway::MODE_SANDBOX])->save();

    $sbxSessionRes = $this->postJson('/api/v1/public/checkout/sessions', [
        'plan_id' => $plan->id,
        'billing_cycle' => 'monthly',
        'gateway_code' => PaymentGateway::CODE_SANDBOX,
        'payer_name' => 'أحمد العميل',
        'payer_email' => 'real-buyer@company.test',
    ])->assertCreated();
    $sbxToken = $sbxSessionRes->json('data.session.session_token');

    $moySessionRes = $this->postJson('/api/v1/public/checkout/sessions', [
        'plan_id' => $plan->id,
        'billing_cycle' => 'monthly',
        'gateway_code' => PaymentGateway::CODE_MOYASAR,
        'payer_name' => 'عميل ميسر',
        'payer_email' => 'moyasar-buyer@company.test',
    ])->assertCreated();
    $moyToken = $moySessionRes->json('data.session.session_token');

    // 1. Empty webhook_secret MUST fail closed (403)
    $this->postJson('/api/v1/public/payments/webhooks/sandbox', [
        'session_token' => $sbxToken,
    ])->assertForbidden();

    // 2. Configure secret -> unsigned or invalid HMAC MUST return 403
    $secret = 'whsec_sandbox_phase18_strong_secret';
    $sandbox->setEncryptedCredentials(['webhook_secret' => $secret]);
    $sandbox->save();

    $this->postJson('/api/v1/public/payments/webhooks/sandbox', [
        'session_token' => $sbxToken,
    ], ['X-Webhook-Signature' => 'invalid-signature'])->assertForbidden();

    // 3. Valid sandbox HMAC targeting a Moyasar session MUST be rejected (403)
    $crossBody = json_encode(['session_token' => $moyToken], JSON_THROW_ON_ERROR);
    $crossSig = hash_hmac('sha256', $crossBody, $secret);
    $this->call(
        'POST',
        '/api/v1/public/payments/webhooks/sandbox',
        [],
        [],
        [],
        ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json', 'HTTP_X_WEBHOOK_SIGNATURE' => $crossSig],
        $crossBody
    )->assertForbidden();

    expect(CheckoutSession::query()->where('session_token', $moyToken)->value('status'))
        ->toBe(CheckoutSession::STATUS_PENDING);

    // 4. Disabled gateway MUST reject webhook (403) even with valid signature
    $sandbox->forceFill(['is_enabled' => false])->save();
    $validBody = json_encode([
        'session_token' => $sbxToken,
        'gateway_payment_id' => 'sbx_hook_pay_777',
        'payer_email' => 'attacker@evil.test', // Must be ignored!
    ], JSON_THROW_ON_ERROR);
    $validSig = hash_hmac('sha256', $validBody, $secret);

    $this->call(
        'POST',
        '/api/v1/public/payments/webhooks/sandbox',
        [],
        [],
        [],
        ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json', 'HTTP_X_WEBHOOK_SIGNATURE' => $validSig],
        $validBody
    )->assertForbidden();

    // 5. Re-enable sandbox -> valid HMAC succeeds, preserves original payer_email, and queues OnboardingReadyMail
    $sandbox->forceFill(['is_enabled' => true])->save();
    $this->call(
        'POST',
        '/api/v1/public/payments/webhooks/sandbox',
        [],
        [],
        [],
        ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json', 'HTTP_X_WEBHOOK_SIGNATURE' => $validSig],
        $validBody
    )
        ->assertOk()
        ->assertJsonPath('data.paid', true)
        ->assertJsonPath('data.status', CheckoutSession::STATUS_PAID);

    $updated = CheckoutSession::query()->where('session_token', $sbxToken)->firstOrFail();
    expect($updated->payer_email)->toBe('real-buyer@company.test');
    expect($updated->gateway_payment_id)->toStartWith('sbx_pay_');
    Mail::assertQueued(OnboardingReadyMail::class, static fn (OnboardingReadyMail $m): bool => $m->hasTo('real-buyer@company.test'));
});

it('refuses auto-approving live card gateway callbacks while preserving sandbox confirmation', function (): void {
    $plan = makePhase18Plan();
    app(PaymentGatewayManager::class)->ensureSeededGateways();

    /** @var PaymentGateway $moyasar */
    $moyasar = PaymentGateway::query()->where('code', PaymentGateway::CODE_MOYASAR)->firstOrFail();
    $moyasar->forceFill(['is_enabled' => true, 'mode' => PaymentGateway::MODE_LIVE])->save();

    $liveSessionRes = $this->postJson('/api/v1/public/checkout/sessions', [
        'plan_id' => $plan->id,
        'billing_cycle' => 'monthly',
        'gateway_code' => PaymentGateway::CODE_MOYASAR,
        'payer_name' => 'Live Attempt',
        'payer_email' => 'live@company.test',
    ])->assertCreated();
    $liveToken = $liveSessionRes->json('data.session.session_token');

    // Live mode MUST refuse auto-approval
    $this->postJson("/api/v1/public/checkout/sessions/{$liveToken}/confirm", [
        'simulate_result' => 'paid',
    ])->assertStatus(422);

    $liveSession = CheckoutSession::query()->where('session_token', $liveToken)->firstOrFail();
    expect($liveSession->status)->toBe(CheckoutSession::STATUS_FAILED);
    expect($liveSession->onboarding_token_hash)->toBeNull();

    // Sandbox mode continues working cleanly
    $moyasar->forceFill(['mode' => PaymentGateway::MODE_SANDBOX])->save();
    $sbxSessionRes = $this->postJson('/api/v1/public/checkout/sessions', [
        'plan_id' => $plan->id,
        'billing_cycle' => 'monthly',
        'gateway_code' => PaymentGateway::CODE_MOYASAR,
        'payer_name' => 'Sandbox Buyer',
        'payer_email' => 'sbx@company.test',
    ])->assertCreated();
    $sbxToken = $sbxSessionRes->json('data.session.session_token');

    $this->postJson("/api/v1/public/checkout/sessions/{$sbxToken}/confirm", [
        'simulate_result' => 'paid',
    ])
        ->assertOk()
        ->assertJsonPath('data.paid', true);
});

it('verifies official Stripe-Signature header format (t=...,v1=...) and rejects replayed or invalid signatures', function (): void {
    app(PaymentGatewayManager::class)->ensureSeededGateways();

    /** @var PaymentGateway $stripe */
    $stripe = PaymentGateway::query()->where('code', PaymentGateway::CODE_STRIPE)->firstOrFail();
    $secret = 'whsec_stripe_live_signature_test_001';
    $stripe->setEncryptedCredentials(['webhook_secret' => $secret]);
    $stripe->save();

    $driver = app(StripeDriver::class);
    $rawBody = '{"id":"evt_123","type":"checkout.session.completed"}';

    $makeReq = static function (string $header) use ($rawBody): Request {
        return Request::create(
            '/api/v1/public/payments/webhooks/stripe',
            'POST',
            [],
            [],
            [],
            ['CONTENT_TYPE' => 'application/json', 'HTTP_STRIPE_SIGNATURE' => $header],
            $rawBody
        );
    };

    // Valid recent signature passes
    $now = time();
    $validV1 = hash_hmac('sha256', "{$now}.{$rawBody}", $secret);
    expect($driver->verifyWebhookSignature($makeReq("t={$now},v1={$validV1}"), $stripe))->toBeTrue();

    // Multiple v1 values (key rotation) passes when one matches
    expect($driver->verifyWebhookSignature($makeReq("t={$now},v1=deadbeef,v1={$validV1}"), $stripe))->toBeTrue();

    // Replayed signature (>300s old) MUST fail
    $staleTs = $now - 360;
    $staleV1 = hash_hmac('sha256', "{$staleTs}.{$rawBody}", $secret);
    expect($driver->verifyWebhookSignature($makeReq("t={$staleTs},v1={$staleV1}"), $stripe))->toBeFalse();

    // Raw HMAC without Stripe t=,v1= format MUST fail
    $rawHmac = hash_hmac('sha256', $rawBody, $secret);
    expect($driver->verifyWebhookSignature($makeReq($rawHmac), $stripe))->toBeFalse();

    // Tampered signature MUST fail
    expect($driver->verifyWebhookSignature($makeReq("t={$now},v1=0000000000000000"), $stripe))->toBeFalse();
});

it('escapes all dynamic text and validates hex brand colors in Gotenberg PDF HTML (purchasing & platform invoices)', function (): void {
    Mail::fake();
    $plan = makePhase18Plan();

    $provisioned = app(TenantProvisioningService::class)->provision([
        'name' => 'Safe Print Co',
        'slug' => 'safe-print-co',
        'plan_id' => $plan->id,
        'status' => Tenant::STATUS_ACTIVE,
        'branding' => ['primary_color' => '#000; } body { background: url(http://169.254.169.254/latest) } /*'],
        'admin_name' => 'Owner',
        'admin_email' => 'owner@safe-print.test',
        'admin_password' => 'StrongPass123!',
    ]);

    /** @var Tenant $tenant */
    $tenant = $provisioned['tenant'];
    /** @var User $owner */
    $owner = $provisioned['admin_user'];
    $token = $owner->createToken('print-test', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken;

    $capturedHtml = '';
    $this->mock(GotenbergPdfService::class, static function ($mock) use (&$capturedHtml): void {
        $mock->shouldReceive('htmlToPdf')
            ->once()
            ->andReturnUsing(static function (string $html) use (&$capturedHtml): string {
                $capturedHtml = $html;

                return '%PDF-1.4-MOCK';
            });
    });

    /** @var PurchaseOrder $po */
    $po = app(TenantContext::class)->runForTenant($tenant, static function () use ($owner): PurchaseOrder {
        $branch = Branch::query()->firstOrFail();
        $branch->forceFill(['name_ar' => 'فرع <iframe src="http://169.254.169.254"></iframe>'])->save();

        $supplier = Contact::query()->create([
            'code' => 'SUP-XSS',
            'type' => 'supplier',
            'name_ar' => 'مورد <script>alert("xss")</script>',
            'name_en' => 'Evil Supplier',
            'vat_number' => '<img src=x onerror=alert(1)>',
            'is_active' => true,
        ]);

        $order = PurchaseOrder::query()->create([
            'branch_id' => $branch->id,
            'contact_id' => $supplier->id,
            'po_number' => 'PO-2026-XSS1',
            'order_date' => now()->toDateString(),
            'status' => PurchaseOrder::STATUS_APPROVED,
            'currency' => 'SAR',
            'subtotal' => '100.0000',
            'discount_total' => '0.0000',
            'taxable_amount' => '100.0000',
            'tax_total' => '15.0000',
            'total' => '115.0000',
            'created_by' => $owner->id,
        ]);

        $item = Item::query()->create([
            'type' => Item::TYPE_PRODUCT,
            'item_structure' => Item::STRUCTURE_SIMPLE,
            'sku' => 'SKU-XSS-01',
            'name_ar' => 'صنف اختبار',
            'name_en' => 'Test Item',
            'sale_price' => '150.0000',
            'cost_price' => '100.0000',
            'is_active' => true,
        ]);

        PurchaseOrderLine::query()->create([
            'purchase_order_id' => $order->id,
            'line_number' => 1,
            'item_id' => $item->id,
            'description' => '<b>صنف اختبار</b>',
            'quantity' => '1.0000',
            'unit_cost' => '100.0000',
            'subtotal' => '100.0000',
            'discount_amount' => '0.0000',
            'taxable_amount' => '100.0000',
            'tax_rate' => '15.0000',
            'tax_amount' => '15.0000',
            'total' => '115.0000',
        ]);

        return $order;
    });

    $this->get("/api/v1/tenant/print/purchase-orders/{$po->id}/pdf", [
        'Authorization' => 'Bearer '.$token,
        'X-Tenant-Slug' => $tenant->slug,
    ])->assertOk();

    expect($capturedHtml)->not->toContain('<script>')
        ->and($capturedHtml)->not->toContain('<iframe')
        ->and($capturedHtml)->not->toContain('<img src=x')
        ->and($capturedHtml)->not->toContain('background: url(http://169.254.169.254/latest)')
        ->and($capturedHtml)->toContain('&lt;iframe src=&quot;http://169.254.169.254&quot;&gt;&lt;/iframe&gt;')
        ->and($capturedHtml)->toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;')
        ->and($capturedHtml)->toContain('#0F766E');

    // Also verify PlatformInvoicePdfService escapes platform branding & rejects malformed primary_color
    PlatformSetting::query()->updateOrCreate(
        ['key' => 'branding'],
        [
            'group' => 'branding',
            'value_ar' => ['platform_name' => 'منصة <script>pwn()</script>'],
            'value_en' => ['platform_name' => 'Cloud <img src=x onerror=1>'],
            'meta' => [
                'primary_color' => 'red;}</style><script>alert(9)</script>',
                'vat_number' => '310<b>123</b>',
            ],
        ]
    );

    $invoice = PlatformInvoice::query()->create([
        'invoice_number' => 'PINV-2026-XSS1',
        'tenant_id' => $tenant->id,
        'plan_id' => $plan->id,
        'status' => PlatformInvoice::STATUS_ISSUED,
        'issue_date' => now()->toDateString(),
        'due_date' => now()->addDays(7)->toDateString(),
        'currency' => 'SAR',
        'subtotal' => '100.0000',
        'tax_rate' => '15.0000',
        'tax_amount' => '15.0000',
        'total' => '115.0000',
        'recipient_email' => 'owner@safe-print.test',
        'line_items' => [['description_ar' => 'اشتراك', 'quantity' => '1', 'unit_price' => '100.00', 'total' => '100.00']],
    ]);

    $platformHtml = app(PlatformInvoicePdfService::class)->renderHtml($invoice);
    expect($platformHtml)->not->toContain('<script>pwn()</script>')
        ->and($platformHtml)->not->toContain('<script>alert(9)</script>')
        ->and($platformHtml)->not->toContain('<img src=x')
        ->and($platformHtml)->toContain('&lt;script&gt;pwn()&lt;/script&gt;')
        ->and($platformHtml)->toContain('#0F766E');
});

it('contains zero direct env() calls inside backend/app and enforces production-safe queue/sanctum/app config', function (): void {
    $iterator = new RecursiveIteratorIterator(new RecursiveDirectoryIterator(app_path()));
    $violations = [];

    /** @var SplFileInfo $file */
    foreach ($iterator as $file) {
        if (! $file->isFile() || $file->getExtension() !== 'php') {
            continue;
        }
        $content = file_get_contents($file->getPathname()) ?: '';
        if (preg_match('/\benv\s*\(/', $content) === 1) {
            $violations[] = str_replace(base_path().DIRECTORY_SEPARATOR, '', $file->getPathname());
        }
    }

    expect($violations)->toBe([]);
    expect(config('queue.connections.redis.after_commit'))->toBeTrue();
    expect(config('sanctum.expiration'))->toBeInt()->toBeGreaterThan(0);
    expect(config('app.web_url'))->toBeString()->not->toBeEmpty();
    expect(config('app.tenant_portal_url'))->toBeString()->not->toBeEmpty();
});

it('maps onboarding industry_template aliases (retail/pharmacy/fnb) to the exact sector COA and returns authoritative handoff_url', function (): void {
    Mail::fake();
    $plan = makePhase18Plan();

    $completeSector = function (string $slug, string $industry) use ($plan): array {
        $sess = $this->postJson('/api/v1/public/checkout/sessions', [
            'plan_id' => $plan->id,
            'billing_cycle' => 'monthly',
            'gateway_code' => PaymentGateway::CODE_SANDBOX,
            'payer_name' => 'Founder',
            'payer_email' => "owner@{$slug}.test",
        ])->assertCreated();
        $token = $sess->json('data.session.session_token');

        $confirm = $this->postJson("/api/v1/public/checkout/sessions/{$token}/confirm", [])->assertOk();
        $onbToken = $confirm->json('data.onboarding_token');

        return $this->postJson('/api/v1/public/onboarding/complete', [
            'onboarding_token' => $onbToken,
            'company_name' => "شركة {$slug}",
            'slug' => $slug,
            'industry_template' => $industry,
            'admin_name' => 'المؤسس',
            'admin_email' => "owner@{$slug}.test",
            'admin_password' => 'StrongPass123!',
        ])->assertCreated()->json('data');
    };

    $retailData = $completeSector('p18-retail-shop', 'retail');
    expect($retailData['handoff_url'])->toContain('/auth/handoff?token=');
    expect($retailData['handoff_url'])->toContain('tenant=p18-retail-shop');

    $retailTenant = Tenant::query()->where('slug', 'p18-retail-shop')->firstOrFail();
    $retailCodes = app(TenantContext::class)->runForTenant(
        $retailTenant,
        static fn (): array => Account::query()->pluck('code')->all()
    );
    expect($retailCodes)->toContain('1134', '5211')->not->toContain('4110');

    $fnbData = $completeSector('p18-fnb-cafe', 'fnb');
    expect($fnbData['handoff_url'])->toContain('/auth/handoff?token=');

    $fnbTenant = Tenant::query()->where('slug', 'p18-fnb-cafe')->firstOrFail();
    $fnbCodes = app(TenantContext::class)->runForTenant(
        $fnbTenant,
        static fn (): array => Account::query()->pluck('code')->all()
    );
    expect($fnbCodes)->toContain('1133', '4120', '5103')->not->toContain('4110');
});
