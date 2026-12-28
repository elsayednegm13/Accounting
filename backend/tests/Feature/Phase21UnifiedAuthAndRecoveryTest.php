<?php

use App\Core\Tenancy\TenantContext;
use App\Models\PaymentGateway;
use App\Models\Plan;
use App\Models\PlatformInvoice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Auth\UnifiedTenantAuthService;
use App\Services\Platform\Payments\PaymentGatewayManager;
use App\Services\Platform\PlatformBillingService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\PersonalAccessToken;

function seedPhase21Tenant(array $overrides, string $email, string $password): array
{
    /** @var TenantContext $context */
    $context = app(TenantContext::class);
    /** @var TenantRbacService $rbac */
    $rbac = app(TenantRbacService::class);

    $tenant = Tenant::query()->create(array_merge([
        'name' => 'شركة اختبار موحد',
        'slug' => 'unified-co-1',
        'status' => Tenant::STATUS_ACTIVE,
        'locale' => 'ar',
        'currency' => 'SAR',
        'timezone' => 'Asia/Riyadh',
        'settings' => ['name_ar' => 'شركة اختبار موحد', 'name_en' => 'Unified Test Co'],
        'features' => [
            'accounting_core' => true,
            'accounting_suite' => true,
            'invoicing_suite' => true,
            'pos_retail' => true,
        ],
    ], $overrides));

    $user = $context->runForTenant($tenant, static function () use ($tenant, $rbac, $email, $password): User {
        $created = User::query()->create([
            'name' => 'مالك المنشأة',
            'email' => $email,
            'password' => $password,
            'is_active' => true,
        ]);
        $rbac->provisionDefaultsForCurrentTenant($tenant, $created);

        return $created;
    });

    return ['tenant' => $tenant, 'user' => $user];
}

it('authenticates a single-workspace user using email and password only without X-Tenant-Slug', function (): void {
    ['tenant' => $tenant] = seedPhase21Tenant(
        ['name' => 'شركة الوضوح', 'slug' => 'clarity-co', 'settings' => ['name_ar' => 'شركة الوضوح', 'name_en' => 'Clarity Co']],
        'single@clarity.test',
        'SecretPass123!'
    );

    $res = $this->postJson('/api/v1/auth/unified-login', [
        'email' => 'SINGLE@CLARITY.TEST',
        'password' => 'SecretPass123!',
    ])->assertOk();

    $res->assertJsonPath('data.mode', 'authenticated')
        ->assertJsonPath('data.tenant.slug', 'clarity-co')
        ->assertJsonPath('data.billing_only', false)
        ->assertJsonPath('data.is_readonly', false);

    $token = (string) $res->json('data.token');
    expect($token)->not->toBeEmpty();

    // Token works immediately on tenant bootstrap with resolved tenant slug
    $this->withHeaders([
        'X-Tenant-Slug' => $tenant->slug,
        'Authorization' => 'Bearer '.$token,
    ])->getJson('/api/v1/tenant/bootstrap')
        ->assertOk()
        ->assertJsonPath('data.tenant.slug', 'clarity-co')
        ->assertJsonPath('data.tenant.billing_only', false)
        ->assertJsonPath('data.tenant.is_readonly', false);
});

