<?php

use App\Core\Tenancy\TenantContext;
use App\Models\Account;
use App\Models\Branch;
use App\Models\ChatChannel;
use App\Models\Item;
use App\Models\PaymentGateway;
use App\Models\Plan;
use App\Models\PlanChangeRequest;
use App\Models\PlatformInvoice;
use App\Models\PlatformSubscription;
use App\Models\SuperAdmin;
use App\Models\Tenant;
use App\Models\TenantNotification;
use App\Models\TenantRole;
use App\Models\User;
use App\Services\Accounting\AccountingBootstrapService;
use App\Services\Excel\ExcelExportService;
use App\Services\Operations\InventoryService;
use App\Services\Platform\Payments\PaymentGatewayManager;
use App\Services\Platform\PlanChangeRequestService;
use App\Services\Platform\PlatformBillingService;
use App\Services\Platform\TenantFeatureService;
use App\Services\Tenancy\BranchScopeService;
use App\Services\TenantHub\ChatService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;

function makePhase19TenantSetup(string $slug = 'p19-sec-co', ?Plan $plan = null): array
{
    $plan ??= Plan::query()->create([
        'code' => 'p19-full-'.uniqid(),
        'preset_type' => TenantFeatureService::PRESET_FULL_SUITE,
        'name_ar' => 'الباقة الشاملة',
        'name_en' => 'Full Suite Plan',
        'price_monthly' => '799.0000',
        'price_yearly' => '7990.0000',
        'currency' => 'SAR',
        'trial_days' => 14,
        'is_public' => true,
        'is_active' => true,
        'quotas' => ['max_users' => 50, 'max_branches' => 10, 'max_registers' => 25, 'max_storage_mb' => 51200],
        'features' => TenantFeatureService::PRESETS[TenantFeatureService::PRESET_FULL_SUITE],
    ]);

    $tenant = Tenant::query()->create([
        'name' => 'شركة المرحلة 19',
        'slug' => $slug,
        'status' => Tenant::STATUS_ACTIVE,
        'plan_id' => $plan->id,
        'currency' => 'SAR',
        'deployment_preset' => $plan->preset_type ?: TenantFeatureService::PRESET_FULL_SUITE,
        'features' => $plan->features,
        'subscription_ends_at' => now()->addDays(20),
    ]);

    /** @var TenantContext $ctx */
    $ctx = app(TenantContext::class);
    /** @var TenantRbacService $rbac */
    $rbac = app(TenantRbacService::class);
    /** @var AccountingBootstrapService $bootstrap */
    $bootstrap = app(AccountingBootstrapService::class);

    [$owner, $mainBranch, $jeddahBranch] = $ctx->runForTenant($tenant, static function () use ($tenant, $rbac, $bootstrap): array {
        $owner = User::query()->create([
            'name' => 'مالك الشركة',
            'email' => "owner@{$tenant->slug}.test",
            'password' => 'Password123!',
            'is_active' => true,
        ]);
        $owner->forceFill(['email_verified_at' => now()])->save();

        $rbac->provisionDefaultsForCurrentTenant($tenant, $owner);
        $bootstrap->initializeForTenant($tenant, 'retail');

        $mainBranch = Branch::query()->orderByDesc('is_main')->firstOrFail();
        $jeddahBranch = Branch::query()->create([
            'code' => 'JED-02',
            'name_ar' => 'فرع جدة',
            'name_en' => 'Jeddah Branch',
            'is_main' => false,
            'is_active' => true,
        ]);

        return [$owner, $mainBranch, $jeddahBranch];
    });

    $ownerToken = $owner->createToken('p19-owner', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken;

    return [
        'plan' => $plan,
        'tenant' => $tenant,
        'owner' => $owner,
        'owner_headers' => [
            'Authorization' => 'Bearer '.$ownerToken,
            'X-Tenant-Slug' => $tenant->slug,
        ],
        'main_branch' => $mainBranch,
        'jeddah_branch' => $jeddahBranch,
    ];
}

it('enforces BranchScopeService across manual journal entries, Excel export, and Reverb KDS channel authorization', function (): void {
    $setup = makePhase19TenantSetup('p19-branch-scope');
    /** @var Tenant $tenant */
    $tenant = $setup['tenant'];
    /** @var Branch $mainBranch */
    $mainBranch = $setup['main_branch'];
    /** @var Branch $jeddahBranch */
    $jeddahBranch = $setup['jeddah_branch'];

    /** @var TenantContext $ctx */
    $ctx = app(TenantContext::class);

    [$jeddahMgr, $cashAcc, $revAcc] = $ctx->runForTenant($tenant, static function () use ($tenant, $jeddahBranch): array {
        $role = TenantRole::query()->create([
            'code' => 'p19_branch_mgr',
            'name_ar' => 'مدير فرع',
            'name_en' => 'Branch Manager',
            'is_system' => false,
            'permissions' => [
                'accounting.view',
                'accounting.journals.manage',
                'accounting.journals.post',
                'excel.export',
                'pos.access',
                'pos.kds.access',
            ],
        ]);

        $mgr = User::query()->create([
            'name' => 'مدير جدة',
            'email' => 'jeddah@p19-branch-scope.test',
            'password' => 'Password123!',
            'default_branch_id' => $jeddahBranch->id,
            'branch_access_mode' => User::BRANCH_ACCESS_ASSIGNED,
            'is_active' => true,
        ]);
        $mgr->forceFill(['email_verified_at' => now()])->save();

        app(TenantRbacService::class)->syncUserRoles($tenant, $mgr, [$role->id]);
        app(BranchScopeService::class)->syncUserBranches($tenant, $mgr, User::BRANCH_ACCESS_ASSIGNED, [$jeddahBranch->id]);

        $cashAcc = Account::query()->where('is_group', false)->where('type', 'asset')->firstOrFail();
        $revAcc = Account::query()->where('is_group', false)->where('type', 'revenue')->firstOrFail();

        return [$mgr, $cashAcc, $revAcc];
    });

    $mgrToken = $jeddahMgr->createToken('p19-mgr', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken;
    $mgrHeaders = [
        'Authorization' => 'Bearer '.$mgrToken,
        'X-Tenant-Slug' => $tenant->slug,
    ];

    $today = now()->toDateString();

    // 1. Restricted branch manager CANNOT create a manual journal entry on forbidden Main Branch (403)
    $this->postJson('/api/v1/tenant/accounting/journals', [
        'entry_date' => $today,
        'branch_id' => $mainBranch->id,
        'description' => 'قيد محظور على الفرع الرئيسي',
        'lines' => [
            ['account_id' => $cashAcc->id, 'debit' => '500.0000', 'credit' => '0.0000'],
            ['account_id' => $revAcc->id, 'debit' => '0.0000', 'credit' => '500.0000'],
        ],
    ], $mgrHeaders)->assertStatus(403);

    // Owner creates a draft journal entry on Main Branch
    $ownerJeRes = $this->postJson('/api/v1/tenant/accounting/journals', [
        'entry_date' => $today,
        'branch_id' => $mainBranch->id,
        'description' => 'قيد الفرع الرئيسي',
        'lines' => [
            ['account_id' => $cashAcc->id, 'debit' => '500.0000', 'credit' => '0.0000'],
            ['account_id' => $revAcc->id, 'debit' => '0.0000', 'credit' => '500.0000'],
        ],
    ], $setup['owner_headers'])->assertCreated();

    $mainJeId = $ownerJeRes->json('data.journal.id');

    // Restricted branch manager CANNOT view or post Main Branch journal entry (403)
    $this->getJson("/api/v1/tenant/accounting/journals/{$mainJeId}", $mgrHeaders)->assertStatus(403);
    $this->postJson("/api/v1/tenant/accounting/journals/{$mainJeId}/post", [], $mgrHeaders)->assertStatus(403);

    // 2. Restricted branch manager CANNOT export Excel for forbidden Main Branch (403)
    $this->get("/api/v1/tenant/excel/export/invoices?branch_id={$mainBranch->id}", $mgrHeaders)->assertStatus(403);

    // 3. Reverb KDS private channel authorization enforces BranchScopeService (403 forbidden branch, 200 allowed branch)
    config()->set('broadcasting.default', 'reverb');
    config()->set('broadcasting.connections.reverb.key', 'p19-test-key');
    config()->set('broadcasting.connections.reverb.secret', 'p19-test-secret');
    config()->set('broadcasting.connections.reverb.app_id', 'p19-test-app');
    Broadcast::forgetDrivers();
    require base_path('routes/channels.php');

    $this->postJson('/api/v1/tenant/broadcasting/auth', [
        'socket_id' => '12345.67890',
        'channel_name' => "private-tenant.{$tenant->id}.pos.kds.{$mainBranch->id}",
    ], $mgrHeaders)->assertStatus(403);

    $this->postJson('/api/v1/tenant/broadcasting/auth', [
        'socket_id' => '12345.67890',
        'channel_name' => "private-tenant.{$tenant->id}.pos.kds.{$jeddahBranch->id}",
    ], $mgrHeaders)->assertOk();
});

it('blocks PIN escalation, role privilege escalation, private chat mention leaks, private plans, and unauthorized billing mutations', function (): void {
    $setup = makePhase19TenantSetup('p19-rbac-sec');
    /** @var Tenant $tenant */
    $tenant = $setup['tenant'];
    /** @var User $owner */
    $owner = $setup['owner'];

    /** @var TenantContext $ctx */
    $ctx = app(TenantContext::class);

    [$supervisor, $viewOnlyUser, $outsider, $privateChannel] = $ctx->runForTenant($tenant, static function () use ($tenant, $owner): array {
        $supRole = TenantRole::query()->create([
            'code' => 'p19_supervisor',
            'name_ar' => 'مشرف محدود',
            'name_en' => 'Limited Supervisor',
            'is_system' => false,
            'permissions' => [
                'pos.access',
                'pos.override',
                'users.view',
                'users.manage',
                'roles.view',
                'roles.manage',
                'chat.access',
            ],
        ]);

        $viewRole = TenantRole::query()->create([
            'code' => 'p19_billing_viewer',
            'name_ar' => 'مشاهد الفوترة',
            'name_en' => 'Billing Viewer',
            'is_system' => false,
            'permissions' => ['company.settings.view'],
        ]);

        $cashierRole = TenantRole::query()->where('code', 'cashier')->firstOrFail();

        $supervisor = User::query()->create([
            'name' => 'مشرف الكاشير',
            'email' => 'supervisor@p19-rbac-sec.test',
            'password' => 'Password123!',
            'is_active' => true,
        ]);
        $supervisor->forceFill(['email_verified_at' => now()])->save();

        $viewOnlyUser = User::query()->create([
            'name' => 'مراجع الفوترة',
            'email' => 'viewer@p19-rbac-sec.test',
            'password' => 'Password123!',
            'is_active' => true,
        ]);
        $viewOnlyUser->forceFill(['email_verified_at' => now()])->save();

        $outsider = User::query()->create([
            'name' => 'سالم الخارجي',
            'email' => 'outsider@p19-rbac-sec.test',
            'password' => 'Password123!',
            'is_active' => true,
        ]);
        $outsider->forceFill(['email_verified_at' => now()])->save();

        $rbac = app(TenantRbacService::class);
        $rbac->syncUserRoles($tenant, $supervisor, [$supRole->id]);
        $rbac->syncUserRoles($tenant, $viewOnlyUser, [$viewRole->id]);
        $rbac->syncUserRoles($tenant, $outsider, [$cashierRole->id]);

        // Private channel containing ONLY owner + supervisor (outsider is NOT a member)
        $channel = app(ChatService::class)->createChannel(
            tenant: $tenant,
            creator: $owner,
            type: ChatChannel::TYPE_GROUP,
            memberIds: [$supervisor->id],
            name: 'غرفة الإدارة السرية',
        );

        return [$supervisor, $viewOnlyUser, $outsider, $channel];
    });

    $supHeaders = [
        'Authorization' => 'Bearer '.$supervisor->createToken('sup', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken,
        'X-Tenant-Slug' => $tenant->slug,
    ];
    $viewerHeaders = [
        'Authorization' => 'Bearer '.$viewOnlyUser->createToken('view', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken,
        'X-Tenant-Slug' => $tenant->slug,
    ];
    $outsiderHeaders = [
        'Authorization' => 'Bearer '.$outsider->createToken('out', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken,
        'X-Tenant-Slug' => $tenant->slug,
    ];

    // 1. Non-owner supervisor CANNOT set the Owner's Manager PIN (403)
    $this->postJson('/api/v1/tenant/pos/pin/set', [
        'user_id' => $owner->id,
        'pin' => '9999',
    ], $supHeaders)->assertStatus(403);

    // 2. Non-owner with roles.manage CANNOT create a role containing permissions they do not possess (403)
    $this->postJson('/api/v1/tenant/roles', [
        'code' => 'escalated_role',
        'name_ar' => 'دور متصاعد',
        'name_en' => 'Escalated Role',
        'permissions' => ['accounting.periods.lock', 'company.settings.manage'],
    ], $supHeaders)->assertStatus(403);

    // 3. @mentioning a non-member in a private channel does NOT leak notifications to the outsider
    $this->postJson("/api/v1/tenant/chat/channels/{$privateChannel->id}/messages", [
        'body' => 'تقرير سري جداً @outsider الرجاء عدم مشاركته',
    ], $setup['owner_headers'])->assertCreated();

    $outsiderNotifCount = $ctx->runForTenant($tenant, static fn (): int => TenantNotification::query()
        ->where('user_id', $outsider->id)
        ->count());
    expect($outsiderNotifCount)->toBe(0);

    // 4. Private plan (`is_public = false`) is rejected in BOTH public checkout and tenant plan-change (422)
    $privatePlan = Plan::query()->create([
        'code' => 'vip-hidden-'.uniqid(),
        'preset_type' => TenantFeatureService::PRESET_FULL_SUITE,
        'name_ar' => 'باقة خاصة مخفية',
        'name_en' => 'Private VIP Plan',
        'price_monthly' => '1999.0000',
        'price_yearly' => '19990.0000',
        'currency' => 'SAR',
        'trial_days' => 14,
        'is_public' => false,
        'is_active' => true,
        'quotas' => ['max_users' => 100, 'max_branches' => 50, 'max_registers' => 50, 'max_storage_mb' => 100000],
        'features' => TenantFeatureService::PRESETS[TenantFeatureService::PRESET_FULL_SUITE],
    ]);

    app(PaymentGatewayManager::class)->ensureSeededGateways();

    $this->postJson('/api/v1/public/checkout/sessions', [
        'plan_id' => $privatePlan->id,
        'billing_cycle' => 'monthly',
        'gateway_code' => PaymentGateway::CODE_MOYASAR,
        'payer_name' => 'مختبر خاص',
        'payer_email' => 'vip@test.local',
    ])->assertStatus(422);

    $this->postJson('/api/v1/tenant/billing/plan-change-requests', [
        'requested_plan_id' => $privatePlan->id,
        'billing_cycle' => 'monthly',
    ], $setup['owner_headers'])->assertStatus(422);

    // 5. Billing RBAC split: view-only can GET overview/invoices (200) but CANNOT mutate/upgrade (403); cashier gets 403 on GET invoices
    $this->getJson('/api/v1/tenant/billing/overview', $viewerHeaders)->assertOk();
    $this->getJson('/api/v1/tenant/billing/invoices', $viewerHeaders)->assertOk();
    $this->postJson('/api/v1/tenant/billing/plan-change-requests', [
        'requested_plan_id' => $setup['plan']->id,
        'billing_cycle' => 'yearly',
    ], $viewerHeaders)->assertStatus(403);

    $this->getJson('/api/v1/tenant/billing/invoices', $outsiderHeaders)->assertStatus(403);
});

it('reconciles restrictive overrides on upgrade, handles monthly-to-yearly same-plan upgrades, and cascades voidInvoice to PlanChangeRequest', function (): void {
    Mail::fake();
    app(PaymentGatewayManager::class)->ensureSeededGateways();

    $posOnlyPlan = Plan::query()->create([
        'code' => 'p19-pos-only-'.uniqid(),
        'preset_type' => TenantFeatureService::PRESET_POS_FNB_ONLY,
        'name_ar' => 'كاشير مطاعم فقط',
        'name_en' => 'F&B POS Only',
        'price_monthly' => '249.0000',
        'price_yearly' => '2490.0000',
        'currency' => 'SAR',
        'trial_days' => 14,
        'is_public' => true,
        'is_active' => true,
        'quotas' => ['max_users' => 10, 'max_branches' => 2, 'max_registers' => 4, 'max_storage_mb' => 2048],
        'features' => TenantFeatureService::PRESETS[TenantFeatureService::PRESET_POS_FNB_ONLY],
    ]);

    $fullSuitePlan = Plan::query()->create([
        'code' => 'p19-full-suite-'.uniqid(),
        'preset_type' => TenantFeatureService::PRESET_FULL_SUITE,
        'name_ar' => 'المنظومة الشاملة',
        'name_en' => 'Full Enterprise Suite',
        'price_monthly' => '799.0000',
        'price_yearly' => '7990.0000',
        'currency' => 'SAR',
        'trial_days' => 14,
        'is_public' => true,
        'is_active' => true,
        'quotas' => ['max_users' => 50, 'max_branches' => 10, 'max_registers' => 25, 'max_storage_mb' => 51200],
        'features' => TenantFeatureService::PRESETS[TenantFeatureService::PRESET_FULL_SUITE],
    ]);

    $setup = makePhase19TenantSetup('p19-upgrade-reconcile', $posOnlyPlan);
    /** @var Tenant $tenant */
    $tenant = $setup['tenant'];

    // Simulate legacy restrictive overrides + active monthly subscription
    $tenant->forceFill([
        'deployment_preset' => TenantFeatureService::PRESET_POS_FNB_ONLY,
        'feature_overrides' => [
            'accounting_suite' => false,
            'accounting_core' => false,
            'invoicing_suite' => false,
        ],
        'quota_overrides' => [
            'max_branches' => 1,
            'max_users' => 80, // generous override above target plan -> must be preserved!
        ],
    ])->save();

    app(PlatformBillingService::class)->createSubscription([
        'tenant_id' => $tenant->id,
        'plan_id' => $posOnlyPlan->id,
        'billing_cycle' => PlatformSubscription::CYCLE_MONTHLY,
        'status' => PlatformSubscription::STATUS_ACTIVE,
    ]);

    // 1. Same-plan monthly -> yearly evaluates as `upgrade` + `auto_self_serve` at full yearly price
    $freshTenant = $tenant->fresh(['plan']);
    $samePlanYearlyEval = app(PlanChangeRequestService::class)->evaluatePlanChange(
        $freshTenant,
        $posOnlyPlan,
        PlanChangeRequest::CYCLE_YEARLY
    );
    expect($samePlanYearlyEval['change_type'])->toBe(PlanChangeRequest::TYPE_UPGRADE)
        ->and($samePlanYearlyEval['approval_mode'])->toBe(PlanChangeRequest::MODE_AUTO_SELF_SERVE)
        ->and($samePlanYearlyEval['target_price'])->toBe('2490.0000');

    // 2. Plan switch from pos_fnb_only -> full_suite (admin-reviewed preset switch -> approve -> pay -> reconciles overrides & unlocks accounting_suite)
    $sa = SuperAdmin::query()->create([
        'name' => 'P19 Admin',
        'email' => 'p19-sa@platform.test',
        'password' => 'SuperPass123!',
        'is_active' => true,
    ]);
    $saHeaders = ['Authorization' => 'Bearer '.$sa->createToken('sa', ['guard:super_admin'])->plainTextToken];

    $upgradeRes = $this->postJson('/api/v1/tenant/billing/plan-change-requests', [
        'requested_plan_id' => $fullSuitePlan->id,
        'billing_cycle' => 'monthly',
    ], $setup['owner_headers'])->assertCreated();

    $switchPcrId = $upgradeRes->json('data.request.id');
    $approveSwitchRes = $this->postJson("/api/v1/super-admin/plan-change-requests/{$switchPcrId}/approve", [], $saHeaders)->assertOk();
    $invoiceId = $approveSwitchRes->json('data.invoice.id');
    expect($invoiceId)->not->toBeEmpty();

    // Ensure Moyasar gateway is enabled for instant sandbox payment
    PaymentGateway::query()->where('code', PaymentGateway::CODE_MOYASAR)->update(['is_enabled' => true, 'mode' => 'sandbox']);

    $this->postJson("/api/v1/tenant/billing/invoices/{$invoiceId}/pay", [
        'gateway_code' => PaymentGateway::CODE_MOYASAR,
        'idempotency_key' => 'p19-upgrade-pay-1',
    ], $setup['owner_headers'])
        ->assertOk()
        ->assertJsonPath('data.paid', true);

    $upgradedTenant = Tenant::query()->with('plan')->findOrFail($tenant->id);
    $featureSvc = app(TenantFeatureService::class);
    $quotas = $featureSvc->effectiveQuotas($upgradedTenant);

    expect($upgradedTenant->plan_id)->toBe($fullSuitePlan->id)
        ->and($upgradedTenant->deployment_preset)->toBe(TenantFeatureService::PRESET_FULL_SUITE)
        ->and($featureSvc->hasFeature($upgradedTenant, 'accounting_suite'))->toBeTrue()
        ->and($featureSvc->hasFeature($upgradedTenant, 'invoicing_suite'))->toBeTrue()
        ->and($quotas['max_branches'])->toBe(10)
        ->and($quotas['max_users'])->toBe(80); // generous custom quota preserved!

    // Accounting overview endpoint is now immediately unlocked (200 OK)
    $this->getJson('/api/v1/tenant/accounting/overview', $setup['owner_headers'])->assertOk();

    // 3. Voiding an unpaid plan-change invoice cascades cancellation to its linked PlanChangeRequest
    $yearlyReqRes = $this->postJson('/api/v1/tenant/billing/plan-change-requests', [
        'requested_plan_id' => $fullSuitePlan->id,
        'billing_cycle' => 'yearly',
    ], $setup['owner_headers'])->assertCreated();

    $pcrId = $yearlyReqRes->json('data.request.id');
    $yearlyInvId = $yearlyReqRes->json('data.invoice.id');

    $this->postJson("/api/v1/super-admin/invoices/{$yearlyInvId}/void", [], $saHeaders)
        ->assertOk()
        ->assertJsonPath('data.invoice.status', PlatformInvoice::STATUS_VOID);

    expect(PlanChangeRequest::query()->find($pcrId)?->status)->toBe(PlanChangeRequest::STATUS_CANCELLED);
});

it('neutralizes Excel formulas safely, hides internal billing fields from tenants, and runs inventory overview strictly read-only with 0 UPDATE queries', function (): void {
    // 1. Excel Formula Injection neutralization (while keeping negative numbers & Arabic intact)
    expect(ExcelExportService::sanitizeFormulaCell("=CMD|' /C calc'!A0"))->toBe("'=CMD|' /C calc'!A0")
        ->and(ExcelExportService::sanitizeFormulaCell('+1+1'))->toBe("'+1+1")
        ->and(ExcelExportService::sanitizeFormulaCell('@SUM(A1:A5)'))->toBe("'@SUM(A1:A5)")
        ->and(ExcelExportService::sanitizeFormulaCell('-150.0000'))->toBe('-150.0000')
        ->and(ExcelExportService::sanitizeFormulaCell('شركة أفق للتجارة'))->toBe('شركة أفق للتجارة');

    // 2. Hidden internal billing fields (`bank_receipt_path`, `admin_notes`, `payment_idempotency_key`)
    $setup = makePhase19TenantSetup('p19-hardening');
    /** @var Tenant $tenant */
    $tenant = $setup['tenant'];
    /** @var User $owner */
    $owner = $setup['owner'];

    $inv = app(PlatformBillingService::class)->createInvoice([
        'tenant_id' => $tenant->id,
        'plan_id' => $setup['plan']->id,
        'billing_cycle' => PlatformSubscription::CYCLE_MONTHLY,
        'send_email' => false,
    ]);
    $inv->forceFill([
        'bank_receipt_path' => 'platform/invoice-receipts/secret-internal-path.pdf',
        'payment_idempotency_key' => 'secret-idemp-key',
    ])->save();

    $invoicesRes = $this->getJson('/api/v1/tenant/billing/invoices', $setup['owner_headers'])->assertOk();
    $firstInvoice = $invoicesRes->json('data.invoices.0');
    expect($firstInvoice)->not->toHaveKey('bank_receipt_path')
        ->and($firstInvoice)->not->toHaveKey('payment_idempotency_key');

    // 3. GET /inventory/overview executes ZERO UPDATE queries even when an expired active batch exists
    /** @var TenantContext $ctx */
    $ctx = app(TenantContext::class);
    $ctx->runForTenant($tenant, static function () use ($owner, $setup): void {
        $item = Item::query()->create([
            'type' => Item::TYPE_PRODUCT,
            'item_structure' => Item::STRUCTURE_SIMPLE,
            'sku' => 'P19-EXP-01',
            'name_ar' => 'منتج بتشغيلة منتهية',
            'name_en' => 'Expired Batch Product',
            'unit' => 'box',
            'sale_price' => '50.0000',
            'cost_price' => '25.0000',
            'track_inventory' => true,
            'track_batch_expiry' => true,
        ]);

        app(InventoryService::class)->receiveStock(
            item: $item,
            quantity: '5.0000',
            unitCost: '25.0000',
            branchId: $setup['main_branch']->id,
            batchData: [
                'batch_number' => 'LOT-EXPIRED-1',
                'expiry_date' => now()->subDays(5)->toDateString(),
            ],
            actor: $owner,
        );

        // Force DB status back to 'active' to simulate a batch whose expiry date passed overnight
        DB::connection('pgsql')->table('item_batches')->where('batch_number', 'LOT-EXPIRED-1')->update(['status' => 'active']);
    });

    DB::connection('pgsql')->flushQueryLog();
    DB::connection('pgsql')->enableQueryLog();

    $overviewRes = $this->getJson('/api/v1/tenant/inventory/overview', $setup['owner_headers'])->assertOk();

    $queries = DB::connection('pgsql')->getQueryLog();
    DB::connection('pgsql')->disableQueryLog();

    $updateQueries = array_values(array_filter(
        $queries,
        static fn (array $q): bool => preg_match('/^\s*update\s+/i', (string) ($q['query'] ?? '')) === 1
            && ! str_contains((string) ($q['query'] ?? ''), 'personal_access_tokens')
    ));

    expect($updateQueries)->toBeEmpty()
        ->and($overviewRes->json('data.summary.expired_batches_count'))->toBeGreaterThanOrEqual(1);
});

it('executes /billing/overview in <= 20 SQL queries across 5 plans and verifies PostgreSQL composite indexes exist', function (): void {
    $setup = makePhase19TenantSetup('p19-perf-check');

    // Create 4 additional public plans (5 total) to verify N+1 elimination on /billing/overview
    foreach (range(1, 4) as $idx) {
        Plan::query()->create([
            'code' => "p19-extra-plan-{$idx}-".uniqid(),
            'preset_type' => TenantFeatureService::PRESET_FULL_SUITE,
            'name_ar' => "باقة إضافية {$idx}",
            'name_en' => "Extra Plan {$idx}",
            'price_monthly' => (string) (200 * $idx).'.0000',
            'price_yearly' => (string) (2000 * $idx).'.0000',
            'currency' => 'SAR',
            'trial_days' => 14,
            'is_public' => true,
            'is_active' => true,
            'sort_order' => $idx,
            'quotas' => ['max_users' => 10 * $idx, 'max_branches' => $idx, 'max_registers' => 2 * $idx, 'max_storage_mb' => 2048],
            'features' => TenantFeatureService::PRESETS[TenantFeatureService::PRESET_FULL_SUITE],
        ]);
    }

    // Warm up auth/cache once, then measure exact SQL query count on GET /billing/overview
    $this->getJson('/api/v1/tenant/billing/overview', $setup['owner_headers'])->assertOk();

    DB::connection('pgsql')->flushQueryLog();
    DB::connection('pgsql')->enableQueryLog();

    $res = $this->getJson('/api/v1/tenant/billing/overview', $setup['owner_headers'])->assertOk();

    $queries = DB::connection('pgsql')->getQueryLog();
    DB::connection('pgsql')->disableQueryLog();

    expect(count($res->json('data.available_plans')))->toBeGreaterThanOrEqual(5)
        ->and(count($queries))->toBeLessThanOrEqual(20);

    // Verify PostgreSQL composite & expression indexes exist in pg_indexes
    $indexNames = collect(DB::connection('pgsql')->select(
        "SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname LIKE 'idx_%'"
    ))->pluck('indexname')->all();

    expect(count($indexNames))->toBeGreaterThanOrEqual(24)
        ->and($indexNames)->toContain('idx_users_lower_email')
        ->and($indexNames)->toContain('idx_invoices_ten_br_issue')
        ->and($indexNames)->toContain('idx_je_ten_br_stat_date')
        ->and($indexNames)->toContain('idx_jel_ten_cc_acct')
        ->and($indexNames)->toContain('idx_inv_mov_ten_br_item_crt')
        ->and($indexNames)->toContain('idx_pos_ord_ten_br_stat_crt')
        ->and($indexNames)->toContain('idx_pb_ten_br_stat_date');
});
