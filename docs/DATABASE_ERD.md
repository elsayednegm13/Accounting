# خريطة قاعدة البيانات والعلاقات والقيود (Database ERD & Schema Catalog — `v2.9`)

> **محرك قاعدة البيانات:** `PostgreSQL 16` | **إجمالي الجداول:** `86` جدولاً (`23` مركزياً + `63` معزولاً بـ `ENABLE + FORCE ROW LEVEL SECURITY`)
> **المفاتيح الأساسية:** `UUID` (UUIDv7) | **المبالغ والكميات:** `NUMERIC(18,4)` (`0` أعمدة `FLOAT` أو `DOUBLE PRECISION`)
> **حماية النزاهة:** `21` Trigger في PostgreSQL + `33` فهرساً مركّباً/وظيفياً للأداء + دالة `SECURITY DEFINER` واحدة محدودة الصلاحية.

---

## 1. مخطط العلاقات المعماري العام (High-Level Domain ERD)

```mermaid
erDiagram
    PLANS ||--o{ TENANTS : "plan_id"
    PLANS ||--o{ PLATFORM_SUBSCRIPTIONS : "plan_id"
    TENANTS ||--o{ PLATFORM_SUBSCRIPTIONS : "tenant_id"
    TENANTS ||--o{ PLATFORM_INVOICES : "tenant_id"
    TENANTS ||--o{ PLAN_CHANGE_REQUESTS : "tenant_id"
    TENANTS ||--o{ BRANCHES : "tenant_id (FORCE RLS)"
    TENANTS ||--o{ USERS : "tenant_id (FORCE RLS)"
    USERS ||--o{ USER_BRANCHES : "branch_access_mode"
    BRANCHES ||--o{ USER_BRANCHES : "branch_id"

    TENANTS ||--o{ FISCAL_YEARS : "tenant_id"
    FISCAL_YEARS ||--o{ ACCOUNTING_PERIODS : "fiscal_year_id"
    TENANTS ||--o{ ACCOUNTS : "parent_id self-FK"
    TENANTS ||--o{ COST_CENTERS : "parent_id self-FK"
    JOURNAL_ENTRIES ||--|{ JOURNAL_ENTRY_LINES : "balanced debit=credit trigger"
    ACCOUNTS ||--o{ JOURNAL_ENTRY_LINES : "account_id"

    CONTACTS ||--o{ QUOTES : "customer"
    CONTACTS ||--o{ INVOICES : "customer"
    CONTACTS ||--o{ EXPENSES : "supplier"
    CONTACTS ||--o{ PURCHASE_ORDERS : "supplier"
    CONTACTS ||--o{ PURCHASE_BILLS : "supplier"
    CONTACTS ||--o{ PAYMENTS : "contact_id"

    ITEMS ||--o{ BRANCH_ITEM_STOCKS : "WAC per branch"
    ITEMS ||--o{ ITEM_BATCHES : "FEFO batch & expiry"
    ITEMS ||--o{ INVENTORY_MOVEMENTS : "stock ledger"
    STOCK_TRANSFERS ||--|{ STOCK_TRANSFER_LINES : "in_transit / instant"
    STOCKTAKES ||--|{ STOCKTAKE_LINES : "variance JE"

    POS_REGISTERS ||--o{ POS_SESSIONS : "shifts"
    POS_SESSIONS ||--o{ POS_ORDERS : "offline idempotent"
    POS_SESSIONS ||--o{ POS_CASH_MOVEMENTS : "cash_in / cash_out"
    POS_ORDERS ||--o{ POS_KITCHEN_TICKETS : "KDS"
```

---

## 2. الجداول المركزية للمنصة والبنية التحتية (`23` جدولاً — بدون RLS)