it('returns select_workspace for multi-tenant emails with only password-matched workspaces and enforces single-use selection_token', function (): void {
    seedPhase21Tenant(
        ['name' => 'شركة ألفا', 'slug' => 'alpha-group', 'settings' => ['name_ar' => 'شركة ألفا', 'name_en' => 'Alpha Group']],
        'founder@multi.test',
        'SharedPass123!'
    );
    seedPhase21Tenant(
        ['name' => 'شركة بيتا', 'slug' => 'beta-group', 'settings' => ['name_ar' => 'شركة بيتا', 'name_en' => 'Beta Group']],
        'founder@multi.test',
        'SharedPass123!'
    );
    // Third workspace uses the same email with a DIFFERENT password — must NOT appear!
    seedPhase21Tenant(
        ['name' => 'شركة جاما السرية', 'slug' => 'gamma-secret', 'settings' => ['name_ar' => 'شركة جاما السرية', 'name_en' => 'Gamma Secret']],
        'founder@multi.test',
        'DifferentPass999!'
    );

    $loginRes = $this->postJson('/api/v1/auth/unified-login', [
        'email' => 'founder@multi.test',
        'password' => 'SharedPass123!',
    ])->assertOk();

    $loginRes->assertJsonPath('data.mode', 'select_workspace');
    $workspaces = $loginRes->json('data.workspaces');
    $slugs = collect($workspaces)->pluck('slug')->all();

    expect($slugs)->toContain('alpha-group', 'beta-group')
        ->and($slugs)->not->toContain('gamma-secret')
        ->and($workspaces)->toHaveCount(2);

    $selectionToken = (string) $loginRes->json('data.selection_token');

    // 1. Valid selection consumes token once and issues working token
    $selected = $this->postJson('/api/v1/auth/select-workspace', [
        'selection_token' => $selectionToken,
        'tenant_slug' => 'beta-group',
    ])->assertOk();

    $selected->assertJsonPath('data.mode', 'authenticated')
        ->assertJsonPath('data.tenant.slug', 'beta-group');

    $betaToken = (string) $selected->json('data.token');
    $this->withHeaders([
        'X-Tenant-Slug' => 'beta-group',
        'Authorization' => 'Bearer '.$betaToken,
    ])->getJson('/api/v1/tenant/auth/me')
        ->assertOk()
        ->assertJsonPath('data.tenant.slug', 'beta-group');

    // 2. Replaying the already-consumed selection_token MUST fail with 401
    $this->postJson('/api/v1/auth/select-workspace', [
        'selection_token' => $selectionToken,
        'tenant_slug' => 'alpha-group',
    ])->assertStatus(401);

    // 3. Passing an unauthorized tenant_slug on a fresh selection_token MUST fail with 403
    $freshToken = (string) $this->postJson('/api/v1/auth/unified-login', [
        'email' => 'founder@multi.test',
        'password' => 'SharedPass123!',
    ])->assertOk()->json('data.selection_token');

    $this->postJson('/api/v1/auth/select-workspace', [
        'selection_token' => $freshToken,
        'tenant_slug' => 'gamma-secret',
    ])->assertForbidden();
});

it('enforces constant-message anti-enumeration and verifies hardened SECURITY DEFINER function metadata in PostgreSQL', function (): void {
    seedPhase21Tenant(
        ['name' => 'شركة الأمان', 'slug' => 'sec-check-co'],
        'real-user@sec.test',
        'CorrectPass123!'
    );

    $missingEmailRes = $this->postJson('/api/v1/auth/unified-login', [
        'email' => 'nonexistent@sec.test',
        'password' => 'WrongPass123!',
    ])->assertStatus(401);

    $wrongPassRes = $this->postJson('/api/v1/auth/unified-login', [
        'email' => 'real-user@sec.test',
        'password' => 'WrongPass123!',
    ])->assertStatus(401);

    expect($missingEmailRes->json('message'))->toBe($wrongPassRes->json('message'));

    // Direct PostgreSQL pg_proc audit on SECURITY DEFINER lookup function
    $fn = DB::connection('pgsql_migrator')->selectOne(<<<'SQL'
        SELECT
            p.proname,
            p.prosecdef,
            p.proconfig,
            pg_get_function_result(p.oid) AS result_sig,
            has_function_privilege('accounting_app', p.oid, 'EXECUTE') AS app_can_exec,
            has_function_privilege('public', p.oid, 'EXECUTE') AS public_can_exec
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND p.proname = 'auth_resolve_tenants_by_email'
    SQL);

    expect($fn)->not->toBeNull()
        ->and((bool) $fn->prosecdef)->toBeTrue()
        ->and((string) $fn->proconfig)->toContain('search_path=public, pg_temp')
        ->and(strtolower((string) $fn->result_sig))->toBe('table(tenant_id uuid, user_id uuid)')
        ->and(strtolower((string) $fn->result_sig))->not->toContain('password')
        ->and(strtolower((string) $fn->result_sig))->not->toContain('email')
        ->and((bool) $fn->app_can_exec)->toBeTrue()
        ->and((bool) $fn->public_can_exec)->toBeFalse();
});

