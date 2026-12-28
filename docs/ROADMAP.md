# خارطة الطريق المرحلية للمشروع (17-Phase Production Roadmap — `v2.4-billing-automation-audit`)

> **قاعدة الالتزام المرحلي:** لا يُنتقل إلى أي مرحلة قبل اجتياز **بوابة القبول (Verification Gate)** للمرحلة السابقة بالكامل (100% نجاح) وإنشاء الـ `Git Tag` الرسمي الخاص بها. يُمنع تعديل ملفات المراحل المغلقة إلا لضرورة موثقة وبإعادة تشغيل اختبارات عدم التراجع (No-Regression Tests).

---

## ملخص المراحل والوسوم (Phases Overview — Production Release `v2.4-billing-automation-audit`)

| المرحلة | الاسم والتسليمات الفعلية | الـ Git Tag | الحالة |
| :---: | :--- | :--- | :---: |
| **Phase 0** | التأسيس، الدستور الهندسي، المعمارية، وهيكل Monorepo | `v0.0-init` | ✅ مكتمل |
| **Phase 1** | البنية التحتية Docker، نواة Laravel 12، العزل المزدوج + PostgreSQL RLS، الحراس المفصولون، وResend | `v0.1-core` | ✅ مكتمل |
| **Phase 2** | Frontend Monorepo (`pnpm`)، محرك المال الدقيق `@accounting/shared`، نظام التصميم الموحد `@accounting/ui`، والمكونات الذكية بنمط Odoo | `v0.2-ui-kit` | ✅ مكتمل |
| **Phase 3** | طبقة المنصة: الباقات، تأسيس الشركات، CMS المكيش بـ Redis، الدعم الفني بـ RLS، حملات Resend، `apps/super-admin` و`apps/web` | `v0.3-platform` | ✅ مكتمل |
| **Phase 4** | بوابة الشركة `apps/tenant`، الهوية الديناميكية، الفروع، الصلاحيات RBAC، الملفات المعزولة بـ Signed URLs، الشات عبر Reverb، وOdoo Chatter | `v0.4-tenant-hub` | ✅ مكتمل |
| **Phase 5** | النواة المحاسبية: شجرة الحسابات الذكية، محرك القيد المزدوج بـ PostgreSQL Triggers، إقفال الفترات، الضرائب الخليجية، الخزائن، وجاري الشركاء | `v0.5-accounting-core` | ✅ مكتمل |
| **Phase 6** | العمليات اليومية: الأصناف والإضافات والمخزون، العملاء والموردون وأعمار الديون، عروض الأسعار، فواتير ZATCA B2B/B2C وTLV QR، المصروفات، والمدفوعات | `v0.6-operations` | ✅ مكتمل |
| **Phase 7** | نظام الكاشير المزدوج Dual POS (التجزئة + المطاعم والكافيهات KDS)، تطبيق PWA Offline-First (`apps/pos` + Dexie.js + ZATCA QR المحلي)، وورديات X/Z-Report | `v0.7-pos-offline` | ✅ مكتمل |
| **Phase 8** | التقارير المالية الخليجية والإقرار الضريبي ZATCA VAT، استوديو قوالب الطباعة بالسحب والإفلات + Gotenberg 8 PDF عربي، واستيراد/تصدير Excel بـ Dry-Run | `v0.8-reports-io` | ✅ مكتمل |
| **Phase 9** | التحصين الأمني، Rate Limiting، Caddy On-Demand TLS، حزمة Hostinger KVM 4 Docker الإنتاجية، النسخ الاحتياطي المشفر، Golden-Path E2E، ودليل النشر | `v1.0-launch` | ✅ مكتمل |
| **Phase 10** | ترقية نظام التصميم الموحد `@accounting/ui` (Recharts + Framer Motion + 2XL Preview) ومعجم الأعمال الصافي `100% AR / 100% EN` وتجميل `apps/tenant` | `v1.1-design-i18n` | ✅ مكتمل |
| **Phase 11** | المحرك التجاري للسوبر أدمن: الاشتراكات، فواتير المنصة PDF/البريد، بوابات الدفع المشفرة، محرك الاشتراك الذاتي والدخول الفوري، مركز Resend، صندوق عروض الأسعار، والإشعارات | `v1.2-superadmin-commerce` | ✅ مكتمل |
| **Phase 12A** | دستور التصميم `DESIGN_SYSTEM.md` ومحرك المخزون المتقدم متعدد الفروع (WAC، المتغيرات، الباقات المجمّعة، التشغيلات والصلاحية FEFO، التحويلات بخطوتين/فورية، الجرد الحي، وملصقات الباركود) | `v1.3a-inventory-engine` | ✅ مكتمل |
| **Phase 12B** | دورة المشتريات المخزنية الكاملة (أوامر الشراء، فواتير الاستلام، المرتجعات، كشف المورد والإقرار الضريبي)، مراكز التكلفة وفلترة قائمة الدخل، السحب/الإيداع النقدي في الكاشير، ومزامنة FEFO دون اتصال | `v1.3b-purchasing-retail` | ✅ مكتمل |
| **Phase 13** | نظام الملف الشخصي والصور الموقّعة وإدارة الجلسات النشطة للسوبر أدمن والشركات، شاشة اشتراك وفواتير الشركة (`/billing`)، والتطهير اللغوي الكامل في `apps/super-admin` و`apps/pos` | `v1.4-profiles-polish` | ✅ مكتمل |
| **Phase 14** | الموقع التسويقي الفاخر (`apps/web`) بـ Framer Motion وBento Grid وعرض القطاعات الأربعة، تطهير الـ CMS، رحلتا `/checkout` و`/onboarding` والدخول الفوري `/auth/handoff` | `v2.0-flagship-launch` | ✅ مكتمل |
| **Phase 14.1** | إعادة هندسة طبقة Tailwind v4 (`@source` + `@theme` المصدري الخام)، إصلاح Next.js 15 `motion-dom`، وترقية `BrandMark` وشاشات الدخول المنقسمة | `v2.1-visual-overhaul` | ✅ مكتمل |
| **Phase 15** | إعادة هندسة الحقول والنوافذ المنبثقة (`DialogBody`, `StyledSelect`, `SwitchCard`)، دمج رمز الريال السعودي الرسمي (SAMA SVG)، إصلاح ملصقات الباركود، عزل توكن الشركة وكاش الاستعلامات، والترقيم الشامل `ApiPaginator` | `v2.2-ui-forms-sar-perf` | ✅ مكتمل |
| **Phase 16** | نظام نطاق صلاحيات الفروع الصارم بـ 3 مستويات (`BranchScopeService` + مبدّل الفرع العلوي) ونظام التخصيص المنفرد للشركات والباقات (`TenantFeatureService` + قوالب «كاشير فقط» للمطاعم والتجزئة) | `v2.3-branches-modular-pos` | ✅ مكتمل |
| **Phase 17** | محرك تغيير الباقات الهجين (الترقية الذاتية الفورية + مراجعة السوبر أدمن وفحص تعارض الحدود)، أتمتة التذكير والتجديد اليومي، روابط الدفع المباشر من البريد مع إعادة التوجيه الآمن بعد الدخول، التفعيل الذري، والفحص الأمني والتركيبي الشامل (`RELEASE_AUDIT_REPORT.md`) | **`v2.4-billing-automation-audit`** | ✅ مكتمل |

