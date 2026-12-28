<?php

namespace Database\Seeders;

use App\Models\Plan;
use App\Models\PlatformSetting;
use App\Models\SuperAdmin;
use App\Services\Platform\Payments\PaymentGatewayManager;
use App\Services\Platform\PlatformCacheService;
use App\Services\Platform\PlatformMailService;
use App\Services\Platform\TenantFeatureService;
use Illuminate\Database\Seeder;

class PlansAndCmsSeeder extends Seeder
{
    public function run(): void
    {
        /** @var SuperAdmin $superAdmin */
        $superAdmin = SuperAdmin::query()->updateOrCreate(
            ['email' => strtolower((string) env('SEED_SUPER_ADMIN_EMAIL', 'superadmin@accounting.local'))],
            [
                'name' => (string) env('SEED_SUPER_ADMIN_NAME', 'Platform Super Admin'),
                'password' => (string) env('SEED_SUPER_ADMIN_PASSWORD', 'ChangeMe123!'),
                'is_active' => true,
            ]
        );

        $this->seedPlans();
        $this->seedPlatformSettings($superAdmin);
        app(PaymentGatewayManager::class)->ensureSeededGateways();
        app(PlatformMailService::class)->getConfig();
    }

    private function seedPlans(): void
    {
        $definitions = [
            [
                'code' => 'startup-services',
                'preset_type' => TenantFeatureService::PRESET_SERVICES_ACCOUNTING,
                'name_ar' => 'باقة الشركات الناشئة والخدمات',
                'name_en' => 'Startup & Services',
                'description_ar' => 'مثالية للشركات الناشئة، المكاتب الاستشارية، وشركات الخدمات الباحثة عن محاسبة ذكية وفوترة إلكترونية معتمدة.',
                'description_en' => 'Ideal for startups, agencies, and service businesses needing automated accounting and compliant e-invoicing.',
                'price_monthly' => '199.0000',
                'price_yearly' => '1990.0000',
                'currency' => 'SAR',
                'trial_days' => 14,
                'is_public' => true,
                'is_active' => true,
                'sort_order' => 1,
                'quotas' => [
                    'max_users' => 5,
                    'max_branches' => 1,
                    'max_registers' => 0,
                    'max_storage_mb' => 2048,
                ],
                'features' => [
                    'accounting_core' => true,
                    'accounting_suite' => true,
                    'invoicing_suite' => true,
                    'purchasing_suite' => false,
                    'pos_retail' => false,
                    'pos_fnb' => false,
                    'inventory' => false,
                    'internal_chat' => true,
                    'custom_print_templates' => true,
                    'excel_io' => true,
                ],
            ],
            [
                'code' => 'business-pos',
                'preset_type' => TenantFeatureService::PRESET_RETAIL_REWAA,
                'name_ar' => 'باقة الأعمال ونقاط البيع للتجزئة',
                'name_en' => 'Business & Retail Point of Sale',
                'description_ar' => 'تجمع بين المحاسبة الكاملة وإدارة المخزون ونقاط البيع السريعة لمتاجر التجزئة والعمل المتواصل حتى دون اتصال بالإنترنت.',
                'description_en' => 'Combines complete accounting, multi-branch inventory costing, and uninterrupted Retail Point of Sale.',
                'price_monthly' => '449.0000',
                'price_yearly' => '4490.0000',
                'currency' => 'SAR',
                'trial_days' => 14,
                'is_public' => true,
                'is_active' => true,
                'sort_order' => 2,
                'quotas' => [
                    'max_users' => 15,
                    'max_branches' => 3,
                    'max_registers' => 6,
                    'max_storage_mb' => 10240,
                ],
                'features' => [
                    'accounting_core' => true,
                    'accounting_suite' => true,
                    'invoicing_suite' => true,
                    'purchasing_suite' => true,
                    'pos_retail' => true,
                    'pos_fnb' => false,
                    'inventory' => true,
                    'internal_chat' => true,
                    'custom_print_templates' => true,
                    'excel_io' => true,
                ],
            ],
            [
                'code' => 'fnb-enterprise',
                'preset_type' => TenantFeatureService::PRESET_FULL_SUITE,
                'name_ar' => 'باقة المطاعم والفروع المتكاملة',
                'name_en' => 'Restaurants & Multi-Branch Enterprise',
                'description_ar' => 'الحل الشامل للمطاعم والكافيهات وسلاسل الفروع: الصالات والطاولات، إضافات الوجبات، شاشة المطبخ اللحظية، والبيع دون انقطاع.',
                'description_en' => 'Complete suite for restaurants, cafes, and branch chains: dining tables, meal add-ons, live kitchen display, and uninterrupted checkout.',
                'price_monthly' => '799.0000',
                'price_yearly' => '7990.0000',
                'currency' => 'SAR',
                'trial_days' => 14,
                'is_public' => true,
                'is_active' => true,
                'sort_order' => 3,
                'quotas' => [
                    'max_users' => 50,
                    'max_branches' => 10,
                    'max_registers' => 25,
                    'max_storage_mb' => 51200,
                ],
                'features' => [
                    'accounting_core' => true,
                    'accounting_suite' => true,
                    'invoicing_suite' => true,
                    'purchasing_suite' => true,
                    'pos_retail' => true,
                    'pos_fnb' => true,
                    'inventory' => true,
                    'internal_chat' => true,
                    'custom_print_templates' => true,
                    'excel_io' => true,
                ],
            ],
            [
                'code' => 'pos-fnb-only',
                'preset_type' => TenantFeatureService::PRESET_POS_FNB_ONLY,
                'name_ar' => 'باقة كاشير المقاهي والمطاعم',
                'name_en' => 'Cafes & Restaurants POS Only',
                'description_ar' => 'واجهة سريعة ومركّزة للمقاهي والمطاعم: نقاط البيع، الطاولات، إضافات الوجبات، شاشة المطبخ اللحظية، والعمل دون اتصال.',
                'description_en' => 'Focused point of sale for cafes and restaurants: tables, modifiers, kitchen display, thermal receipts, and offline checkout.',
                'price_monthly' => '249.0000',
                'price_yearly' => '2490.0000',
                'currency' => 'SAR',
                'trial_days' => 14,
                'is_public' => true,
                'is_active' => true,
                'sort_order' => 4,
                'quotas' => [
                    'max_users' => 12,
                    'max_branches' => 2,
                    'max_registers' => 6,
                    'max_storage_mb' => 5120,
                ],
                'features' => TenantFeatureService::PRESETS[TenantFeatureService::PRESET_POS_FNB_ONLY],
            ],
        ];

        foreach ($definitions as $def) {
            Plan::query()->updateOrCreate(['code' => $def['code']], $def);
        }
    }

    private function seedPlatformSettings(SuperAdmin $admin): void
    {
        foreach (PlatformCacheService::defaultPlatformSettings() as $key => $item) {
            PlatformSetting::query()->updateOrCreate(
                ['key' => $key],
                [
                    'group' => $item['group'],
                    'value_ar' => $item['ar'],
                    'value_en' => $item['en'],
                    'meta' => $item['meta'],
                    'updated_by' => $admin->id,
                ]
            );
        }

        app(PlatformCacheService::class)->forgetPublicSite();
    }
}