it('completes full suspended-tenant billing recovery via Caddy TLS, restricted billing-recovery login, payment, and automatic token upgrade', function (): void {
    config([
        'tenancy.base_domain' => 'accounting.sa',
        'tenancy.central_domains' => ['accounting.sa', 'www.accounting.sa', 'superadmin.accounting.sa', 'api.accounting.sa', 'ws.accounting.sa'],
    ]);

    app(PaymentGatewayManager::class)->ensureSeededGateways();

    $plan = Plan::query()->create([
        'code' => 'rec-business',
        'name_ar' => 'باقة الأعمال',
        'name_en' => 'Business Plan',
        'price_monthly' => '299.0000',
        'price_yearly' => '2990.0000',
        'currency' => 'SAR',
        'is_public' => true,
        'is_active' => true,
    ]);

    ['tenant' => $tenant] = seedPhase21Tenant(
        [
            'name' => 'شركة الاسترداد المعلقة',
            'slug' => 'suspended-rec-co',
            'status' => Tenant::STATUS_SUSPENDED,
            'plan_id' => $plan->id,
        ],
        'owner@suspended-rec.test',
        'RecoveryPass123!'
    );

    /** @var PlatformBillingService $billing */
    $billing = app(PlatformBillingService::class);
    $invoice = $billing->createInvoice([
        'tenant_id' => $tenant->id,
        'plan_id' => $plan->id,
        'billing_cycle' => 'monthly',
        'issue_date' => now()->subDays(10)->toDateString(),
        'due_date' => now()->subDays(2)->toDateString(),
        'status' => PlatformInvoice::STATUS_OVERDUE,
        'recipient_email' => 'owner@suspended-rec.test',
    ]);

    // 1. Caddy On-Demand TLS allows suspended tenant subdomain (200) and rejects unknown (404)
    $this->get('/api/v1/internal/caddy/ask?domain=suspended-rec-co.accounting.sa')->assertOk();
    $this->get('/api/v1/internal/caddy/ask?domain=does-not-exist.accounting.sa')->assertNotFound();

    // 2. Unified login for suspended tenant returns billing_only=true, unpaid_invoice_id, and restricted billing-recovery token
    $loginRes = $this->postJson('/api/v1/auth/unified-login', [
        'email' => 'owner@suspended-rec.test',
        'password' => 'RecoveryPass123!',
    ])->assertOk();

    $loginRes->assertJsonPath('data.mode', 'authenticated')
        ->assertJsonPath('data.billing_only', true)
        ->assertJsonPath('data.unpaid_invoice_id', $invoice->id);

    $recoveryToken = (string) $loginRes->json('data.token');
    $tokenRecord = PersonalAccessToken::findToken($recoveryToken);
    expect($tokenRecord)->not->toBeNull()
        ->and($tokenRecord->abilities)->toContain(UnifiedTenantAuthService::ABILITY_BILLING_RECOVERY)
        ->and($tokenRecord->abilities)->not->toContain('*');

    $headers = [
        'X-Tenant-Slug' => $tenant->slug,
        'Authorization' => 'Bearer '.$recoveryToken,
    ];

    // 3. Recovery token works on bootstrap & billing invoice endpoints
    $this->withHeaders($headers)
        ->getJson('/api/v1/tenant/bootstrap')
        ->assertOk()
        ->assertJsonPath('data.tenant.billing_only', true)
        ->assertJsonPath('data.tenant.unpaid_invoice_id', $invoice->id);

    $this->withHeaders($headers)
        ->getJson("/api/v1/tenant/billing/invoices/{$invoice->id}")
        ->assertOk()
        ->assertJsonPath('data.invoice.id', $invoice->id);

    // 4. Recovery token is BLOCKED on operational endpoints with 403 TENANT_SUSPENDED_BILLING_ONLY
    $this->withHeaders($headers)
        ->getJson('/api/v1/tenant/operations/invoices')
        ->assertForbidden()
        ->assertJsonPath('data.error_code', 'TENANT_SUSPENDED_BILLING_ONLY');

    // 5. Pay overdue invoice via sandbox gateway -> auto-reactivates tenant AND upgrades SAME token abilities!
    $this->withHeaders($headers)
        ->postJson("/api/v1/tenant/billing/invoices/{$invoice->id}/pay", [
            'gateway_code' => PaymentGateway::CODE_SANDBOX,
            'idempotency_key' => 'pay-suspended-rec-001',
        ])
        ->assertOk()
        ->assertJsonPath('data.paid', true)
        ->assertJsonPath('data.invoice.status', PlatformInvoice::STATUS_PAID);

    $tenant->refresh();
    expect($tenant->status)->toBe(Tenant::STATUS_ACTIVE);

    $upgradedToken = PersonalAccessToken::findToken($recoveryToken);
    expect($upgradedToken)->not->toBeNull()
        ->and($upgradedToken->abilities)->toContain('*')
        ->and($upgradedToken->abilities)->not->toContain(UnifiedTenantAuthService::ABILITY_BILLING_RECOVERY);

    // 6. Immediate next call on operational endpoint with the EXACT SAME token returns 200 OK without re-login!
    $this->withHeaders($headers)
        ->getJson('/api/v1/tenant/operations/invoices')
        ->assertOk();
});