---

## التفاصيل الكاملة لكل مرحلة

### المرحلة 0: التأسيس، الدستور الهندسي، والمعمارية (Initialization & Single Source of Truth)
- **الهدف:** تهيئة مستودع Git على فرع `main`، إنشاء هيكل المجلدات الموحد (Monorepo)، توثيق الدستور الهندسي والمعمارية وخارطة الطريق وسجل الدروس المستفادة، وفحص بيئة التطوير المحلية دون تثبيت أي حزم أو كتابة كود تطبيق.
- **الملفات المستهدفة:**
  - `.gitignore`
  - `README.md`
  - `docs/PROJECT_RULES.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/LESSONS_LEARNED.md`
  - `.gitkeep` داخل: `backend/`, `frontend/apps/web/`, `frontend/apps/super-admin/`, `frontend/apps/tenant/`, `frontend/apps/pos/`, `frontend/packages/ui/`, `docker/`
- **اختبارات القبول (Verification Gate):**
  - التحقق من وجود الفرع `main` وجميع المجلدات والوثائق الأربعة بدون نواقص.
  - التحقق من عدم تثبيت أي حزم أو ملفات كود تطبيق.
  - توثيق مخرجات فحص بيئة الجهاز المحلي كاملة.
- **Git Tag:** `v0.0-init`

