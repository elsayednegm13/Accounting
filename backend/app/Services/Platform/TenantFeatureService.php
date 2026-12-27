<?php

namespace App\Services\Platform;

use App\Models\Plan;
use App\Models\Tenant;

class TenantFeatureService
{
    public const PRESET_FULL_SUITE = 'full_suite';

    public const PRESET_RETAIL_REWAA = 'retail_rewaa';

    public const PRESET_POS_FNB_ONLY = 'pos_fnb_only';

    public const PRESET_POS_RETAIL_ONLY = 'pos_retail_only';

    public const PRESET_SERVICES_ACCOUNTING = 'services_accounting';

    public const PRESET_CUSTOM = 'custom';

    public const VALID_PRESETS = [
        self::PRESET_FULL_SUITE,
        self::PRESET_RETAIL_REWAA,
        self::PRESET_POS_FNB_ONLY,
        self::PRESET_POS_RETAIL_ONLY,
        self::PRESET_SERVICES_ACCOUNTING,
        self::PRESET_CUSTOM,
    ];

    /**
     * Backward-compatible safe defaults: accounting_suite, invoicing_suite, and purchasing_suite
     * default to true when not explicitly overridden to false.
     *
     * @var array<string, bool>
     */
    public const DEFAULT_FEATURES = [
        'accounting_suite' => true,
        'accounting_core' => true,
        'invoicing_suite' => true,
        'purchasing_suite' => true,
        'inventory' => false,
        'pos_retail' => false,
        'pos_fnb' => false,
        'custom_print_templates' => false,
        'excel_io' => false,
        'chat' => true,
        'internal_chat' => true,
        'support_tickets' => true,
    ];

    /**
     * Turnkey deployment presets for Super Admin one-click tenant/plan customization.
     *
     * @var array<string, array<string, bool>>
     */
    public const PRESETS = [
        self::PRESET_FULL_SUITE => [
            'accounting_suite' => true,
            'accounting_core' => true,
            'invoicing_suite' => true,
            'purchasing_suite' => true,
            'inventory' => true,
            'pos_retail' => true,
            'pos_fnb' => true,
            'custom_print_templates' => true,
            'excel_io' => true,
            'chat' => true,
            'internal_chat' => true,
            'support_tickets' => true,
        ],
        self::PRESET_RETAIL_REWAA => [
            'accounting_suite' => true,
            'accounting_core' => true,
            'invoicing_suite' => true,
            'purchasing_suite' => true,
            'inventory' => true,
            'pos_retail' => true,
            'pos_fnb' => false,
            'custom_print_templates' => true,
            'excel_io' => true,
            'chat' => true,
            'internal_chat' => true,
            'support_tickets' => true,
        ],
        self::PRESET_POS_FNB_ONLY => [
            'pos_retail' => true,
            'pos_fnb' => true,
            'accounting_suite' => false,
            'accounting_core' => false,
            'invoicing_suite' => false,
            'purchasing_suite' => false,
            'inventory' => false,
            'excel_io' => false,
            'custom_print_templates' => true,
            'chat' => true,
            'internal_chat' => true,
            'support_tickets' => true,
        ],
        self::PRESET_POS_RETAIL_ONLY => [
            'pos_retail' => true,
            'pos_fnb' => false,
            'accounting_suite' => false,
            'accounting_core' => false,
            'invoicing_suite' => false,
            'purchasing_suite' => false,
            'inventory' => false,
            'excel_io' => false,
            'custom_print_templates' => true,
            'chat' => true,
            'internal_chat' => true,
            'support_tickets' => true,
        ],
        self::PRESET_SERVICES_ACCOUNTING => [
            'accounting_suite' => true,
            'accounting_core' => true,
            'invoicing_suite' => true,
            'purchasing_suite' => false,
            'inventory' => false,
            'pos_retail' => false,
            'pos_fnb' => false,
            'custom_print_templates' => true,
            'excel_io' => true,
            'chat' => true,
            'internal_chat' => true,
            'support_tickets' => true,
        ],
    ];

    /**
     * Single Source of Truth for effective module feature flags of a tenant.
     * Priority: DEFAULT_FEATURES -> plan.features -> tenant.features -> tenant.feature_overrides.
     *
     * @return array<string, bool>
     */
    public function effectiveFeatures(Tenant $tenant): array
    {
        $effective = self::DEFAULT_FEATURES;

        $planFeatures = $tenant->plan?->features;
        if (is_array($planFeatures) && $planFeatures !== []) {
            $effective = $this->applyFeatureLayer($effective, $planFeatures);
        }

        $tenantFeatures = $tenant->features;
        if (is_array($tenantFeatures) && $tenantFeatures !== []) {
            $effective = $this->applyFeatureLayer($effective, $tenantFeatures);
        }

        $overrides = $tenant->feature_overrides;
        if (is_array($overrides) && $overrides !== []) {
            $effective = $this->applyFeatureLayer($effective, $overrides);
        }

        $effective['is_pos_only'] = ($effective['pos_retail'] || $effective['pos_fnb'])
            && ! $effective['accounting_suite']
            && ! $effective['invoicing_suite'];

        return $effective;
    }

