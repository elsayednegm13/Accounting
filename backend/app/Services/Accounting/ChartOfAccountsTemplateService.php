<?php

namespace App\Services\Accounting;

class ChartOfAccountsTemplateService
{
    public const TEMPLATE_SERVICES = 'services_startup';

    public const TEMPLATE_RETAIL = 'retail_pos';

    public const TEMPLATE_FNB = 'fnb_restaurant';

    public const VALID_TEMPLATES = [
        self::TEMPLATE_SERVICES,
        self::TEMPLATE_RETAIL,
        self::TEMPLATE_FNB,
    ];

    /**
     * Return structured Chart of Accounts rows ordered parent-before-child for a sector template.
     *
     * @return list<array{
     *   code: string,
     *   parent_code: ?string,
     *   name_ar: string,
     *   name_en: string,
     *   type: string,
     *   sub_type: string,
     *   normal_balance: string,
     *   is_group: bool,
     *   is_system: bool
     * }>
     */
    public function getAccountsForTemplate(string $template): array
    {
        $base = [
            // 1xxx Assets
            ['code' => '1000', 'parent_code' => null, 'name_ar' => 'الأصول', 'name_en' => 'Assets', 'type' => 'asset', 'sub_type' => 'general', 'normal_balance' => 'debit', 'is_group' => true, 'is_system' => true],
            ['code' => '1100', 'parent_code' => '1000', 'name_ar' => 'الأصول المتداولة', 'name_en' => 'Current Assets', 'type' => 'asset', 'sub_type' => 'general', 'normal_balance' => 'debit', 'is_group' => true, 'is_system' => true],
            ['code' => '1110', 'parent_code' => '1100', 'name_ar' => 'النقدية والبنوك', 'name_en' => 'Cash & Banks', 'type' => 'asset', 'sub_type' => 'general', 'normal_balance' => 'debit', 'is_group' => true, 'is_system' => true],
            ['code' => '1111', 'parent_code' => '1110', 'name_ar' => 'الصندوق الرئيسي', 'name_en' => 'Main Cash Safe', 'type' => 'asset', 'sub_type' => 'cash', 'normal_balance' => 'debit', 'is_group' => false, 'is_system' => true],
            ['code' => '1112', 'parent_code' => '1110', 'name_ar' => 'الحساب البنكي الرئيسي', 'name_en' => 'Main Bank Account', 'type' => 'asset', 'sub_type' => 'bank', 'normal_balance' => 'debit', 'is_group' => false, 'is_system' => true],
            ['code' => '1113', 'parent_code' => '1110', 'name_ar' => 'حساب تسوية مدى ونقاط البيع', 'name_en' => 'Mada & POS Clearing', 'type' => 'asset', 'sub_type' => 'pos_clearing', 'normal_balance' => 'debit', 'is_group' => false, 'is_system' => true],
            ['code' => '1120', 'parent_code' => '1100', 'name_ar' => 'الذمم المدينة', 'name_en' => 'Accounts Receivable', 'type' => 'asset', 'sub_type' => 'general', 'normal_balance' => 'debit', 'is_group' => true, 'is_system' => true],
            ['code' => '1121', 'parent_code' => '1120', 'name_ar' => 'ذمم العملاء', 'name_en' => 'Trade Customers Receivable', 'type' => 'asset', 'sub_type' => 'receivable', 'normal_balance' => 'debit', 'is_group' => false, 'is_system' => true],
            ['code' => '1130', 'parent_code' => '1100', 'name_ar' => 'المخزون', 'name_en' => 'Inventory', 'type' => 'asset', 'sub_type' => 'general', 'normal_balance' => 'debit', 'is_group' => true, 'is_system' => true],
            ['code' => '1131', 'parent_code' => '1130', 'name_ar' => 'مخزون البضاعة', 'name_en' => 'Merchandise Inventory', 'type' => 'asset', 'sub_type' => 'inventory', 'normal_balance' => 'debit', 'is_group' => false, 'is_system' => true],
            ['code' => '1132', 'parent_code' => '1130', 'name_ar' => 'بضاعة في الطريق بين الفروع', 'name_en' => 'Inventory In Transit', 'type' => 'asset', 'sub_type' => 'inventory_in_transit', 'normal_balance' => 'debit', 'is_group' => false, 'is_system' => true],
            ['code' => '1140', 'parent_code' => '1100', 'name_ar' => 'ضريبة القيمة المضافة - مدخلات', 'name_en' => 'Input VAT Receivable', 'type' => 'asset', 'sub_type' => 'vat_input', 'normal_balance' => 'debit', 'is_group' => false, 'is_system' => true],

            // 2xxx Liabilities
            ['code' => '2000', 'parent_code' => null, 'name_ar' => 'الالتزامات', 'name_en' => 'Liabilities', 'type' => 'liability', 'sub_type' => 'general', 'normal_balance' => 'credit', 'is_group' => true, 'is_system' => true],
            ['code' => '2100', 'parent_code' => '2000', 'name_ar' => 'الالتزامات المتداولة', 'name_en' => 'Current Liabilities', 'type' => 'liability', 'sub_type' => 'general', 'normal_balance' => 'credit', 'is_group' => true, 'is_system' => true],
            ['code' => '2111', 'parent_code' => '2100', 'name_ar' => 'ذمم الموردين', 'name_en' => 'Accounts Payable', 'type' => 'liability', 'sub_type' => 'payable', 'normal_balance' => 'credit', 'is_group' => false, 'is_system' => true],
            ['code' => '2121', 'parent_code' => '2100', 'name_ar' => 'ضريبة القيمة المضافة - مخرجات', 'name_en' => 'Output VAT Payable', 'type' => 'liability', 'sub_type' => 'vat_output', 'normal_balance' => 'credit', 'is_group' => false, 'is_system' => true],
            ['code' => '2122', 'parent_code' => '2100', 'name_ar' => 'تسوية ضريبة القيمة المضافة (ZATCA)', 'name_en' => 'VAT Settlement (ZATCA)', 'type' => 'liability', 'sub_type' => 'vat_settlement', 'normal_balance' => 'credit', 'is_group' => false, 'is_system' => true],
            ['code' => '2131', 'parent_code' => '2100', 'name_ar' => 'جاري الشركاء', 'name_en' => 'Partners Current Accounts', 'type' => 'liability', 'sub_type' => 'partner_current', 'normal_balance' => 'credit', 'is_group' => true, 'is_system' => true],

            // 3xxx Equity
            ['code' => '3000', 'parent_code' => null, 'name_ar' => 'حقوق الملكية', 'name_en' => 'Equity', 'type' => 'equity', 'sub_type' => 'general', 'normal_balance' => 'credit', 'is_group' => true, 'is_system' => true],
            ['code' => '3101', 'parent_code' => '3000', 'name_ar' => 'رأس المال', 'name_en' => 'Paid-in Share Capital', 'type' => 'equity', 'sub_type' => 'capital', 'normal_balance' => 'credit', 'is_group' => false, 'is_system' => true],
            ['code' => '3201', 'parent_code' => '3000', 'name_ar' => 'الأرباح المبقاة', 'name_en' => 'Retained Earnings', 'type' => 'equity', 'sub_type' => 'retained_earnings', 'normal_balance' => 'credit', 'is_group' => false, 'is_system' => true],

            // 4xxx Revenue
            ['code' => '4000', 'parent_code' => null, 'name_ar' => 'الإيرادات', 'name_en' => 'Revenue', 'type' => 'revenue', 'sub_type' => 'general', 'normal_balance' => 'credit', 'is_group' => true, 'is_system' => true],
            ['code' => '4101', 'parent_code' => '4000', 'name_ar' => 'إيرادات المبيعات والخدمات', 'name_en' => 'Sales & Services Revenue', 'type' => 'revenue', 'sub_type' => 'sales_revenue', 'normal_balance' => 'credit', 'is_group' => false, 'is_system' => true],
            ['code' => '4102', 'parent_code' => '4000', 'name_ar' => 'إيرادات نقاط البيع (POS)', 'name_en' => 'POS Sales Revenue', 'type' => 'revenue', 'sub_type' => 'pos_revenue', 'normal_balance' => 'credit', 'is_group' => false, 'is_system' => true],
            ['code' => '4109', 'parent_code' => '4000', 'name_ar' => 'مردودات ومسموحات المبيعات', 'name_en' => 'Sales Returns & Allowances', 'type' => 'revenue', 'sub_type' => 'sales_returns', 'normal_balance' => 'debit', 'is_group' => false, 'is_system' => true],
            ['code' => '4210', 'parent_code' => '4000', 'name_ar' => 'فروق وزيادة الجرد المخزني', 'name_en' => 'Inventory Overage Gain', 'type' => 'revenue', 'sub_type' => 'inventory_gain', 'normal_balance' => 'credit', 'is_group' => false, 'is_system' => true],

            // 5xxx Expenses & COGS
            ['code' => '5000', 'parent_code' => null, 'name_ar' => 'المصروفات وتكلفة الإيراد', 'name_en' => 'Expenses & Cost of Revenue', 'type' => 'expense', 'sub_type' => 'general', 'normal_balance' => 'debit', 'is_group' => true, 'is_system' => true],
            ['code' => '5100', 'parent_code' => '5000', 'name_ar' => 'تكلفة الإيراد والمبيعات', 'name_en' => 'Cost of Goods Sold', 'type' => 'expense', 'sub_type' => 'general', 'normal_balance' => 'debit', 'is_group' => true, 'is_system' => true],
            ['code' => '5101', 'parent_code' => '5100', 'name_ar' => 'تكلفة البضاعة المباعة', 'name_en' => 'Cost of Goods Sold (COGS)', 'type' => 'expense', 'sub_type' => 'cogs', 'normal_balance' => 'debit', 'is_group' => false, 'is_system' => true],
            ['code' => '5120', 'parent_code' => '5100', 'name_ar' => 'خسائر وعجز الجرد المخزني', 'name_en' => 'Inventory Shrinkage & Loss', 'type' => 'expense', 'sub_type' => 'inventory_loss', 'normal_balance' => 'debit', 'is_group' => false, 'is_system' => true],
            ['code' => '5200', 'parent_code' => '5000', 'name_ar' => 'المصروفات التشغيلية والإدارية', 'name_en' => 'Operating Expenses', 'type' => 'expense', 'sub_type' => 'general', 'normal_balance' => 'debit', 'is_group' => true, 'is_system' => true],
            ['code' => '5201', 'parent_code' => '5200', 'name_ar' => 'الرواتب والأجور', 'name_en' => 'Salaries & Wages', 'type' => 'expense', 'sub_type' => 'general', 'normal_balance' => 'debit', 'is_group' => false, 'is_system' => false],
            ['code' => '5202', 'parent_code' => '5200', 'name_ar' => 'الإيجارات والمرافق', 'name_en' => 'Rent & Utilities', 'type' => 'expense', 'sub_type' => 'general', 'normal_balance' => 'debit', 'is_group' => false, 'is_system' => false],
            ['code' => '5203', 'parent_code' => '5200', 'name_ar' => 'التسويق والإعلان', 'name_en' => 'Marketing & Advertising', 'type' => 'expense', 'sub_type' => 'general', 'normal_balance' => 'debit', 'is_group' => false, 'is_system' => false],
            ['code' => '5204', 'parent_code' => '5200', 'name_ar' => 'اشتراكات سحابية ومصاريف إدارية', 'name_en' => 'Cloud Subscriptions & Admin', 'type' => 'expense', 'sub_type' => 'general', 'normal_balance' => 'debit', 'is_group' => false, 'is_system' => false],
            ['code' => '5290', 'parent_code' => '5200', 'name_ar' => 'فروقات وعجز/زيادة الصندوق', 'name_en' => 'Cash Over & Short', 'type' => 'expense', 'sub_type' => 'cash_over_short', 'normal_balance' => 'debit', 'is_group' => false, 'is_system' => true],
        ];

        $servicesExtras = [
            ['code' => '4110', 'parent_code' => '4000', 'name_ar' => 'إيرادات الاستشارات والاشتراكات', 'name_en' => 'Consulting & Retainer Revenue', 'type' => 'revenue', 'sub_type' => 'sales_revenue', 'normal_balance' => 'credit', 'is_group' => false, 'is_system' => false],
            ['code' => '5205', 'parent_code' => '5200', 'name_ar' => 'مصاريف خدمات مهنية وقانونية', 'name_en' => 'Legal & Professional Fees', 'type' => 'expense', 'sub_type' => 'general', 'normal_balance' => 'debit', 'is_group' => false, 'is_system' => false],
        ];

        $retailExtras = [
            ['code' => '1134', 'parent_code' => '1130', 'name_ar' => 'مخزون المعارض ونقاط البيع', 'name_en' => 'Retail Store Inventory', 'type' => 'asset', 'sub_type' => 'inventory', 'normal_balance' => 'debit', 'is_group' => false, 'is_system' => false],
            ['code' => '5102', 'parent_code' => '5100', 'name_ar' => 'تالف وفروقات جرد المخزون', 'name_en' => 'Inventory Shrinkage & Write-Offs', 'type' => 'expense', 'sub_type' => 'cogs', 'normal_balance' => 'debit', 'is_group' => false, 'is_system' => false],
            ['code' => '5210', 'parent_code' => '5200', 'name_ar' => 'مصاريف التغليف والشحن', 'name_en' => 'Packaging & Shipping Expenses', 'type' => 'expense', 'sub_type' => 'general', 'normal_balance' => 'debit', 'is_group' => false, 'is_system' => false],
            ['code' => '5211', 'parent_code' => '5200', 'name_ar' => 'عمولات بوابات الدفع ومدى', 'name_en' => 'Mada & Payment Gateway Fees', 'type' => 'expense', 'sub_type' => 'general', 'normal_balance' => 'debit', 'is_group' => false, 'is_system' => false],
        ];

        $fnbExtras = [
            ['code' => '1133', 'parent_code' => '1130', 'name_ar' => 'مخزون المواد الخام والمطبخ', 'name_en' => 'Kitchen Raw Materials Inventory', 'type' => 'asset', 'sub_type' => 'inventory', 'normal_balance' => 'debit', 'is_group' => false, 'is_system' => false],
            ['code' => '4120', 'parent_code' => '4000', 'name_ar' => 'إيرادات الصالة المحلية (Dine-In)', 'name_en' => 'Dine-In Sales Revenue', 'type' => 'revenue', 'sub_type' => 'pos_revenue', 'normal_balance' => 'credit', 'is_group' => false, 'is_system' => false],
            ['code' => '4121', 'parent_code' => '4000', 'name_ar' => 'إيرادات الطلبات السفرية والتوصيل', 'name_en' => 'Takeaway & Delivery Revenue', 'type' => 'revenue', 'sub_type' => 'pos_revenue', 'normal_balance' => 'credit', 'is_group' => false, 'is_system' => false],
            ['code' => '5103', 'parent_code' => '5100', 'name_ar' => 'تكلفة الأغذية والمشروبات (F&B COGS)', 'name_en' => 'Food & Beverage COGS', 'type' => 'expense', 'sub_type' => 'cogs', 'normal_balance' => 'debit', 'is_group' => false, 'is_system' => false],
            ['code' => '5215', 'parent_code' => '5200', 'name_ar' => 'عمولات تطبيقات التوصيل', 'name_en' => 'Delivery Aggregator Commissions', 'type' => 'expense', 'sub_type' => 'general', 'normal_balance' => 'debit', 'is_group' => false, 'is_system' => false],
            ['code' => '5216', 'parent_code' => '5200', 'name_ar' => 'مستلزمات التغليف والأكواب', 'name_en' => 'Cups & Food Packaging Supplies', 'type' => 'expense', 'sub_type' => 'general', 'normal_balance' => 'debit', 'is_group' => false, 'is_system' => false],
        ];

        return match ($template) {
            self::TEMPLATE_RETAIL => array_merge($base, $retailExtras),
            self::TEMPLATE_FNB => array_merge($base, $retailExtras, $fnbExtras),
            default => array_merge($base, $servicesExtras),
        };
    }