---

### المرحلة 1: البنية التحتية، الـ Monorepo، نواة العزل (Zero-Trust RLS)، ونظام التصميم الموحد
- **الهدف:** تأسيس بيئة التشغيل بـ Docker Compose (PostgreSQL 16، Redis 7، Gotenberg 8، Caddy 2)، تهيئة Laravel 12 مع Pest PHP، تهيئة `pnpm` Workspace + Turborepo للتطبيقات الأربعة وحزمة `frontend/packages/ui` (Tailwind CSS + shadcn/ui + CSS Grid + RTL/LTR + Dark/Light + Sonner + حارس التباين WCAG)، وبناء نواة العزل الثلاثي (TenantMiddleware + Global Scope + PostgreSQL RLS + Reserved Subdomains + Separate Guards).
- **الملفات المستهدفة:**
  - `docker/docker-compose.yml`, `docker/caddy/Caddyfile`, `docker/postgres/init-roles.sql`
  - `backend/` (Laravel 12 skeleton, `TenantContext`, `TenantMiddleware`, `BelongsToTenant`, PostgreSQL RLS migrations & helper, `super_admin` & `tenant` Auth Guards, `ReservedSubdomainRule`)
  - `frontend/package.json`, `frontend/pnpm-workspace.yaml`, `frontend/turbo.json`
  - `frontend/packages/ui/` (Design Tokens, RTL/LTR provider, Theme/Contrast Guard, Sonner toaster, Grid Form/Dashboard primitives, Vitest setup)
  - هياكل التشغيل الأولية لـ `frontend/apps/{web,super-admin,tenant,pos}`
- **اختبارات القبول (Verification Gate):**
  - **Pest PHP:** اختبارات العزل بين شركتين (`TenantIsolationTest`) تثبت الفشل المغلق (Fail-Closed) على مستوى Middleware و ORM و SQL المباشر عبر RLS؛ اختبار حظر النطاقات المحجوزة الـ 13؛ اختبار رفض استخدام توكن السوبر أدمن على مسارات الشركات والعكس.
  - **Vitest:** اختبار حارس تباين الألوان WCAG (AA) واختبار تبديل RTL/LTR و Dark/Light.
  - **Build & Types:** `pnpm -r exec tsc --noEmit` و `pnpm build` ناجحة بنسبة 100%.
- **Git Tag:** `v0.1-foundation`

---

### المرحلة 2: بوابة السوبر أدمن، الموقع التعريفي (CMS)، البريد، والدعم الفني
- **الهدف:** بناء طبقة المنصة بالكامل: لوحة السوبر أدمن لإدارة الشركات والباقات وتخصيص الوحدات (`Feature Flags`) وهوية المنصة وإدارة محتوى الموقع التعريفي، والموقع التعريفي ثنائي اللغة بـ Next.js، وتكامل البريد غير المتزامن عبر Resend + Redis Queues، ونظام الدعم الفني المقسّم.
- **الملفات المستهدفة:**
  - `backend/app/Modules/Platform/` (Plans, Features, Tenants Provisioning, CMS, Support Tickets, Platform Branding, Resend Mailables & Queued Jobs)
  - `backend/database/migrations/` (جداول طبقة المنصة والدعم والبريد)
  - `frontend/apps/super-admin/` (لوحة التحكم، إدارة الشركات والباقات والوحدات، محرر CMS، إدارة التذاكر بالأقسام والأولويات، رسائل التحديثات الترويجية)
  - `frontend/apps/web/` (الصفحة الرئيسية، المزايا، الباقات، صفحات CMS ديناميكية، نموذج التسجيل وإنشاء الشركة، ونموذج تذاكر الدعم والتواصل)
