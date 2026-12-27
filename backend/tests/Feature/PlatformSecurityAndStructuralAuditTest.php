<?php

use App\Core\Tenancy\TenantContext;
use App\Models\PaymentGateway;
use App\Models\Plan;
use App\Models\PlanChangeRequest;
use App\Models\PlatformInvoice;
use App\Models\SuperAdmin;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Platform\Payments\PaymentGatewayManager;
use App\Services\Platform\PlatformBillingService;
use App\Services\Platform\PlatformMailService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

it('verifies 100% PostgreSQL RLS enforcement on all tenant tables, zero FLOAT columns, and all immutability triggers', function (): void {
    // 1) Explicit allowlist of central platform-managed tables that reference tenant_id
    $centralPlatformTables = [
        'email_delivery_logs',
        'plan_change_requests',
        'platform_invoices',
        'platform_subscriptions',
        'tenant_handoff_tokens',
    ];

    $rows = DB::connection('pgsql_migrator')->select(<<<'SQL'
        SELECT
            c.relname AS tbl,
            c.relrowsecurity AS rls_on,
            c.relforcerowsecurity AS rls_force,
            (SELECT count(*) FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS pol_cnt
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind = 'r'
          AND EXISTS (
              SELECT 1
              FROM information_schema.columns col
              WHERE col.table_schema = 'public'
                AND col.table_name = c.relname
                AND col.column_name = 'tenant_id'
          )
        ORDER BY c.relname
    SQL);

    $tenantTablesAudited = 0;
    $violations = [];

    foreach ($rows as $row) {
        if (in_array($row->tbl, $centralPlatformTables, true)) {
            continue;
        }

        $tenantTablesAudited++;

        if (! $row->rls_on || ! $row->rls_force || (int) $row->pol_cnt < 1) {
            $violations[] = sprintf(
                '%s (rls=%s, force=%s, policies=%d)',
                $row->tbl,
                $row->rls_on ? 'true' : 'false',
                $row->rls_force ? 'true' : 'false',
                (int) $row->pol_cnt
            );
        }
    }

    expect($tenantTablesAudited)->toBeGreaterThanOrEqual(60)
        ->and($violations)->toBe([], 'Missing RLS on tenant tables: '.implode(', ', $violations));

    // 2) Zero FLOAT / REAL / DOUBLE PRECISION columns across entire public schema
    $floatColumns = DB::connection('pgsql_migrator')->select(<<<'SQL'
        SELECT table_name, column_name, data_type
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND data_type IN ('real', 'double precision')
    SQL);

    expect($floatColumns)->toHaveCount(0);

    // 3) Required PostgreSQL immutability & integrity triggers across accounting, operations, inventory, purchasing, POS, and audit
    $triggerTables = collect(DB::connection('pgsql_migrator')->select(<<<'SQL'
        SELECT DISTINCT c.relname AS tbl
        FROM pg_trigger t
        JOIN pg_class c ON c.oid = t.tgrelid
        WHERE NOT t.tgisinternal
    SQL))->pluck('tbl')->all();

    $requiredTriggerTables = [
        'audit_logs',
        'journal_entries',
        'invoices',
        'purchase_bills',
        'purchase_returns',
        'stock_transfers',
        'stocktakes',
        'pos_cash_movements',
    ];

    foreach ($requiredTriggerTables as $tbl) {
        expect($triggerTables)->toContain($tbl);
    }
});

it('verifies zero secret leakage, strict cross-tenant billing IDOR & guard isolation, and Laravel production route/config cache readiness', function (): void {
    $superAdmin = SuperAdmin::query()->create([
        'name' => 'Audit Super Admin',
        'email' => 'audit-sa@accounting.local',
        'password' => 'ChangeMe123!',
        'is_active' => true,
    ]);
    $saToken = $superAdmin->createToken('sa-audit', ['super_admin'])->plainTextToken;

    // Seed real secret credentials into PaymentGateway (moyasar) & PlatformMailConfig (resend)
    $secretGatewayKey = 'sk_live_SUPER_SECRET_MOYASAR_987654321';
    $secretWebhookKey = 'whsec_SUPER_SECRET_WEBHOOK_123456789';
    $secretResendKey = 're_live_SUPER_SECRET_RESEND_555444333';

    app(PaymentGatewayManager::class)->updateGateway(PaymentGateway::CODE_MOYASAR, [
        'is_enabled' => true,
        'mode' => PaymentGateway::MODE_LIVE,
        'public_config' => ['publishable_key' => 'pk_live_public_safe_value'],
        'credentials' => [
            'secret_key' => $secretGatewayKey,
            'webhook_secret' => $secretWebhookKey,
        ],
    ], $superAdmin);

    app(PlatformMailService::class)->updateConfig([
        'driver' => 'resend',
        'is_active' => true,
        'from_name' => 'Accounting Audit',
        'from_email' => 'no-reply@accounting.local',
        'api_key' => $secretResendKey,
    ], $superAdmin);

    // Setup Tenant A & Tenant B with owner tokens
    $planA = Plan::query()->create([
        'code' => 'audit-starter',
        'name_ar' => 'الباقة الأساسية',
        'name_en' => 'Starter',
        'price_monthly' => '199.0000',
        'price_yearly' => '1990.0000',
        'currency' => 'SAR',
        'is_public' => true,
        'is_active' => true,
    ]);
    $planB = Plan::query()->create([
        'code' => 'audit-growth',
        'name_ar' => 'باقة النمو',
        'name_en' => 'Growth',
        'price_monthly' => '499.0000',
        'price_yearly' => '4990.0000',
        'currency' => 'SAR',
        'is_public' => true,
        'is_active' => true,
    ]);

    $tenantA = Tenant::query()->create([
        'name' => 'Audit Tenant A',
        'slug' => 'audit-tenant-a',
        'status' => Tenant::STATUS_ACTIVE,
        'plan_id' => $planA->id,
    ]);
    $tenantB = Tenant::query()->create([
        'name' => 'Audit Tenant B',
        'slug' => 'audit-tenant-b',
        'status' => Tenant::STATUS_ACTIVE,
        'plan_id' => $planA->id,
    ]);

    $context = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);

    $createOwnerToken = static function (Tenant $t, string $email) use ($context, $rbac): array {
        /** @var User $u */
        $u = $context->runForTenant($t, static function () use ($t, $email, $rbac): User {
            $user = User::query()->create([
                'tenant_id' => $t->id,
                'name' => 'Owner '.$t->slug,
                'email' => $email,
                'password' => 'Password123!',
            ]);
            $rbac->provisionDefaultsForCurrentTenant($t, $user);

            return $user;
        });

        $token = $u->createToken('audit', ['tenant:'.$t->id])->plainTextToken;

        return [$u, $token];
    };

    [$ownerA, $tokenA] = $createOwnerToken($tenantA, 'owner-a@audit.test');
    [, $tokenB] = $createOwnerToken($tenantB, 'owner-b@audit.test');

    // Create invoice & plan change request belonging to Tenant A
    /** @var PlatformInvoice $invoiceA */
    $invoiceA = app(PlatformBillingService::class)->createInvoice([
        'tenant_id' => $tenantA->id,
        'plan_id' => $planA->id,
        'send_email' => false,
    ], $superAdmin);

    $pcrA = PlanChangeRequest::query()->create([
        'request_number' => 'PCR-2026-9901',
        'tenant_id' => $tenantA->id,
        'requested_by_user_id' => $ownerA->id,
        'current_plan_id' => $planA->id,
        'requested_plan_id' => $planB->id,
        'billing_cycle' => 'monthly',
        'change_type' => 'upgrade',
        'approval_mode' => 'admin_review',
        'status' => PlanChangeRequest::STATUS_PENDING,
    ]);

    // 1) Assert ZERO plaintext secrets or `credentials_encrypted` in public, admin, and tenant API responses
    $publicOptions = $this->getJson('/api/v1/public/checkout/options')->assertOk()->getContent();
    $adminGateways = $this->withHeader('Authorization', 'Bearer '.$saToken)
        ->getJson('/api/v1/super-admin/payment-gateways')->assertOk()->getContent();
    $adminMail = $this->withHeader('Authorization', 'Bearer '.$saToken)
        ->getJson('/api/v1/super-admin/integrations/mail')->assertOk()->getContent();
    $tenantInvoiceRes = $this->withHeaders([
        'X-Tenant-Slug' => $tenantA->slug,
        'Authorization' => 'Bearer '.$tokenA,
    ])->getJson("/api/v1/tenant/billing/invoices/{$invoiceA->id}")->assertOk()->getContent();

    foreach ([$publicOptions, $adminGateways, $adminMail, $tenantInvoiceRes] as $body) {
        expect($body)->not->toContain($secretGatewayKey)
            ->and($body)->not->toContain($secretWebhookKey)
            ->and($body)->not->toContain($secretResendKey)
            ->and($body)->not->toContain('credentials_encrypted');
    }

    // 2) Cross-tenant IDOR: Tenant B attempting to inspect, pay, upload receipt, download PDF, or cancel Tenant A's records -> strict 403
    $headersB = [
        'X-Tenant-Slug' => $tenantB->slug,
        'Authorization' => 'Bearer '.$tokenB,
    ];

    $this->withHeaders($headersB)->getJson("/api/v1/tenant/billing/invoices/{$invoiceA->id}")->assertForbidden();
    $this->withHeaders($headersB)->get("/api/v1/tenant/billing/invoices/{$invoiceA->id}/pdf")->assertForbidden();
    $this->withHeaders($headersB)->postJson("/api/v1/tenant/billing/invoices/{$invoiceA->id}/pay", [
        'gateway_code' => PaymentGateway::CODE_SANDBOX,
    ])->assertForbidden();
    $this->withHeaders($headersB)->post("/api/v1/tenant/billing/invoices/{$invoiceA->id}/bank-receipt", [
        'receipt' => UploadedFile::fake()->create('receipt.pdf', 50, 'application/pdf'),
    ])->assertForbidden();
    $this->withHeaders($headersB)->postJson("/api/v1/tenant/billing/plan-change-requests/{$pcrA->id}/cancel")->assertForbidden();

    // 3) Strict Guard Isolation between Super Admin and Tenant on new Phase 17 endpoints
    $this->withHeader('Authorization', 'Bearer '.$tokenA)
        ->getJson('/api/v1/super-admin/plan-change-requests')
        ->assertForbidden();
    $this->withHeader('Authorization', 'Bearer '.$tokenA)
        ->getJson('/api/v1/super-admin/billing/automation-settings')
        ->assertForbidden();
    $this->withHeader('Authorization', 'Bearer '.$tokenA)
        ->postJson('/api/v1/super-admin/billing/run-reminders')
        ->assertForbidden();

    $this->withHeaders([
        'X-Tenant-Slug' => $tenantA->slug,
        'Authorization' => 'Bearer '.$saToken,
    ])->getJson('/api/v1/tenant/billing/overview')->assertForbidden();

    // 4) Laravel Production Cache Readiness (route:cache + config:cache, ALWAYS cleaned with optimize:clear)
    try {
        expect(Artisan::call('route:cache'))->toBe(0);
        expect(Artisan::call('config:cache'))->toBe(0);
    } finally {
        Artisan::call('optimize:clear');
    }
});
