<?php

namespace App\Core\Rbac;

final class TenantPermissions
{
    public const COMPANY_SETTINGS_VIEW = 'company.settings.view';

    public const COMPANY_SETTINGS_MANAGE = 'company.settings.manage';

    public const BRANCHES_VIEW = 'branches.view';

    public const BRANCHES_MANAGE = 'branches.manage';

    public const USERS_VIEW = 'users.view';

    public const USERS_MANAGE = 'users.manage';

    public const ROLES_VIEW = 'roles.view';

    public const ROLES_MANAGE = 'roles.manage';

    public const TICKETS_VIEW = 'tickets.view';

    public const TICKETS_MANAGE = 'tickets.manage';

    public const CHAT_ACCESS = 'chat.access';

    public const FILES_UPLOAD = 'files.upload';

    public const FILES_DELETE = 'files.delete';

    // Accounting Core permissions (Phase 5)
    public const ACCOUNTING_VIEW = 'accounting.view';

    public const ACCOUNTING_COA_MANAGE = 'accounting.coa.manage';

    public const ACCOUNTING_JOURNALS_MANAGE = 'accounting.journals.manage';

    public const ACCOUNTING_JOURNALS_POST = 'accounting.journals.post';

    public const ACCOUNTING_TREASURY_MANAGE = 'accounting.treasury.manage';

    public const ACCOUNTING_PARTNERS_MANAGE = 'accounting.partners.manage';

    public const ACCOUNTING_PERIODS_LOCK = 'accounting.periods.lock';

    public const ACCOUNTING_COST_CENTERS_MANAGE = 'accounting.cost_centers.manage';

    // Daily Operations permissions (Phase 6)
    public const OPERATIONS_ITEMS_VIEW = 'operations.items.view';

    public const OPERATIONS_ITEMS_MANAGE = 'operations.items.manage';

    public const OPERATIONS_CONTACTS_VIEW = 'operations.contacts.view';

    public const OPERATIONS_CONTACTS_MANAGE = 'operations.contacts.manage';

    public const OPERATIONS_QUOTES_VIEW = 'operations.quotes.view';

    public const OPERATIONS_QUOTES_MANAGE = 'operations.quotes.manage';

    public const OPERATIONS_INVOICES_VIEW = 'operations.invoices.view';

    public const OPERATIONS_INVOICES_MANAGE = 'operations.invoices.manage';

    public const OPERATIONS_INVOICES_POST = 'operations.invoices.post';

    public const OPERATIONS_EXPENSES_VIEW = 'operations.expenses.view';

    public const OPERATIONS_EXPENSES_MANAGE = 'operations.expenses.manage';

    public const OPERATIONS_EXPENSES_POST = 'operations.expenses.post';

    public const OPERATIONS_PAYMENTS_VIEW = 'operations.payments.view';

    public const OPERATIONS_PAYMENTS_MANAGE = 'operations.payments.manage';

    // Reserved forward-compatible permissions for Phases 6-8
    public const ACCOUNTING_MANAGE = 'accounting.manage';

    public const ACCOUNTING_POST = 'accounting.post';

    public const POS_ACCESS = 'pos.access';

    public const POS_REGISTERS_MANAGE = 'pos.registers.manage';

    public const POS_SESSIONS_MANAGE = 'pos.sessions.manage';

    public const POS_OVERRIDE = 'pos.override';

    public const POS_KDS_ACCESS = 'pos.kds.access';

    public const POS_TABLES_MANAGE = 'pos.tables.manage';

    public const POS_SELL = 'pos.sell';

    public const POS_SUPERVISE = 'pos.supervise';

    public const POS_CASH_MOVEMENTS_MANAGE = 'pos.cash_movements.manage';

    // Reports, Print Templates & Excel I/O permissions (Phase 8)
    public const REPORTS_VIEW = 'reports.view';

    public const REPORTS_EXPORT = 'reports.export';

    public const PRINT_TEMPLATES_VIEW = 'print_templates.view';

    public const PRINT_TEMPLATES_MANAGE = 'print_templates.manage';

    public const EXCEL_IMPORT = 'excel.import';

    public const EXCEL_EXPORT = 'excel.export';

    // Advanced Multi-Branch Inventory Engine permissions (Phase 12A)
    public const INVENTORY_VIEW = 'inventory.view';