- **اختبارات القبول (Verification Gate):**
  - **Pest PHP:** اختبار إنشاء شركة جديدة مع التحقق من النطاق الفرعي المحجوز؛ اختبار تفعيل/تعطيل `Feature Flags` على مستوى الباقة والاستثناء لشركة؛ اختبار توجيه جميع رسائل Resend إلى Redis Queue (`Queue::fake()`)؛ اختبار عزل تذاكر الدعم بين الشركات ورؤية السوبر أدمن الشاملة.
  - **Vitest + Build:** اختبارات مكونات CMS والنماذج، `tsc --noEmit`، و `pnpm build` للجميع بما فيها بناء Next.js SSR.
- **Git Tag:** `v0.2-platform-cms`

---

### المرحلة 3: نواة بوابة الشركات، الصلاحيات، الثيم الديناميكي، الفترات، والملفات
- **الهدف:** بناء البنية التشغيلية لبوابة الشركة (`apps/tenant`): مصادقة المستخدمين مع عزل النطاق الفرعي، إدارة الأدوار والصلاحيات (RBAC)، تخصيص الشعار والألوان عبر CSS Variables مع فحص التباين، إدارة الفروع، السنوات والفترات المحاسبية (`Period Locking`)، نظام الملفات المعزول بـ Signed Temporary URLs، ومكونات Odoo الإنتاجية في `packages/ui`.
- **الملفات المستهدفة:**
  - `backend/app/Modules/TenantHub/` (Users, RBAC, Tenant Settings & Branding, Branches, Fiscal Years & Periods, Isolated Media Storage + Signed URLs, AuditLog service)
  - `frontend/packages/ui/` (Smart Combobox مع Quick Create، Smart Buttons، Keyboard Navigation hooks، DataTable بـ `tabular-nums`)
  - `frontend/apps/tenant/` (تسجيل الدخول، لوحة الإعدادات والهوية، إدارة المستخدمين والصلاحيات، الفروع، الفترات المحاسبية، تذاكر الدعم الخاصة بالشركة)
- **اختبارات القبول (Verification Gate):**
  - **Pest PHP:** اختبار رفض تحميل ملف شركة `B` من مستخدم شركة `A` حتى لو امتلك المسار أو الرابط؛ اختبار فحص MIME/Magic Bytes وحجم الملف؛ اختبار صلاحيات RBAC؛ اختبار عدم إمكانية إغلاق/فتح فترة `hard_closed` وتسجيل كل حدث في `audit_logs` (مع اختبار منع `UPDATE`/`DELETE` على `audit_logs`).
  - **Vitest + Build:** اختبار Smart Combobox و Keyboard Navigation، `tsc --noEmit`، و `pnpm build`.
- **Git Tag:** `v0.3-tenant-hub`

---

### المرحلة 4: النواة المحاسبية، القيد المزدوج، الأصناف والمخزون، واستيراد Excel
- **الهدف:** بناء قلب المحاسبة المتوافق مع المعايير السعودية/الخليجية: دليل الحسابات الشجري، نسب الضرائب الخليجية، محرك القيد المزدوج التلقائي مع قيد PostgreSQL المؤجّل (`Debit === Credit`)، Triggers عدم التعديل/الحذف للمستندات المرحّلة، العملاء والموردون، جدول الأصناف المرن (`service`/`product` + باركود + حسابات الإيراد وCOGS + `track_inventory`)، حركات المخزون (المتوسط المرجح)، ومحرك استيراد/تصدير Excel مع Dry-Run Validation.
- **الملفات المستهدفة:**
  - `backend/app/Modules/Accounting/` (Chart of Accounts seeder SOCPA/GCC, TaxRates, JournalEngine, Immutability & PeriodLock guards, Contacts, Items, Warehouses, StockMovements, COGS service)
  - `backend/app/Modules/Excel/` (Maatwebsite Excel Dry-Run Validator, Queued Importers & UTF-8 BOM Exporters)
  - `backend/database/migrations/` (جداول المحاسبة والمخزون بـ `NUMERIC(18,4)` + PostgreSQL Triggers للتوازن وعدم التعديل)
  - `frontend/apps/tenant/` (شاشات دليل الحسابات، القيود اليومية، العملاء والموردين، الأصناف والمخزون، ومعالج استيراد Excel ذو المرحلتين)