    public function hasFeature(Tenant $tenant, string $feature): bool
    {
        $effective = $this->effectiveFeatures($tenant);

        return (bool) ($effective[$feature] ?? false);
    }

    public function isPosOnly(Tenant $tenant): bool
    {
        return (bool) ($this->effectiveFeatures($tenant)['is_pos_only'] ?? false);
    }

    /**
     * Single Source of Truth for effective resource quotas of a tenant.
     * Priority: Plan::DEFAULT_QUOTAS -> plan.quotas -> tenant.quota_overrides.
     *
     * @return array{max_users: int, max_branches: int, max_registers: int, max_storage_mb: int, storage_limit_mb: int}
     */
    public function effectiveQuotas(Tenant $tenant): array
    {
        $planQuotas = is_array($tenant->plan?->quotas) ? $tenant->plan->quotas : [];
        $overrides = is_array($tenant->quota_overrides) ? $tenant->quota_overrides : [];

        $pick = static function (string $key, array $overrideKeys, int $fallback) use ($planQuotas, $overrides): int {
            foreach ($overrideKeys as $ovKey) {
                if (array_key_exists($ovKey, $overrides) && $overrides[$ovKey] !== null && $overrides[$ovKey] !== '') {
                    return max(0, (int) $overrides[$ovKey]);
                }
            }
            if (array_key_exists($key, $planQuotas) && $planQuotas[$key] !== null && $planQuotas[$key] !== '') {
                return max(0, (int) $planQuotas[$key]);
            }

            return $fallback;
        };

        $maxStorageMb = $pick(
            'max_storage_mb',
            ['storage_limit_mb', 'max_storage_mb'],
            (int) Plan::DEFAULT_QUOTAS['max_storage_mb']
        );

        return [
            'max_users' => $pick('max_users', ['max_users'], (int) Plan::DEFAULT_QUOTAS['max_users']),
            'max_branches' => $pick('max_branches', ['max_branches'], (int) Plan::DEFAULT_QUOTAS['max_branches']),
            'max_registers' => $pick('max_registers', ['max_registers'], (int) Plan::DEFAULT_QUOTAS['max_registers']),
            'max_storage_mb' => $maxStorageMb,
            'storage_limit_mb' => $maxStorageMb,
        ];
    }

    /**
     * Return feature map for a given deployment preset key.
     *
     * @return array<string, bool>
     */
    public function presetFeatures(string $preset): array
    {
        return self::PRESETS[$preset] ?? self::PRESETS[self::PRESET_FULL_SUITE];
    }

    /**
     * Return full preset metadata catalog for Super Admin UI.
     *
     * @return list<array<string, mixed>>
     */
    public function presetCatalog(): array
    {
        return [
            [
                'key' => self::PRESET_FULL_SUITE,
                'label_ar' => 'المنظومة الشاملة — كافة الوحدات',
                'label_en' => 'Full Suite — All Modules',
                'description_ar' => 'المحاسبة والفواتير والمشتريات والمخزون وكاشير التجزئة والمطاعم.',
                'description_en' => 'Complete accounting, invoicing, purchasing, inventory, retail & F&B POS.',
                'features' => self::PRESETS[self::PRESET_FULL_SUITE],
            ],
            [
                'key' => self::PRESET_RETAIL_REWAA,
                'label_ar' => 'تجزئة ومخزون متكامل',
                'label_en' => 'Retail & Multi-Branch Inventory',
                'description_ar' => 'متاجر التجزئة مع مخزون متعدد الفروع، مشتريات، محاسبة، وكاشير تجزئة.',
                'description_en' => 'Retail stores with multi-branch stock, purchasing, accounting, and retail POS.',
                'features' => self::PRESETS[self::PRESET_RETAIL_REWAA],
            ],
            [
                'key' => self::PRESET_POS_FNB_ONLY,
                'label_ar' => 'كاشير مقاهي ومطاعم فقط',
                'label_en' => 'Cafes & Restaurants POS Only',
                'description_ar' => 'واجهة سريعة ومركّزة للكاشير والصالات والطاولات وشاشة المطبخ والإضافات دون قوائم محاسبة.',
                'description_en' => 'Focused POS terminal with dining tables, kitchen display, and modifiers — zero accounting clutter.',
                'features' => self::PRESETS[self::PRESET_POS_FNB_ONLY],
            ],
            [
                'key' => self::PRESET_POS_RETAIL_ONLY,
                'label_ar' => 'كاشير تجزئة فقط',
                'label_en' => 'Retail POS Only',
                'description_ar' => 'كاشير بيع سريع للباركود والورديات والإيصالات الحرارية دون تعقيد الفواتير والمحاسبة.',
                'description_en' => 'Fast barcode checkout, shifts, and thermal receipts without full accounting modules.',
                'features' => self::PRESETS[self::PRESET_POS_RETAIL_ONLY],
            ],
            [
                'key' => self::PRESET_SERVICES_ACCOUNTING,
                'label_ar' => 'شركات وخدمات ومحاسبة',
                'label_en' => 'Services & Accounting Suite',
                'description_ar' => 'مكاتب وشركات الخدمات: فواتير ضريبية، عروض أسعار، مصروفات، ومحاسبة كاملة.',
                'description_en' => 'Agencies & service firms: tax invoices, quotes, expenses, and complete accounting.',
                'features' => self::PRESETS[self::PRESET_SERVICES_ACCOUNTING],
            ],
        ];
    }