| الفئة | الجداول | الغرض الأساسي |
| :--- | :--- | :--- |
| **إدارة المنصة والهوية** | `super_admins`, `plans`, `tenants`, `platform_settings`, `tenant_handoff_tokens` | مشرفو المنصة، الباقات والحدود، سجل الشركات والنطاقات، إعدادات CMS والهوية والوسائط (`branding`, `cms_layout`, `cms_media`, `billing`)، ورموز الدخول الفوري |
| **الفوترة والاشتراكات والتجارة** | `platform_subscriptions`, `platform_invoices`, `plan_change_requests`, `checkout_sessions`, `payment_gateways` | اشتراكات الشركات، فواتير المنصة بـ ZATCA QR، طلبات تغيير الباقة الهجينة، جلسات الاشتراك الذاتي، بوابات الدفع والتحويل البنكي |
| **البريد والتسويق والتنبيهات** | `platform_mail_configs`, `email_delivery_logs`, `email_campaigns`, `contact_leads`, `super_admin_notifications` | تكامل Resend/SMTP وسجل الإرسال، الحملات البريدية، طلبات التواصل وعروض الأسعار، وإشعارات السوبر أدمن |
| **بنية Laravel الأساسية** | `personal_access_tokens`, `sessions`, `cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs`, `migrations` | توكنات Sanctum (مع `ip_address` و`user_agent`), الكاش، طوابير العمل (`mail,default`)، وسجل الترحيلات |

---

## 3. الجداول المعزولة للشركات (`63` جدولاً — `ENABLE + FORCE ROW LEVEL SECURITY`)

جميع هذه الجداول تحتوي على عمود `tenant_id UUID` وتخضع لسياسة Fail-Closed موحدة:
```sql
USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
```

| الوحدة (Domain) | العدد | الجداول |
| :--- | :---: | :--- |
| **1. النواة والصلاحيات والفروع والأمان** | **10** | `users`, `password_reset_tokens`, `branches`, `user_branches`, `tenant_roles`, `tenant_role_user`, `tenant_files`, `tenant_notifications`, `audit_logs`, `support_tickets`, `support_ticket_messages` *(ملاحظة: `support_tickets` و`support_ticket_messages` تدعمان عزل الشركة مع استثناء السوبر أدمن؛ المجموع الدقيق هنا 11 جدولاً)* |
| **2. النواة المحاسبية والسيولة** | **8** | `fiscal_years`, `accounting_periods`, `accounts`, `cost_centers`, `tax_rates`, `treasury_accounts`, `company_partners`, `journal_entries`, `journal_entry_lines` *(9 جداول)* |
| **3. العمليات اليومية والفوترة والعملاء** | **9** | `contacts`, `quotes`, `quote_lines`, `invoices`, `invoice_lines`, `expenses`, `expense_lines`, `payments`, `excel_import_jobs` *(9 جداول)* |
| **4. الأصناف والمخزون المتقدم متعدد الفروع** | **13** | `item_categories`, `items`, `item_modifier_groups`, `item_modifiers`, `item_modifier_group_item`, `item_bundle_components`, `branch_item_stocks`, `item_batches`, `inventory_movements`, `stock_transfers`, `stock_transfer_lines`, `stocktakes`, `stocktake_lines` *(13 جدولاً)* |
| **5. دورة المشتريات المخزنية** | **6** | `purchase_orders`, `purchase_order_lines`, `purchase_bills`, `purchase_bill_lines`, `purchase_returns`, `purchase_return_lines` *(6 جداول)* |
| **6. نقاط البيع والمطاعم وشاشة المطبخ** | **9** | `pos_registers`, `pos_sessions`, `pos_cash_movements`, `pos_dining_areas`, `pos_tables`, `pos_orders`, `pos_order_lines`, `pos_order_payments`, `pos_kitchen_tickets` *(9 جداول)* |
| **7. التواصل الداخلي والطباعة** | **6** | `chat_channels`, `chat_channel_members`, `chat_messages`, `chat_message_reactions`, `chatter_entries`, `print_templates` *(6 جداول)* |

> **التحقق الحسابي:** `11 + 9 + 9 + 13 + 6 + 9 + 6 = 63` جدولاً معزولاً بـ `ENABLE + FORCE ROW LEVEL SECURITY` (مُتحقق منها تلقائياً في `PlatformSecurityAndStructuralAuditTest`).