- **اختبارات القبول (Verification Gate):**
  - **Pest PHP:** اختبار رفض PostgreSQL Trigger لأي قيد غير متوازن (`Debit !== Credit`)؛ اختبار رفض تعديل أو حذف قيد مرحّل (`posted`)؛ اختبار رفض قيد بتاريخ ضمن فترة مغلقة؛ اختبار دقة الحسابات المالية لـ `NUMERIC(18,4)` بدون انحراف؛ اختبار احتساب COGS وحركة المخزون؛ اختبار Dry-Run Excel (كشف الأخطاء دون كتابة صف واحد قبل التأكيد).
  - **Vitest + Build:** اختبارات وحدة لمكتبة الحسابات المالية الدقيقة (`decimal.js`)، `tsc --noEmit`، و `pnpm build`.
- **Git Tag:** `v0.4-accounting-core`

---

### المرحلة 5: الفوترة الإلكترونية ZATCA، الدفعات، جاري الشركاء، والتقارير ومؤشرات السيولة
- **الهدف:** بناء دورة المبيعات والمشتريات والمصروفات الكاملة مع جاهزية ZATCA (المرحلة 1 و 2): الفواتير (`B2B`/`B2C`، `uuid`, `icv`, `pih`, `TLV QR`، الهجري/الميلادي)، عروض الأسعار، إشعارات الدائن والمدين، سندات القبض والصرف، المصاريف، جاري الشركاء (`Partner Current Account`)، والتقارير المالية الأساسية ومؤشرات السيولة للشركات الناشئة (`Cash Flow`, `Burn Rate`, `Runway`).
- **الملفات المستهدفة:**
  - `backend/app/Modules/Invoicing/` (Quotations, Invoices, Credit/Debit Notes, Payments & Allocations, Expenses, Partner Current Account, ZatcaEngine: ICV/PIH/Hash/TLV)
  - `backend/app/Modules/Reports/` (Trial Balance, Income Statement, Balance Sheet, VAT Return Report, Partner Statement, Cash Flow / Burn Rate / Runway)
  - `frontend/apps/tenant/` (محرر الفواتير بنمط Odoo مع حساب فوري وتنقل بلوحة المفاتيح وSmart Buttons، شاشات عروض الأسعار والدفعات والمصاريف وجاري الشركاء، لوحة المؤشرات والتقارير المالية)
- **اختبارات القبول (Verification Gate):**
  - **Pest PHP:** اختبار مطابقة تسلسل `icv` وربط `pih` (SHA-256 Chain) لكل شركة بشكل مستقل؛ اختبار فك تشفير والتحقق من مطابقة `ZATCA TLV QR` (Tags 1–5)؛ اختبار توليد القيد التلقائي للفاتورة وإشعار الدائن والدفعة والمصروف وجاري الشركاء؛ اختبار عدم إمكانية حذف أو تعديل فاتورة مرحّلة؛ اختبار دقة ميزان المراجعة وتساوي الأصول مع الخصوم وحقوق الملكية؛ اختبار حساب `Burn Rate` و `Runway`.
  - **Vitest + Build:** اختبارات حسابات الضريبة الخليجية (15%, 5%, 0%, معفى) ومحرر سطور الفاتورة، `tsc --noEmit`، و `pnpm build`.
- **Git Tag:** `v0.5-invoicing-zatca`

---