    public const INVENTORY_MANAGE = 'inventory.manage';

    public const INVENTORY_TRANSFERS_MANAGE = 'inventory.transfers.manage';

    public const INVENTORY_STOCKTAKE_MANAGE = 'inventory.stocktake.manage';

    public const INVENTORY_STOCKTAKE_POST = 'inventory.stocktake.post';

    // Purchasing Cycle permissions (Phase 12B)
    public const PURCHASING_VIEW = 'purchasing.view';

    public const PURCHASING_MANAGE = 'purchasing.manage';

    public const PURCHASING_POST = 'purchasing.post';

    public const PURCHASING_RETURN = 'purchasing.return';

    /**
     * Structured permission registry grouped by module for UI matrices & validation.
     *
     * @return list<array{group: string, label_ar: string, label_en: string, permissions: list<array{code: string, label_ar: string, label_en: string}>}>
     */
    public static function registry(): array
    {
        return [
            [
                'group' => 'company',
                'label_ar' => 'إعدادات وهوية الشركة',
                'label_en' => 'Company Settings & Branding',
                'permissions' => [
                    ['code' => self::COMPANY_SETTINGS_VIEW, 'label_ar' => 'عرض إعدادات الشركة', 'label_en' => 'View Company Settings'],
                    ['code' => self::COMPANY_SETTINGS_MANAGE, 'label_ar' => 'تعديل إعدادات وهوية الشركة', 'label_en' => 'Manage Company Settings & Branding'],
                ],
            ],
            [
                'group' => 'branches',
                'label_ar' => 'الفروع',
                'label_en' => 'Branches',
                'permissions' => [
                    ['code' => self::BRANCHES_VIEW, 'label_ar' => 'عرض الفروع', 'label_en' => 'View Branches'],
                    ['code' => self::BRANCHES_MANAGE, 'label_ar' => 'إدارة الفروع (إضافة/تعديل/حذف)', 'label_en' => 'Manage Branches'],
                ],
            ],
            [
                'group' => 'team',
                'label_ar' => 'الموظفون والأدوار',
                'label_en' => 'Team & RBAC Roles',
                'permissions' => [
                    ['code' => self::USERS_VIEW, 'label_ar' => 'عرض الموظفين', 'label_en' => 'View Users'],
                    ['code' => self::USERS_MANAGE, 'label_ar' => 'إدارة ودعوة الموظفين', 'label_en' => 'Manage & Invite Users'],
                    ['code' => self::ROLES_VIEW, 'label_ar' => 'عرض الأدوار والصلاحيات', 'label_en' => 'View Roles'],
                    ['code' => self::ROLES_MANAGE, 'label_ar' => 'إدارة الأدوار والصلاحيات', 'label_en' => 'Manage Roles & Permissions'],
                ],
            ],
            [
                'group' => 'communication',
                'label_ar' => 'التواصل والدعم والملفات',
                'label_en' => 'Communication, Support & Files',
                'permissions' => [
                    ['code' => self::TICKETS_VIEW, 'label_ar' => 'عرض تذاكر الدعم الفني', 'label_en' => 'View Support Tickets'],
                    ['code' => self::TICKETS_MANAGE, 'label_ar' => 'إنشاء والرد على تذاكر الدعم', 'label_en' => 'Create & Reply to Support Tickets'],
                    ['code' => self::CHAT_ACCESS, 'label_ar' => 'الوصول للشات الداخلي', 'label_en' => 'Access Internal Chat'],
                    ['code' => self::FILES_UPLOAD, 'label_ar' => 'رفع الملفات والمرفقات', 'label_en' => 'Upload Private Files'],
                    ['code' => self::FILES_DELETE, 'label_ar' => 'حذف الملفات', 'label_en' => 'Delete Private Files'],
                ],
            ],
            [
                'group' => 'accounting',
                'label_ar' => 'النواة المحاسبية ودفتر الأستاذ',
                'label_en' => 'Accounting Core & General Ledger',
                'permissions' => [
                    ['code' => self::ACCOUNTING_VIEW, 'label_ar' => 'عرض لوحة السيولة والشجرة والتقارير المحاسبية', 'label_en' => 'View Accounting Dashboard, COA & Reports'],
                    ['code' => self::ACCOUNTING_COA_MANAGE, 'label_ar' => 'إدارة شجرة الحسابات والضرائب الخليجية', 'label_en' => 'Manage Chart of Accounts & Tax Rates'],
                    ['code' => self::ACCOUNTING_JOURNALS_MANAGE, 'label_ar' => 'إنشاء وتعديل مسودات القيود اليومية', 'label_en' => 'Create & Edit Draft Journal Entries'],
                    ['code' => self::ACCOUNTING_JOURNALS_POST, 'label_ar' => 'ترحيل وعكس القيود المحاسبية', 'label_en' => 'Post & Reverse Journal Entries'],
                    ['code' => self::ACCOUNTING_TREASURY_MANAGE, 'label_ar' => 'إدارة الخزائن والبنوك والتحويلات الداخلية', 'label_en' => 'Manage Treasury Accounts & Transfers'],
                    ['code' => self::ACCOUNTING_PARTNERS_MANAGE, 'label_ar' => 'إدارة الشركاء وحركات جاري الشركاء', 'label_en' => 'Manage Partners & Current Accounts'],
                    ['code' => self::ACCOUNTING_PERIODS_LOCK, 'label_ar' => 'إقفال وإعادة فتح الفترات المحاسبية', 'label_en' => 'Lock & Unlock Accounting Periods'],
                    ['code' => self::ACCOUNTING_MANAGE, 'label_ar' => 'إدارة الفواتير والمصاريف (المرحلة 6)', 'label_en' => 'Manage Invoices & Expenses (Phase 6)'],
                    ['code' => self::ACCOUNTING_POST, 'label_ar' => 'ترحيل الفواتير والمستندات (المرحلة 6)', 'label_en' => 'Post Invoices & Documents (Phase 6)'],
                ],
            ],
            [
                'group' => 'operations',
                'label_ar' => 'العمليات اليومية والفواتير والمخزون',
                'label_en' => 'Daily Operations, Invoicing & Catalog',
                'permissions' => [
                    ['code' => self::OPERATIONS_ITEMS_VIEW, 'label_ar' => 'عرض الأصناف والخدمات والإضافات', 'label_en' => 'View Items, Categories & Modifiers'],
                    ['code' => self::OPERATIONS_ITEMS_MANAGE, 'label_ar' => 'إدارة الأصناف وتعديل المخزون', 'label_en' => 'Manage Items & Adjust Inventory'],
                    ['code' => self::OPERATIONS_CONTACTS_VIEW, 'label_ar' => 'عرض العملاء والموردين وأعمار الديون', 'label_en' => 'View Contacts, Statements & Aging'],
                    ['code' => self::OPERATIONS_CONTACTS_MANAGE, 'label_ar' => 'إدارة العملاء والموردين', 'label_en' => 'Manage Customers & Suppliers'],
                    ['code' => self::OPERATIONS_QUOTES_VIEW, 'label_ar' => 'عرض عروض الأسعار', 'label_en' => 'View Quotes'],
                    ['code' => self::OPERATIONS_QUOTES_MANAGE, 'label_ar' => 'إنشاء وتحويل عروض الأسعار', 'label_en' => 'Create & Convert Quotes'],
                    ['code' => self::OPERATIONS_INVOICES_VIEW, 'label_ar' => 'عرض الفواتير الضريبية والإشعارات الدائنة', 'label_en' => 'View Tax Invoices & Credit Notes'],
                    ['code' => self::OPERATIONS_INVOICES_MANAGE, 'label_ar' => 'إنشاء وتعديل مسودات الفواتير والإشعارات الدائنة', 'label_en' => 'Create & Edit Draft Invoices & Credit Notes'],
                    ['code' => self::OPERATIONS_INVOICES_POST, 'label_ar' => 'ترحيل الفواتير الضريبية والإشعارات الدائنة (ZATCA)', 'label_en' => 'Post ZATCA Invoices & Credit Notes'],
                    ['code' => self::OPERATIONS_EXPENSES_VIEW, 'label_ar' => 'عرض المصروفات وفواتير الموردين', 'label_en' => 'View Expenses & Supplier Bills'],
                    ['code' => self::OPERATIONS_EXPENSES_MANAGE, 'label_ar' => 'إنشاء مسودات المصروفات وفواتير الموردين', 'label_en' => 'Create Draft Expenses & Supplier Bills'],
                    ['code' => self::OPERATIONS_EXPENSES_POST, 'label_ar' => 'ترحيل المصروفات وفواتير الموردين', 'label_en' => 'Post Expenses & Supplier Bills'],
                    ['code' => self::OPERATIONS_PAYMENTS_VIEW, 'label_ar' => 'عرض سندات القبض والصرف', 'label_en' => 'View Receipts & Payments'],
                    ['code' => self::OPERATIONS_PAYMENTS_MANAGE, 'label_ar' => 'تسجيل سندات القبض والصرف', 'label_en' => 'Record Receipts & Payments'],
                ],
            ],
            [
                'group' => 'pos',
                'label_ar' => 'نقاط البيع والكاشير والمطبخ (Dual POS & KDS)',
                'label_en' => 'Dual POS (Retail, F&B & KDS)',
                'permissions' => [
                    ['code' => self::POS_ACCESS, 'label_ar' => 'الوصول لشاشة الكاشير وتنفيذ المبيعات', 'label_en' => 'Access POS & Create Sales'],
                    ['code' => self::POS_REGISTERS_MANAGE, 'label_ar' => 'إدارة أجهزة ونقاط البيع', 'label_en' => 'Manage POS Registers'],
                    ['code' => self::POS_SESSIONS_MANAGE, 'label_ar' => 'فتح وإغلاق الورديات وتقارير X/Z-Report', 'label_en' => 'Manage POS Sessions & X/Z Reports'],
                    ['code' => self::POS_OVERRIDE, 'label_ar' => 'اعتماد الخصومات والمرتجعات برقم المشرف (Manager PIN)', 'label_en' => 'Manager PIN Overrides (Discounts & Refunds)'],
                    ['code' => self::POS_KDS_ACCESS, 'label_ar' => 'الوصول لشاشة المطبخ اللحظية (KDS)', 'label_en' => 'Access Live Kitchen Display (KDS)'],
                    ['code' => self::POS_TABLES_MANAGE, 'label_ar' => 'إدارة الصالات والطاولات للمطاعم', 'label_en' => 'Manage Dining Areas & Tables'],
                    ['code' => self::POS_SELL, 'label_ar' => 'البيع عبر شاشة الكاشير', 'label_en' => 'Sell via POS'],
                    ['code' => self::POS_SUPERVISE, 'label_ar' => 'الإشراف على الكاشير', 'label_en' => 'Supervise POS'],
                ],
            ],
            [
                'group' => 'inventory',
                'label_ar' => 'المخزون والمستودعات المتقدمة',
                'label_en' => 'Advanced Inventory & Warehousing',
                'permissions' => [
                    ['code' => self::INVENTORY_VIEW, 'label_ar' => 'عرض أرصدة الفروع ورادار الصلاحية والتشغيلات', 'label_en' => 'View Branch Stocks, Batches & Expiry Radar'],
                    ['code' => self::INVENTORY_MANAGE, 'label_ar' => 'إدارة التشغيلات والمتغيرات والباقات وطباعة الباركود', 'label_en' => 'Manage Batches, Variants, Bundles & Barcode Labels'],
                    ['code' => self::INVENTORY_TRANSFERS_MANAGE, 'label_ar' => 'إنشاء وشحن واستلام التحويلات المخزنية بين الفروع', 'label_en' => 'Create, Ship & Receive Stock Transfers'],
                    ['code' => self::INVENTORY_STOCKTAKE_MANAGE, 'label_ar' => 'فتح وإدخال كميات الجرد المخزني', 'label_en' => 'Start & Count Inventory Stocktakes'],
                    ['code' => self::INVENTORY_STOCKTAKE_POST, 'label_ar' => 'اعتماد الجرد المخزني وترحيل قيد التسوية', 'label_en' => 'Post Stocktakes & Ledger Adjustments'],
                ],
            ],
            [
                'group' => 'purchasing',
                'label_ar' => 'المشتريات المخزنية وأوامر الشراء',
                'label_en' => 'Purchasing & Inventory Procurement',
                'permissions' => [
                    ['code' => self::PURCHASING_VIEW, 'label_ar' => 'عرض أوامر وفواتير ومرتجعات المشتريات', 'label_en' => 'View Purchase Orders, Bills & Returns'],
                    ['code' => self::PURCHASING_MANAGE, 'label_ar' => 'إنشاء وتعديل واعتماد أوامر وفواتير المشتريات', 'label_en' => 'Create, Edit & Approve Purchasing Documents'],
                    ['code' => self::PURCHASING_POST, 'label_ar' => 'ترحيل فواتير المشتريات واستلام المخزون', 'label_en' => 'Post Purchase Bills & Receive Inventory'],
                    ['code' => self::PURCHASING_RETURN, 'label_ar' => 'إصدار وترحيل مرتجعات المشتريات', 'label_en' => 'Issue & Post Purchase Returns'],
                    ['code' => self::ACCOUNTING_COST_CENTERS_MANAGE, 'label_ar' => 'إدارة مراكز التكلفة', 'label_en' => 'Manage Cost Centers'],
                    ['code' => self::POS_CASH_MOVEMENTS_MANAGE, 'label_ar' => 'إيداع وسحب نقدي في درج الكاشير', 'label_en' => 'POS Drawer Cash In / Cash Out'],
                ],
            ],
            [
                'group' => 'reports_io',
                'label_ar' => 'التقارير المالية وقوالب الطباعة و Excel',
                'label_en' => 'Financial Reports, Print Studio & Excel I/O',
                'permissions' => [
                    ['code' => self::REPORTS_VIEW, 'label_ar' => 'عرض التقارير المالية والإقرار الضريبي', 'label_en' => 'View Financial & ZATCA VAT Reports'],
                    ['code' => self::REPORTS_EXPORT, 'label_ar' => 'تصدير التقارير المالية (PDF / Excel)', 'label_en' => 'Export Financial Reports (PDF / Excel)'],
                    ['code' => self::PRINT_TEMPLATES_VIEW, 'label_ar' => 'عرض قوالب الطباعة', 'label_en' => 'View Print Templates'],
                    ['code' => self::PRINT_TEMPLATES_MANAGE, 'label_ar' => 'تصميم وتعديل قوالب الطباعة', 'label_en' => 'Design & Manage Print Templates'],
                    ['code' => self::EXCEL_IMPORT, 'label_ar' => 'استيراد البيانات عبر Excel (Dry-Run)', 'label_en' => 'Import Data via Excel'],
                    ['code' => self::EXCEL_EXPORT, 'label_ar' => 'تصدير البيانات عبر Excel (.xlsx)', 'label_en' => 'Export Data to Excel'],
                ],
            ],
        ];
    }

