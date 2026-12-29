<?php

namespace Database\Seeders;

use App\Core\Rbac\TenantPermissions;
use App\Core\Tenancy\TenantContext;
use App\Models\Branch;
use App\Models\Plan;
use App\Models\PosDiningArea;
use App\Models\PosRegister;
use App\Models\PosTable;
use App\Models\Tenant;
use App\Models\TenantRole;
use App\Models\TreasuryAccount;
use App\Models\User;
use App\Services\Accounting\AccountingBootstrapService;
use App\Services\Pos\PosPinService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Database\Seeder;

class DemoTenantsSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment(['local', 'testing'])) {
            return;
        }

        /** @var TenantContext $tenantContext */
        $tenantContext = app(TenantContext::class);
        /** @var TenantRbacService $rbacService */
        $rbacService = app(TenantRbacService::class);
        /** @var AccountingBootstrapService $accountingBootstrap */
        $accountingBootstrap = app(AccountingBootstrapService::class);

        $plans = Plan::query()->whereIn('code', ['business-pos', 'fnb-enterprise'])->get()->keyBy('code');
        if (! isset($plans['business-pos'], $plans['fnb-enterprise'])) {
            return;
        }

        $demoTenants = [
            [
                'plan' => $plans['business-pos'],
                'tenant' => [
                    'name' => 'شركة أفق للتجارة | Ofoq Trading Co.',
                    'slug' => 'ofoq-trading',
                    'status' => Tenant::STATUS_ACTIVE,
                    'locale' => 'ar',
                    'currency' => 'SAR',
                    'timezone' => 'Asia/Riyadh',
                    'settings' => [
                        'name_ar' => 'شركة أفق للتجارة',
                        'name_en' => 'Ofoq Trading Co.',
                        'vat_number' => '310123456700003',
                        'cr_number' => '1010554433',
                        'vat_rate' => '15.0000',
                        'hijri_enabled' => true,
                    ],
                    'features' => $plans['business-pos']->features,
                    'branding' => ['primary_color' => '#0F766E', 'accent_color' => '#0284C7'],
                ],
                'user' => [
                    'name' => 'أحمد المدير',
                    'email' => 'owner@ofoq.local',
                    'password' => 'Password123!',
                    'job_title' => 'المدير العام',
                    'locale' => 'ar',
                ],
            ],
            [
                'plan' => $plans['fnb-enterprise'],
                'tenant' => [
                    'name' => 'مقهى نجد | Najd Cafe',
                    'slug' => 'najd-cafe',
                    'status' => Tenant::STATUS_TRIAL,
                    'trial_ends_at' => now()->addDays(14),
                    'locale' => 'ar',
                    'currency' => 'SAR',
                    'timezone' => 'Asia/Riyadh',
                    'settings' => [
                        'name_ar' => 'مقهى نجد للضيافة',
                        'name_en' => 'Najd Cafe Hospitality',
                        'vat_rate' => '15.0000',
                        'hijri_enabled' => true,
                    ],
                    'features' => $plans['fnb-enterprise']->features,
                    'branding' => ['primary_color' => '#B45309', 'accent_color' => '#D97706'],
                ],
                'user' => [
                    'name' => 'سارة المؤسسة',
                    'email' => 'owner@najdcafe.local',
                    'password' => 'Password123!',
                    'job_title' => 'المؤسس والمدير',
                    'locale' => 'ar',
                ],
            ],
        ];

        $seededTenants = [];
        $seededUsers = [];

        foreach ($demoTenants as $entry) {
            /** @var Tenant $tenant */
            $tenant = Tenant::query()->updateOrCreate(
                ['slug' => $entry['tenant']['slug']],
                array_merge($entry['tenant'], ['plan_id' => $entry['plan']->id])
            );

            $user = $tenantContext->runForTenant($tenant, static function () use ($entry, $tenant, $rbacService, $accountingBootstrap): User {
                $created = User::query()->updateOrCreate(
                    ['email' => $entry['user']['email']],
                    [
                        'name' => $entry['user']['name'],
                        'password' => $entry['user']['password'],
                        'job_title' => $entry['user']['job_title'] ?? null,
                        'locale' => $entry['user']['locale'],
                        'is_active' => true,
                    ]
                );

                if (! $created->hasVerifiedEmail()) {
                    $created->forceFill(['email_verified_at' => now()])->save();
                }

                $rbacService->provisionDefaultsForCurrentTenant($tenant, $created);
                foreach (TenantPermissions::defaultSystemRoles() as $roleDef) {
                    TenantRole::query()
                        ->where('code', $roleDef['code'])
                        ->update(['permissions' => $roleDef['permissions']]);
                }

                $template = $accountingBootstrap->inferTemplateFromFeatures($tenant->features ?? []);
                $accountingBootstrap->initializeForTenant($tenant, $template);

                if ($tenant->hasFeature('pos_retail') || $tenant->hasFeature('pos_fnb')) {
                    if (empty($created->pos_pin_hash)) {
                        app(PosPinService::class)->setPin($created, '1234', $created);
                    }

                    $mainBranch = Branch::query()->orderByDesc('is_main')->first();
                    $mainCash = TreasuryAccount::query()->where('type', 'cash')->first()
                        ?? TreasuryAccount::query()->first();

                    if ($mainBranch !== null && $mainCash !== null) {
                        $existingRegister = PosRegister::withTrashed()->where('code', 'POS-01')->first();
                        if ($existingRegister === null) {
                            PosRegister::query()->create([
                                'branch_id' => $mainBranch->id,
                                'code' => 'POS-01',
                                'name_ar' => 'كاشير الفرع الرئيسي 1',
                                'name_en' => 'Main Branch Register 1',
                                'mode' => $tenant->hasFeature('pos_fnb') ? 'fnb' : 'retail',
                                'cash_treasury_account_id' => $mainCash->id,
                                'thermal_width_mm' => 80,
                                'receipt_header_ar' => data_get($tenant->settings, 'name_ar') ?: $tenant->name,
                                'receipt_header_en' => data_get($tenant->settings, 'name_en') ?: $tenant->name,
                                'receipt_footer_ar' => 'شكراً لتسوقكم معنا — الفاتورة الضريبية المبسطة',
                                'receipt_footer_en' => 'Thank you for your business — Simplified Tax Invoice',
                                'max_cashier_discount_percent' => '5.00',
                            ]);
                        } elseif ($existingRegister->trashed()) {
                            $existingRegister->restore();
                        }
                    }

                    if ($tenant->hasFeature('pos_fnb') && $mainBranch !== null && ! PosDiningArea::query()->exists()) {
                        $hall = PosDiningArea::query()->create([
                            'branch_id' => $mainBranch->id,
                            'name_ar' => 'الصالة الداخلية الرئيسية',
                            'name_en' => 'Main Dining Hall',
                            'sort_order' => 1,
                        ]);

                        foreach ([1, 2, 3, 4] as $num) {
                            PosTable::query()->create([
                                'branch_id' => $mainBranch->id,
                                'dining_area_id' => $hall->id,
                                'code' => "T-0{$num}",
                                'name_ar' => "طاولة {$num}",
                                'name_en' => "Table {$num}",
                                'capacity' => $num <= 2 ? 2 : 4,
                                'status' => 'available',
                            ]);
                        }
                    }
                }

                return $created;
            });

            $seededTenants[$tenant->slug] = $tenant;
            $seededUsers[$tenant->slug] = $user;
        }

        // Seed accountant colleague on ofoq-trading
        $ofoqTenant = $seededTenants['ofoq-trading'];
        $ofoqOwner = $seededUsers['ofoq-trading'];

        $tenantContext->runForTenant($ofoqTenant, static function () use ($ofoqTenant, $ofoqOwner, $rbacService): void {
            $accountant = User::query()->updateOrCreate(
                ['email' => 'accountant@ofoq.local'],
                [
                    'name' => 'خالد المحاسب',
                    'password' => 'Password123!',
                    'job_title' => 'محاسب أول',
                    'locale' => 'ar',
                    'default_branch_id' => $ofoqOwner->default_branch_id,
                    'is_active' => true,
                ]
            );

            if (! $accountant->hasVerifiedEmail()) {
                $accountant->forceFill(['email_verified_at' => now()])->save();
            }

            $accountantRole = TenantRole::query()->where('code', 'accountant')->first();
            if ($accountantRole !== null) {
                $accountantRole->update([
                    'permissions' => collect(TenantPermissions::defaultSystemRoles())
                        ->firstWhere('code', 'accountant')['permissions'] ?? $accountantRole->permissions,
                ]);
                $rbacService->syncUserRoles($ofoqTenant, $accountant, [$accountantRole->id]);
            }
        });
    }
}