### المرحلة 6: محرر قوالب الطباعة (Craft.js) ومحرك Gotenberg PDF
- **الهدف:** بناء نظام قوالب الطباعة المرن: محرر السحب والإفلات الكامل (`Craft.js`) داخل `packages/ui` مع قوالب افتراضية جاهزة ثنائية اللغة (فاتورة A4 متوافقة مع ZATCA، عرض سعر A4، إيصال حراري 80mm و 58mm)، وخدمة تحويل A4 إلى PDF عبر Gotenberg.
- **الملفات المستهدفة:**
  - `frontend/packages/ui/src/print-designer/` (مكونات Craft.js: ترويسة الشركة، جدول السطور، ملخص الضرائب، رمز ZATCA QR، التذييل، القوالب الجاهزة)
  - `backend/app/Modules/Printing/` (PrintTemplate CRUD, Template Variable Renderer, Gotenberg PDF Client Service)
  - `frontend/apps/tenant/` (صفحة إدارة وتصميم قوالب الطباعة ومعاينة PDF وطباعة الفواتير وعروض الأسعار)
- **اختبارات القبول (Verification Gate):**
  - **Pest PHP:** اختبار عزل قوالب الطباعة بين الشركات؛ اختبار تعقيم HTML/المتغيرات لمنع XSS/SSRF عند الإرسال إلى Gotenberg؛ اختبار توليد PDF صالح (Header `%PDF-`) لملف فاتورة ثنائية اللغة.
  - **Vitest + Build:** اختبارات تحويل JSON الخاص بـ Craft.js وتوليد المعاينة، `tsc --noEmit`، و `pnpm build`.
- **Git Tag:** `v0.6-print-templates`

---

### المرحلة 7: تطبيق الكاشير المستقل PWA للتجزئة + محرك العمل Offline-First والمزامنة
- **الهدف:** إطلاق تطبيق `frontend/apps/pos` المستقل كـ PWA بتقنية Offline-First للعمل الكامل بدون إنترنت (Dexie.js + Workbox)، وإدارة نقاط البيع والورديات (`X-Report` / `Z-Report` وحساب العجز والزيادة)، قارئ الباركود، الدفع المقسم، تعليق الطلبات (`Hold Order`)، PIN المشرف للخصومات والمرتجعات، توليد ZATCA TLV QR محلياً في المتصفح مع الطباعة الحرارية (`80mm`/`58mm`)، محرك المزامنة الخلفي بالـ Idempotency ومنع إغلاق الوردية قبل اكتمال المزامنة، والترحيل المحاسبي المجمّع للوردية.
- **الملفات المستهدفة:**
  - `backend/app/Modules/Pos/` (Registers, Sessions, CashMovements, Orders, HeldOrders, SupervisorPinService, IdempotentSyncController, ShiftClosingJournalService, X/Z Reports)
  - `frontend/apps/pos/` (PWA Manifest & Workbox scoped `/pos/`, Dexie.js schema, Local ZATCA TLV QR Encoder, Thermal Receipt Printer `80mm`/`58mm`, Background Sync Engine + Web Locks, Retail POS UI + Barcode Listener + Split Payment + Hold Orders + Sync Queue Manager)
- **اختبارات القبول (Verification Gate):**
  - **Pest PHP:** اختبار الـ Idempotency (إرسال نفس `idempotency_key` ثلاث مرات يُنشئ فاتورة واحدة فقط وحركة مخزون واحدة)؛ اختبار رفض إغلاق الوردية إذا وجدت فواتير غير متزامنة أو لم يكتمل جرد الصندوق؛ اختبار توازن القيد المحاسبي المجمّع عند إصدار `Z-Report` مع حساب العجز/الزيادة؛ اختبار رفض المرتجع/الخصم بدون PIN مشرف صحيح؛ اختبار حجب الوحدة عند تعطيل `pos_retail`.
  - **Vitest + Build:** اختبار تطابق ناتج `zatcaTlvEncoder` المحلي مع المعيار القياسي؛ اختبارات طابور المزامنة Offline (الإضافة، إعادة المحاولة، ومنع Z-Report عند `pending > 0`)؛ اختبار حسابات الدفع المقسم؛ `tsc --noEmit` و `pnpm build`.