    /**
     * @return list<string>
     */
    public static function allCodes(): array
    {
        $codes = [];
        foreach (self::registry() as $group) {
            foreach ($group['permissions'] as $perm) {
                $codes[] = $perm['code'];
            }
        }

        return $codes;
    }

    /**
     * Four standard system roles seeded for every newly provisioned tenant.
     *
     * @return list<array{code: string, name_ar: string, name_en: string, is_system: bool, permissions: list<string>}>
     */
    public static function defaultSystemRoles(): array
    {
        return [
            [
                'code' => 'owner',
                'name_ar' => 'مالك الشركة',
                'name_en' => 'Company Owner',
                'is_system' => true,
                'permissions' => self::allCodes(),
            ],
            [
                'code' => 'accountant',
                'name_ar' => 'محاسب',
                'name_en' => 'Accountant',
                'is_system' => true,
                'permissions' => [
                    self::COMPANY_SETTINGS_VIEW,
                    self::BRANCHES_VIEW,
                    self::USERS_VIEW,
                    self::TICKETS_VIEW,
                    self::TICKETS_MANAGE,
                    self::CHAT_ACCESS,
                    self::FILES_UPLOAD,
                    self::ACCOUNTING_VIEW,
                    self::ACCOUNTING_COA_MANAGE,
                    self::ACCOUNTING_JOURNALS_MANAGE,
                    self::ACCOUNTING_JOURNALS_POST,
                    self::ACCOUNTING_TREASURY_MANAGE,
                    self::ACCOUNTING_PARTNERS_MANAGE,
                    self::ACCOUNTING_PERIODS_LOCK,
                    self::ACCOUNTING_MANAGE,
                    self::ACCOUNTING_POST,
                    self::OPERATIONS_ITEMS_VIEW,
                    self::OPERATIONS_ITEMS_MANAGE,
                    self::OPERATIONS_CONTACTS_VIEW,
                    self::OPERATIONS_CONTACTS_MANAGE,
                    self::OPERATIONS_QUOTES_VIEW,
                    self::OPERATIONS_QUOTES_MANAGE,
                    self::OPERATIONS_INVOICES_VIEW,
                    self::OPERATIONS_INVOICES_MANAGE,
                    self::OPERATIONS_INVOICES_POST,
                    self::OPERATIONS_EXPENSES_VIEW,
                    self::OPERATIONS_EXPENSES_MANAGE,
                    self::OPERATIONS_EXPENSES_POST,
                    self::OPERATIONS_PAYMENTS_VIEW,
                    self::OPERATIONS_PAYMENTS_MANAGE,
                    self::REPORTS_VIEW,
                    self::REPORTS_EXPORT,
                    self::PRINT_TEMPLATES_VIEW,
                    self::PRINT_TEMPLATES_MANAGE,
                    self::EXCEL_IMPORT,
                    self::EXCEL_EXPORT,
                    self::INVENTORY_VIEW,
                    self::INVENTORY_MANAGE,
                    self::INVENTORY_TRANSFERS_MANAGE,
                    self::INVENTORY_STOCKTAKE_MANAGE,
                    self::INVENTORY_STOCKTAKE_POST,
                    self::PURCHASING_VIEW,
                    self::PURCHASING_MANAGE,
                    self::PURCHASING_POST,
                    self::PURCHASING_RETURN,
                    self::ACCOUNTING_COST_CENTERS_MANAGE,
                ],
            ],
            [
                'code' => 'branch_manager',
                'name_ar' => 'مدير فرع',
                'name_en' => 'Branch Manager',
                'is_system' => true,
                'permissions' => [
                    self::COMPANY_SETTINGS_VIEW,
                    self::BRANCHES_VIEW,
                    self::BRANCHES_MANAGE,
                    self::USERS_VIEW,
                    self::TICKETS_VIEW,
                    self::TICKETS_MANAGE,
                    self::CHAT_ACCESS,
                    self::FILES_UPLOAD,
                    self::ACCOUNTING_VIEW,
                    self::REPORTS_VIEW,
                    self::OPERATIONS_ITEMS_VIEW,
                    self::OPERATIONS_ITEMS_MANAGE,
                    self::OPERATIONS_CONTACTS_VIEW,
                    self::OPERATIONS_CONTACTS_MANAGE,
                    self::OPERATIONS_QUOTES_VIEW,
                    self::OPERATIONS_QUOTES_MANAGE,
                    self::OPERATIONS_INVOICES_VIEW,
                    self::OPERATIONS_INVOICES_MANAGE,
                    self::OPERATIONS_EXPENSES_VIEW,
                    self::OPERATIONS_EXPENSES_MANAGE,
                    self::OPERATIONS_PAYMENTS_VIEW,
                    self::OPERATIONS_PAYMENTS_MANAGE,
                    self::POS_ACCESS,
                    self::POS_REGISTERS_MANAGE,
                    self::POS_SESSIONS_MANAGE,
                    self::POS_OVERRIDE,
                    self::POS_KDS_ACCESS,
                    self::POS_TABLES_MANAGE,
                    self::POS_SELL,
                    self::POS_SUPERVISE,
                    self::INVENTORY_VIEW,
                    self::INVENTORY_MANAGE,
                    self::INVENTORY_TRANSFERS_MANAGE,
                    self::INVENTORY_STOCKTAKE_MANAGE,
                    self::PURCHASING_VIEW,
                    self::PURCHASING_MANAGE,
                    self::PURCHASING_RETURN,
                    self::POS_CASH_MOVEMENTS_MANAGE,
                ],
            ],
            [
                'code' => 'cashier',
                'name_ar' => 'كاشير',
                'name_en' => 'Cashier',
                'is_system' => true,
                'permissions' => [
                    self::BRANCHES_VIEW,
                    self::CHAT_ACCESS,
                    self::FILES_UPLOAD,
                    self::OPERATIONS_ITEMS_VIEW,
                    self::OPERATIONS_CONTACTS_VIEW,
                    self::POS_ACCESS,
                    self::POS_SESSIONS_MANAGE,
                    self::POS_KDS_ACCESS,
                    self::POS_SELL,
                    self::POS_CASH_MOVEMENTS_MANAGE,
                ],
            ],
        ];
    }
}