---

## 4. جدول محفّزات الحماية في PostgreSQL (`21` Triggers)

تمنع هذه المحفّزات على مستوى قاعدة البيانات أي تلاعب بالمستندات المرحّلة أو كسر التوازن المحاسبي حتى عند تجاوز طبقة PHP:

| # | الجدول | اسم الـ Trigger | الأحداث | وظيفة الحماية |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `audit_logs` | `trg_audit_logs_immutable` | `BEFORE UPDATE, DELETE` | سجل تدقيق غير قابل للتعديل أو الحذف نهائياً |
| 2 | `journal_entries` | `trg_journal_entries_integrity` | `BEFORE INSERT, UPDATE, DELETE` | التحقق من توازن المدين = الدائن قبل الترحيل ومنع تعديل/حذف القيود المرحّلة أو المعكوسة |
| 3 | `journal_entry_lines` | `trg_journal_entry_lines_immutability` | `BEFORE INSERT, UPDATE, DELETE` | منع إضافة/تعديل/حذف سطور لأي قيد حالته `posted` أو `reversed` |
| 4 | `invoices` | `trg_invoices_immutability` | `BEFORE UPDATE, DELETE` | قفل الفواتير الصادرة/المدفوعة/الملغاة (تسمح فقط بتحديث حالة السداد والمبلغ المدفوع) |
| 5 | `invoice_lines` | `trg_invoice_lines_immutability` | `BEFORE INSERT, UPDATE, DELETE` | منع تعديل سطور فاتورة ضريبية بعد إصدارها |
| 6 | `expenses` | `trg_expenses_immutability` | `BEFORE UPDATE, DELETE` | قفل المصروفات وفواتير الموردين بعد الترحيل |
| 7 | `expense_lines` | `trg_expense_lines_immutability` | `BEFORE INSERT, UPDATE, DELETE` | منع تعديل بنود مصروف مرحّل |
| 8 | `payments` | `trg_payments_immutability` | `BEFORE UPDATE, DELETE` | قفل سندات القبض والصرف بعد ترحيلها |
| 9 | `purchase_bills` | `trg_purchase_bills_immutability` | `BEFORE UPDATE, DELETE` | قفل فواتير المشتريات المخزنية بعد الترحيل (عدا تحديث السداد) |
| 10 | `purchase_bill_lines` | `trg_purchase_bill_lines_immutability` | `BEFORE INSERT, UPDATE, DELETE` | منع تعديل بنود فاتورة مشتريات مرحّلة |
| 11 | `purchase_returns` | `trg_purchase_returns_immutability` | `BEFORE UPDATE, DELETE` | قفل مرتجعات المشتريات بعد الترحيل |
| 12 | `purchase_return_lines` | `trg_purchase_return_lines_immutability` | `BEFORE INSERT, UPDATE, DELETE` | منع تعديل بنود مرتجع مشتريات مرحّل |
| 13 | `stock_transfers` | `trg_stock_transfers_immutability` | `BEFORE UPDATE, DELETE` | قفل التحويلات المخزنية بعد الاستلام أو الإلغاء |
| 14 | `stock_transfer_lines` | `trg_stock_transfer_lines_immutability` | `BEFORE INSERT, UPDATE, DELETE` | منع تعديل بنود تحويل مخزني مكتمل |
| 15 | `stocktakes` | `trg_stocktakes_immutability` | `BEFORE UPDATE, DELETE` | قفل محاضر الجرد بعد ترحيل قيد التسوية |
| 16 | `stocktake_lines` | `trg_stocktake_lines_immutability` | `BEFORE INSERT, UPDATE, DELETE` | منع تعديل سطور جرد مرحّل |
| 17 | `pos_sessions` | `trg_pos_sessions_immutability` | `BEFORE UPDATE, DELETE` | قفل ورديات الكاشير بعد الإغلاق والترحيل |
| 18 | `pos_cash_movements` | `trg_pos_cash_movements_immutability` | `BEFORE UPDATE, DELETE` | منع تعديل أو حذف حركات السحب والإيداع النقدي داخل الوردية |
| 19 | `pos_orders` | `trg_pos_orders_immutability` | `BEFORE UPDATE, DELETE` | قفل فواتير الكاشير المكتملة أو المستردة |
| 20 | `pos_order_lines` | `trg_pos_order_lines_immutability` | `BEFORE INSERT, UPDATE, DELETE` | منع تعديل سطور طلب كاشير مكتمل |
| 21 | `pos_order_payments` | `trg_pos_order_payments_immutability` | `BEFORE INSERT, UPDATE, DELETE` | منع تعديل مدفوعات طلب كاشير مكتمل |