- **Git Tag:** `v0.7-pos-retail-offline`

---

### المرحلة 8: كاشير المطاعم والكافيهات (F&B): الطاولات، الإضافات، وشاشة المطبخ KDS
- **الهدف:** تفعيل وتطوير وحدة المطاعم والكافيهات (`pos_fnb`) داخل `apps/pos` و `apps/tenant`: إدارة الصالات والطاولات التفاعلية، الإضافات والتعديلات (`Modifiers / Add-ons` مجانية ومدفوعة)، أنواع الطلبات (`dine_in`, `takeaway`, `delivery`)، تذاكر المطبخ، وشاشة المطبخ اللحظية (KDS) عبر Laravel Reverb WebSockets بقنوات معزولة للشركة والفرع.
- **الملفات المستهدفة:**
  - `backend/app/Modules/PosFnb/` (DiningHalls, DiningTables, Modifiers, KitchenStations, KdsTickets, Reverb Broadcast Events & Private Channel Auth)
  - `frontend/apps/tenant/` (إدارة الصالات والطاولات، مجموعات الإضافات، ومحطات المطبخ)
  - `frontend/apps/pos/` (واجهة خريطة الطاولات، نافذة اختيار الإضافات، أنواع الطلب، شاشة المطبخ KDS اللحظية، وطباعة تذاكر المطبخ)
- **اختبارات القبول (Verification Gate):**
  - **Pest PHP:** اختبار عزل قنوات Reverb (مستخدم شركة `A` لا يستطيع الاشتراك في قناة KDS لشركة `B`)؛ اختبار دقة تسعير وضريبة الإضافات المدفوعة والمجانية؛ اختبار دورة حياة تذكرة KDS (`queued` -> `preparing` -> `ready` -> `served`) وبث الأحداث؛ اختبار حجب الوحدة عند تعطيل `pos_fnb`.
  - **Vitest + Build:** اختبارات حساب إجمالي السطر مع الإضافات والمتغيرات، اختبارات حالة شاشة KDS، `tsc --noEmit`، و `pnpm build`.
- **Git Tag:** `v0.8-pos-fnb-kds`

---

### المرحلة 9: الشات الداخلي و Chatter، الكاش والأداء، الفحص الأمني، وتجهيز الإنتاج
- **الهدف:** استكمال منظومة التواصل الداخلي المعزول (Laravel Reverb: DM وغرف، Emoji Reactions، Swipe/Click Reply، مرفقات عبر Signed URLs، وإشارات المستندات `#INV-001`) وقسم Chatter داخل المستندات المحاسبية، وتفعيل طبقة كاش Redis مع الإبطال الذكي (Smart Cache Invalidation)، وإجراء اختبارات التراجع الشاملة (Full Regression Suite) والفحص الأمني وتجهيز النشر الإنتاجي النهائي على Hostinger KVM 4.
- **الملفات المستهدفة:**
  - `backend/app/Modules/Communication/` (ChatRooms, ChatMessages, Reactions, Replies, DocumentReferences, ChatterEntries, Reverb Channels)
  - `backend/app/Support/Cache/` (Redis Caching & Event-Driven Cache Invalidation Observers)
  - `frontend/apps/tenant/` (تطبيق الشات الداخلي، مكون Chatter المدمج في المستندات)
  - `docker/docker-compose.prod.yml`, `docker/scripts/backup.sh`, `docs/DEPLOYMENT.md`
- **اختبارات القبول (Verification Gate):**
  - **Pest PHP (Full Suite):** نجاح 100% لجميع اختبارات المشروع من المرحلة 1 إلى المرحلة 9 بما يشمل اختبارات عزل الشات والمرفقات وبطاقات `#INV`، واختبارات إبطال الكاش عند تعديل الثيم/الصلاحيات/الأصناف/CMS.
  - **Vitest + Build:** نجاح جميع اختبارات الفرونت-إند، `pnpm -r exec tsc --noEmit`، و `pnpm build` لجميع التطبيقات الأربعة وحزمة UI.
  - **Production Readiness Check:** التحقق من صحة `docker compose config`، سياسة الموارد لـ Hostinger KVM 4، النسخ الاحتياطي، وعدم وجود أي أسرار مكشوفة في المستودع.