    /**
     * Cleanly normalize boolean feature overrides with alias synchronization.
     *
     * @param  array<string, mixed>  $input
     * @return array<string, bool>
     */
    public function normalizeFeatureOverrides(array $input): array
    {
        $normalized = [];
        $allowedKeys = array_keys(self::DEFAULT_FEATURES);

        foreach ($input as $key => $value) {
            if (! in_array($key, $allowedKeys, true) || $value === null) {
                continue;
            }
            $normalized[$key] = (bool) $value;
        }

        if (array_key_exists('accounting_suite', $normalized) && ! array_key_exists('accounting_core', $normalized)) {
            $normalized['accounting_core'] = $normalized['accounting_suite'];
        } elseif (array_key_exists('accounting_core', $normalized) && ! array_key_exists('accounting_suite', $normalized)) {
            $normalized['accounting_suite'] = $normalized['accounting_core'];
        }

        if (array_key_exists('chat', $normalized) && ! array_key_exists('internal_chat', $normalized)) {
            $normalized['internal_chat'] = $normalized['chat'];
        } elseif (array_key_exists('internal_chat', $normalized) && ! array_key_exists('chat', $normalized)) {
            $normalized['chat'] = $normalized['internal_chat'];
        }

        return $normalized;
    }

    /**
     * Cleanly normalize integer quota overrides (omitting nulls/empties so plan defaults apply).
     *
     * @param  array<string, mixed>  $input
     * @return array<string, int>
     */
    public function normalizeQuotaOverrides(array $input): array
    {
        $normalized = [];

        foreach (['max_users', 'max_branches', 'max_registers'] as $key) {
            if (array_key_exists($key, $input) && $input[$key] !== null && $input[$key] !== '') {
                $normalized[$key] = max(0, (int) $input[$key]);
            }
        }

        $storageRaw = $input['storage_limit_mb'] ?? $input['max_storage_mb'] ?? null;
        if ($storageRaw !== null && $storageRaw !== '') {
            $val = max(0, (int) $storageRaw);
            $normalized['max_storage_mb'] = $val;
            $normalized['storage_limit_mb'] = $val;
        }

        return $normalized;
    }

    /**
     * @param  array<string, bool>  $base
     * @param  array<string, mixed>  $layer
     * @return array<string, bool>
     */
    private function applyFeatureLayer(array $base, array $layer): array
    {
        $hasAccountingSuite = array_key_exists('accounting_suite', $layer) && $layer['accounting_suite'] !== null;
        $hasAccountingCore = array_key_exists('accounting_core', $layer) && $layer['accounting_core'] !== null;
        $hasChat = array_key_exists('chat', $layer) && $layer['chat'] !== null;
        $hasInternalChat = array_key_exists('internal_chat', $layer) && $layer['internal_chat'] !== null;

        foreach ($layer as $key => $val) {
            if ($val === null || ! is_string($key)) {
                continue;
            }
            $base[$key] = (bool) $val;
        }

        if ($hasAccountingSuite && ! $hasAccountingCore) {
            $base['accounting_core'] = (bool) $layer['accounting_suite'];
        } elseif ($hasAccountingCore && ! $hasAccountingSuite) {
            $base['accounting_suite'] = (bool) $layer['accounting_core'];
        }

        if ($hasChat && ! $hasInternalChat) {
            $base['internal_chat'] = (bool) $layer['chat'];
        } elseif ($hasInternalChat && ! $hasChat) {
            $base['chat'] = (bool) $layer['internal_chat'];
        }

        return $base;
    }
}