---

## 5. ملخص الفهارس المركّبة والوظيفية للأداء (`33` فهرساً — Migration `2026_01_14_000001`)

| المجموعة | الجداول والأعمدة المفهرسة | عدد الفهارس |
| :--- | :--- | :---: |
| **الفواتير وعروض الأسعار** | `invoices(tenant_id, branch_id, issue_date/status)`, `invoices(tenant_id, contact_id, status)`, `quotes(tenant_id, branch_id, status, created_at)` | 4 |
| **المصروفات والمدفوعات** | `expenses(tenant_id, branch_id, expense_date)`, `expenses(tenant_id, status, due_date)`, `expenses(tenant_id, contact_id, status)`, `payments(tenant_id, branch_id/direction/contact_id, payment_date)` | 6 |
| **دفتر الأستاذ ومراكز التكلفة** | `journal_entries(tenant_id, branch_id, status, entry_date)`, `journal_entries(tenant_id, source_type, source_id)`, `journal_entry_lines(tenant_id, cost_center_id/branch_id, account_id)` | 4 |
| **المخزون والتشغيلات والتحويلات والجرد** | `inventory_movements(tenant_id, branch_id, item_id, created_at)`, `item_batches(tenant_id, status, expiry_date)`, `stock_transfers(tenant_id, status/from_branch_id/to_branch_id, ...)`, `stocktakes(tenant_id, branch_id, status, created_at)` | 6 |
| **المشتريات المخزنية** | `purchase_bills(tenant_id, branch_id, status, bill_date)`, `purchase_bills(tenant_id, contact_id, status, due_date)`, `purchase_orders(tenant_id, branch_id, status, order_date)`, `purchase_returns(tenant_id, branch_id, status, return_date)` | 4 |
| **نقاط البيع والورديات** | `pos_orders(tenant_id, branch_id, status, created_at)`, `pos_orders(tenant_id, session_id, status)`, `pos_orders(tenant_id, COALESCE(offline_created_at, created_at))`, `pos_sessions(tenant_id, branch_id, opened_at)`, `pos_cash_movements(tenant_id, session_id, created_at)` | 5 |
| **فوترة المنصة والدخول الموحّد** | `platform_invoices(status, due_date/paid_at)`, `platform_subscriptions(status, auto_renew, ends_at)`, `users(LOWER(email)) WHERE deleted_at IS NULL` | 4 |

---

## 6. دالة `SECURITY DEFINER` المحدودة (`auth_resolve_tenants_by_email`)

| الخاصية | القيمة الدقيقة |
| :--- | :--- |
| **التوقيع** | `public.auth_resolve_tenants_by_email(p_email TEXT) RETURNS TABLE(tenant_id UUID, user_id UUID)` |
| **الخصائص الأمنية** | `LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp` |
| **الصلاحيات** | `REVOKE ALL ON FUNCTION ... FROM PUBLIC;` · `GRANT EXECUTE ON FUNCTION ... TO accounting_app;` |
| **المخرجات المسموحة** | `tenant_id` و`user_id` فقط (بحد أقصى 20 صفاً للشركات بحالات `active, trial, readonly, suspended` والمستخدمين النشطين غير المحذوفين) — **لا تُرجع كلمة مرور ولا اسم ولا بريد**. |