- **Git Tag:** `v1.0-launch`


---

### المراحل التوسعية والتحصينية (المراحل 10–22 — مكتملة ومختبرة 100%)

| المرحلة | الوسم (Git Tag) | الملخص التنفيذي |
| :---: | :--- | :--- |
| **10** | `v1.1-design-i18n` | ترقية نظام التصميم الموحد `@accounting/ui` والتطهير اللغوي الصارم `100% AR / 100% EN` في بوابة الشركات |
| **11** | `v1.2-superadmin-commerce` | المحرك التجاري للسوبر أدمن: الاشتراكات، فواتير المنصة بـ PDF، بوابات الدفع، Resend UI، صندوق الطلبات، والإشعارات |
| **12أ** | `v1.3a-inventory-engine` | دستور التصميم `DESIGN_SYSTEM.md` ومحرك المخزون متعدد الفروع (WAC، المتغيرات، الباقات، FEFO، التحويلات، الجرد، ملصقات الباركود) |
| **12ب** | `v1.3b-purchasing-retail` | دورة المشتريات الكاملة (PO/Bills/Returns)، مراكز التكلفة، Cash In/Out في الكاشير، ومزامنة FEFO دون اتصال |
| **13** | `v1.4-profiles-polish` | الملفات الشخصية وإدارة الجلسات النشطة وشاشة فواتير الشركة `/billing` وتطهير واجهات السوبر أدمن والكاشير |
| **14** | `v2.0-flagship-launch` | الموقع التسويقي الفاخر `apps/web` ورحلتي الاشتراك الذاتي `/checkout` ← `/onboarding` ← `/auth/handoff` |
| **15** | `v2.2-ui-forms-sar-perf` | إعادة هندسة الحقول والنوافذ، رمز الريال السعودي الرسمي `SAMA SVG`، والترقيم الشامل `ApiPaginator` |
| **16** | `v2.3-branches-modular-pos` | نطاق صلاحيات الفروع بـ 3 مستويات (`BranchScopeService`) والتخصيص المنفرد للباقات ووضع «كاشير فقط» |
| **17** | `v2.4-billing-automation-audit` | تغيير الباقات الهجين، التذكير التلقائي للفواتير، رابط السداد بالبريد، والتدقيق الأمني الهيكلي الآلي |
| **18** | `v2.5-p0-launch-blockers` | إغلاق كافة عوائق الإطلاق الإنتاجي (`P0` DevOps/Docker/Webhooks/Auth loops/Tab isolation/PDF Escape) |
| **19** | `v2.6-security-perf-refactor` | إكمال تغطية `BranchScope`/RBAC، `33` فهرساً مركّباً، SQL Aggregations، وتفكيك أكبر 5 ملفات باك-إند |
| **20** | `v2.7-ui-polish-modular` | إنقاذ `GridItem`/`KpiCard`/`AppShell`، `SmartCombobox`، `0` عناصر خام، `React.lazy`/`manualChunks`، وتفكيك ملفات الفرونت-إند |
| **21** | `v2.8-unified-auth-recovery` | الدخول الموحّد بالبريد فقط عبر دالة PostgreSQL `SECURITY DEFINER` + استرداد السداد الكامل للمعلّقين والمنتهين (`P0-01`) |
| **22** | `v2.9-cms-media-studio` | استوديو وسائط CMS بالسحب والإفلات (`nosniff` + منع SVG)، إظهار/إخفاء الأقسام، `Favicon` الحي، المعاينة الحية، تفكيك `apps/web`، ووثائق تأهيل المطورين |
| **23** *(قادمة)* | `v3.0-live-payments-ga` | تكامل بوابات الدفع الحقيقية (`Moyasar`, `Tap`, `Stripe`, `PayTabs`) في وضع `live` والنشر الفعلي على Hostinger KVM 4 |