    /**
     * @return list<array{code: string, name_ar: string, name_en: string, rate: string, category: string, zatca_code: string, scope: string, is_default: bool}>
     */
    public function getDefaultGccTaxRates(): array
    {
        return [
            [
                'code' => 'VAT15',
                'name_ar' => 'ضريبة القيمة المضافة القياسية 15%',
                'name_en' => 'Standard VAT 15% (KSA)',
                'rate' => '15.0000',
                'category' => 'standard',
                'zatca_code' => 'S',
                'scope' => 'both',
                'is_default' => true,
            ],
            [
                'code' => 'VAT5',
                'name_ar' => 'ضريبة القيمة المضافة الخليجية 5%',
                'name_en' => 'GCC Standard VAT 5%',
                'rate' => '5.0000',
                'category' => 'standard',
                'zatca_code' => 'S',
                'scope' => 'both',
                'is_default' => false,
            ],
            [
                'code' => 'VAT0',
                'name_ar' => 'خاضع بنسبة صفرية 0%',
                'name_en' => 'Zero-Rated 0%',
                'rate' => '0.0000',
                'category' => 'zero_rated',
                'zatca_code' => 'Z',
                'scope' => 'both',
                'is_default' => false,
            ],
            [
                'code' => 'EXEMPT',
                'name_ar' => 'معفى من الضريبة',
                'name_en' => 'VAT Exempt',
                'rate' => '0.0000',
                'category' => 'exempt',
                'zatca_code' => 'E',
                'scope' => 'both',
                'is_default' => false,
            ],
            [
                'code' => 'OUT_OF_SCOPE',
                'name_ar' => 'خارج نطاق الضريبة',
                'name_en' => 'Out of VAT Scope',
                'rate' => '0.0000',
                'category' => 'out_of_scope',
                'zatca_code' => 'O',
                'scope' => 'both',
                'is_default' => false,
            ],
        ];
    }
}