it('allows readonly tenants to sign in and pay renewal invoices while blocking operational writes until payment', function (): void {
    app(PaymentGatewayManager::class)->ensureSeededGateways();

    $plan = Plan::query()->create([
        'code' => 'ro-growth',
        'name_ar' => 'باقة النمو',
        'name_en' => 'Growth Plan',
        'price_monthly' => '199.0000',
        'price_yearly' => '1990.0000',
        'currency' => 'SAR',
        'is_public' => true,
        'is_active' => true,
    ]);

    ['tenant' => $tenant] = seedPhase21Tenant(
        [
            'name' => 'شركة القراءة فقط',
            'slug' => 'readonly-rec-co',
            'status' => Tenant::STATUS_READONLY,
            'plan_id' => $plan->id,
        ],
        'owner@readonly-rec.test',
        'ReadOnlyPass123!'
    );

    /** @var PlatformBillingService $billing */
    $billing = app(PlatformBillingService::class);
    $invoice = $billing->createInvoice([
        'tenant_id' => $tenant->id,
        'plan_id' => $plan->id,
        'billing_cycle' => 'monthly',
        'issue_date' => now()->subDays(5)->toDateString(),
        'due_date' => now()->addDays(2)->toDateString(),
        'status' => PlatformInvoice::STATUS_ISSUED,
        'recipient_email' => 'owner@readonly-rec.test',
    ]);

    // 1. Direct login on readonly tenant succeeds
    $loginRes = $this->withHeaders(['X-Tenant-Slug' => $tenant->slug])
        ->postJson('/api/v1/tenant/auth/login', [
            'email' => 'owner@readonly-rec.test',
            'password' => 'ReadOnlyPass123!',
        ])
        ->assertOk()
        ->assertJsonPath('data.is_readonly', true)
        ->assertJsonPath('data.billing_only', false)
        ->assertJsonPath('data.unpaid_invoice_id', $invoice->id);

    $headers = [
        'X-Tenant-Slug' => $tenant->slug,
        'Authorization' => 'Bearer '.$loginRes->json('data.token'),
    ];

    // 2. Operational write is still blocked with 403 while readonly
    $this->withHeaders($headers)
        ->postJson('/api/v1/tenant/operations/invoices', [])
        ->assertForbidden();

    // 3. Paying renewal invoice succeeds and reactivates tenant to active
    $this->withHeaders($headers)
        ->postJson("/api/v1/tenant/billing/invoices/{$invoice->id}/pay", [
            'gateway_code' => PaymentGateway::CODE_SANDBOX,
            'idempotency_key' => 'pay-readonly-rec-001',
        ])
        ->assertOk()
        ->assertJsonPath('data.paid', true);

    expect($tenant->fresh()->status)->toBe(Tenant::STATUS_ACTIVE);
});

it('filters POS unified login to active POS-enabled workspaces and excludes suspended or non-POS tenants', function (): void {
    seedPhase21Tenant(
        [
            'name' => 'شركة خدمات بلا كاشير',
            'slug' => 'no-pos-co',
            'status' => Tenant::STATUS_ACTIVE,
            'features' => ['accounting_suite' => true, 'pos_retail' => false, 'pos_fnb' => false],
        ],
        'cashier@pos-unified.test',
        'CashierPass123!'
    );

    seedPhase21Tenant(
        [
            'name' => 'كافيه نجد للكاشير',
            'slug' => 'pos-cafe-co',
            'status' => Tenant::STATUS_ACTIVE,
            'features' => ['pos_fnb' => true, 'pos_retail' => false],
        ],
        'cashier@pos-unified.test',
        'CashierPass123!'
    );

    $res = $this->postJson('/api/v1/auth/unified-login', [
        'email' => 'cashier@pos-unified.test',
        'password' => 'CashierPass123!',
        'portal' => 'pos',
    ])->assertOk();

    $res->assertJsonPath('data.mode', 'authenticated')
        ->assertJsonPath('data.tenant.slug', 'pos-cafe-co');
});
