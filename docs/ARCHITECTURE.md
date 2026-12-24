# الوثيقة المعمارية للنظام (System Architecture Blueprint)

> **المشروع:** `Accounting` — نظام محاسبة سحابي متعدد الشركات ونظام نقاط بيع مزدوج (Retail & F&B Dual POS)
> **النمط المعماري:** Modular Monolith (Laravel 12) + Multi-App Frontend Monorepo (pnpm / Turborepo) + Shared-Database Zero-Trust Multi-Tenancy (PostgreSQL 16 RLS)

---

## 1. الحزمة البرمجية المعتمدة (Approved Technology Stack)

| الطبقة (Layer) | التقنية المعتمدة | الدور والمبرر الهندسي |
| :--- | :--- | :--- |
| **Backend API** | **Laravel 12 (PHP 8.3+)** | واجهة API مركزية (Modular Monolith) للـ Platform والـ Tenant والـ POS |
| **Database** | **PostgreSQL 16** | دعم أصيل لـ Row-Level Security (RLS)، `NUMERIC(18,4)`، `JSONB`، وDeferred Triggers |
| **Cache & Queues** | **Redis 7** (+ Laravel Horizon) | كاش ذكي (ثيم، CMS، صلاحيات، أصناف) + طوابير البريد، Excel، المزامنة، والـ Webhooks |
| **Realtime WebSockets** | **Laravel Reverb** | شاشة المطبخ اللحظية (KDS)، الشات الداخلي، وتحديثات حالة الطاولات والـ Chatter |
| **PDF Engine** | **Gotenberg 8** (Chromium) | تحويل قوالب A4 (فواتير ثنائية اللغة، عروض أسعار، تقارير مالية) إلى PDF بدقة RTL كاملة |
| **Email Delivery** | **Resend** (عبر Redis Queues) | إرسال بريد موثوق للتفعيل، استعادة كلمة المرور، التذاكر، الفواتير، والحملات |
| **Excel Engine** | **Maatwebsite Excel** | استيراد مع Dry-Run Validation وتصدير متوافق مع Excel للعربية (UTF-8 BOM) |
| **Public Site + CMS** | **Next.js (App Router)** — `apps/web` | الموقع التعريفي، التسعير، المدونة/المحتوى، ونماذج التواصل والتسجيل (SEO + SSR) |
| **Super Admin Portal** | **React + Vite + TypeScript** — `apps/super-admin` | إدارة المنصة، الشركات، الباقات، Feature Flags، CMS، الدعم الفني، والمراقبة |
| **Tenant Portal** | **React + Vite + TypeScript** — `apps/tenant` | بوابة المحاسبة، الفوترة، ZATCA، المخزون، الشركاء، التقارير، الشات، وقوالب الطباعة |
| **Dual POS PWA** | **React + Vite + TypeScript + PWA** — `apps/pos` | تطبيق كاشير مستقل Offline-First للتجزئة والمطاعم (Dexie.js + Workbox + KDS) |
| **Shared UI Package** | **Tailwind CSS + shadcn/ui + Craft.js + Sonner** — `packages/ui` | نظام تصميم موحد (CSS Grid)، RTL/LTR، Dark/Light، الحقول الذكية، ومحرر قوالب الطباعة |
| **Reverse Proxy & TLS** | **Caddy 2** | توجيه النطاقات الفرعية، شهادات SSL تلقائية (On-Demand TLS)، وضغط HTTP/3 & Gzip/Zstd |
| **Testing & QA** | **Pest PHP** + **Vitest** + **Playwright (اختياري E2E)** | اختبارات العزل، التوازن المحاسبي، الـ Idempotency، وحسابات الضريبة والـ Offline |

---

## 2. البنية التحتية وتوزيع الموارد على Hostinger KVM 4

تُشغّل كامل المنظومة على خادم **Hostinger KVM 4** بالمواصفات:
- **المعالج:** `4 vCPU`
- **الذاكرة العشوائية:** `16 GB RAM`
- **التخزين:** `200 GB NVMe SSD`
- **الأوركسترا:** `Docker Compose` مع شبكة داخلية معزولة (`accounting_internal`) وشبكة خارجية للـ Reverse Proxy فقط (`accounting_edge`).

### 2.1 توزيع الحاويات وميزانية الموارد (Container Resource Budget)

| الحاوية (Container) | الصورة / التقنية | حد الذاكرة (RAM Limit) | حصة المعالج | الوظيفة الأساسية |
| :--- | :--- | :---: | :---: | :--- |
| `caddy` | `caddy:2-alpine` | `256 MB` | `0.25 vCPU` | Reverse Proxy + Auto TLS + تقديم ملفات SPA/PWA الثابتة (`super-admin`, `tenant`, `pos`) |
| `web` | `apps/web` (Next.js Standalone) | `768 MB` | `0.50 vCPU` | الموقع التعريفي + CMS (SSR/ISR) |
| `api` | PHP 8.3 (PHP-FPM + Nginx أو FrankenPHP) | `2.0 GB` | `1.25 vCPU` | Laravel 12 Central API (تُخدم REST Endpoints فقط) |
| `worker` | PHP 8.3 (Laravel Horizon / Queue Workers) | `1.5 GB` | `0.50 vCPU` | معالجة البريد (Resend)، استيراد Excel، تقارير ثقيلة، مهام المزامنة |
| `scheduler` | PHP 8.3 (`schedule:work`) | `256 MB` | `0.10 vCPU` | المهام المجدولة (إشعارات الاشتراكات، تنظيف التوكنز، النسخ الاحتياطي) |
| `reverb` | PHP 8.3 (`reverb:start`) | `512 MB` | `0.25 vCPU` | خادم WebSockets اللحظي (KDS + الشات الداخلي + إشعارات الطاولات) |
| `postgres` | `postgres:16-alpine` | `4.5 GB` | `1.00 vCPU` | قاعدة البيانات المركزية مع RLS (`shared_buffers=2GB`, `effective_cache_size=4GB`) |
| `redis` | `redis:7-alpine` | `1.0 GB` | `0.20 vCPU` | الكاش (`allkeys-lru` لقاعدة الكاش) + الطوابير (`noeviction` لقاعدة Queues) |
| `gotenberg` | `gotenberg/gotenberg:8` | `1.5 GB` | `0.50 vCPU` | توليد ملفات PDF A4 عند الطلب (محدود التزامن لمنع استنزاف الذاكرة) |
| **إجمالي محجوز للنظام** | — | **`~12.25 GB`** | **متوازن ديناميكياً** | يترك **`~3.75 GB`** لنظام التشغيل (Linux Kernel) وكاش القراءة على NVMe |

### 2.2 استراتيجية التخزين والنسخ الاحتياطي (NVMe & Backups)
- `200 GB NVMe` موزعة عملياً:
  - `~30 GB`: نظام التشغيل، صور Docker، وسجلات النظام المدوّرة (`logrotate` بحد أقصى محكم).
  - `~80 GB`: بيانات PostgreSQL (`pgdata`) وملفات WAL.
  - `~70 GB`: تخزين ملفات الشركات المعزولة (`tenants/{tenant_uuid}/...`) مع قابلية الترحيل السلس إلى Object Storage (S3/R2) لاحقاً عبر Laravel Filesystem Disks دون تغيير كود التطبيق.
  - `~20 GB`: مساحة عمل مؤقتة ونسخ احتياطية محلية مشفرة قبل رفعها لنسخة خارج الخادم (Off-site Encrypted Backup يومياً).
- **ملاحظة أمنية:** لا تُفتح منافذ `5432` (PostgreSQL)، `6379` (Redis)، أو `3000` (Gotenberg) للعالم الخارجي؛ تبقى معزولة داخل `accounting_internal` ولا يُكشف للخارج سوى المنفذين `80/443` عبر Caddy.

---

## 3. مخطط النطاقات والتوجيه (Domain Topology & Caddy Routing)

### 3.1 خريطة التوجيه الشبكي

```mermaid
flowchart TD
    Client["المتصفح / تطبيق الكاشير PWA / شاشة المطبخ KDS"] -->|HTTPS 443| Caddy["Caddy 2 Reverse Proxy (Auto TLS)"]

    Caddy -->|"domain.com & www.domain.com"| Web["Next.js SSR (apps/web)"]
    Caddy -->|"superadmin.domain.com"| SuperAdmin["Static SPA (apps/super-admin)"]
    Caddy -->|"api.domain.com/*"| API["Laravel 12 Central API"]
    Caddy -->|"ws.domain.com (WSS)"| Reverb["Laravel Reverb WebSockets"]
    Caddy -->|"{company_slug}.domain.com/pos/*"| POS["Static PWA (apps/pos) — Scope: /pos/"]
    Caddy -->|"{company_slug}.domain.com/*"| Tenant["Static SPA (apps/tenant)"]

    API --> Postgres["PostgreSQL 16 (RLS Enforced)"]
    API --> Redis["Redis 7 (Cache + Queues)"]
    API --> Gotenberg["Gotenberg 8 (PDF Engine)"]
    API --> Reverb
    Worker["Laravel Horizon Worker"] --> Postgres
    Worker --> Redis
    Worker --> Resend["Resend Email API"]
    Reverb --> Redis
```

### 3.2 جدول قواعد التوجيه والتفاصيل التقنية

| النطاق / المسار | الوجهة | نوع البناء | سياسة التوجيه والملاحظات |
| :--- | :--- | :--- | :--- |
| `domain.com` / `www.domain.com` | `web:3000` | Next.js SSR | يعرض الموقع التعريفي، التسعير، CMS، وصفحة التسجيل/التواصل |
| `superadmin.domain.com` | `/srv/super-admin` | Vite SPA (Static) | SPA fallback إلى `index.html` + ترويسات أمان صارمة (`X-Frame-Options: DENY`) |
| `api.domain.com` | `api:9000` | Laravel 12 API | مسارات `/api/public/*`, `/api/platform/*`, `/api/tenant/*`, `/api/pos/*` |
| `ws.domain.com` | `reverb:8080` | Laravel Reverb | ترقية WebSocket مع مصادقة القنوات الخاصة عبر Laravel Broadcasting Auth |
| `{slug}.domain.com/pos/*` | `/srv/pos` | Vite PWA (Static) | تُعطى أولوية مسار قبل `/*`؛ ملف `sw.js` و `manifest.webmanifest` بنطاق `/pos/` مع `Cache-Control: no-cache` للـ SW |
| `{slug}.domain.com/*` | `/srv/tenant` | Vite SPA (Static) | SPA fallback إلى `index.html`؛ يستخرج `slug` من `window.location.hostname` ويرسله مع كل طلب لـ `api.domain.com` |

### 3.3 دورة التحقق من النطاق الفرعي والشركة (Tenant Resolution Lifecycle)
1. يقرأ تطبيق `apps/tenant` أو `apps/pos` النطاق الفرعي `{company_slug}` من `window.location.hostname`.
2. يرسل الطلب إلى `api.domain.com` متضمناً ترويسة `Origin` و `X-Tenant-Slug: {company_slug}` و `Authorization: Bearer <token>`.
3. في `TenantMiddleware`:
   - يتحقق أن `X-Tenant-Slug` يطابق النطاق الفرعي في `Origin` (في المتصفح) وليس ضمن القائمة المحجوزة (`Reserved Subdomains`).
   - يبحث عن الشركة في Redis Cache (`tenant:slug:{slug}:meta`) مع Fallback إلى PostgreSQL.
   - يتحقق من تطابق `tenant_id` في التوكن مع الشركة المستهدفة، ومن حالة الشركة (`active`).
   - يفتح/يربط سياق RLS: `SET LOCAL app.current_tenant_id = '<tenant_uuid>'`.
4. للتحقق من الشهادات في Caddy (`On-Demand TLS`): يطلب Caddy نقطة تحقق داخلية `http://api/internal/caddy/ask?domain={slug}.domain.com` ترد `200 OK` فقط للنطاقات المسجلة والفعالة لمنع استغلال إصدار الشهادات.

---

## 4. هيكل قاعدة البيانات المفاهيمي (Conceptual Database Schema)

تُنظّم قاعدة البيانات في **5 وحدات منطقية** واضحة. جميع المفاتيح الأساسية من نوع `UUID` (يفضل UUIDv7 لترتيب الفهارس وكفاءة الأداء في PostgreSQL 16). جميع المبالغ والكميات من نوع `NUMERIC(18,4)`.

> **قاعدة RLS:** كل جدول في الوحدات (2، 3، 4، 5 — باستثناء جداول الدعم على مستوى المنصة) يحتوي على عمود `tenant_id UUID NOT NULL REFERENCES tenants(id)` وتُفعّل عليه سياسة `FORCE ROW LEVEL SECURITY` مع فهرس مركب يبدأ بـ `tenant_id`.

### 4.1 طبقة المنصة (Platform Layer — بدون RLS للشركات، محمية بـ `super_admin` Guard)
- `platform_admins`: حسابات السوبر أدمن وموظفي المنصة وأدوارهم.
- `plans`: باقات الاشتراك (اسم ثنائي اللغة، السعر الشهري/السنوي، الحدود: عدد المستخدمين/الفروع/المساحة).
- `plan_features`: خريطة الوحدات (`pos_retail`, `pos_fnb`, `inventory`, `internal_chat`, `custom_print_designer`, `zatca_phase2`).
- `tenants`: الشركات المسجلة (`id`, `slug` UNIQUE, `name_ar`, `name_en`, `status`, `plan_id`, `trial_ends_at`, `created_at`).
- `tenant_subscriptions`: سجل الاشتراكات والتجديد والفواتير على مستوى المنصة.
- `tenant_feature_overrides`: تفعيل أو تعطيل استثنائي لأي وحدة لشركة محددة.
- `reserved_subdomains`: النطاقات الفرعية المحجوزة والمحظورة.
- `platform_settings`: هوية المنصة (الاسم، الشعار، الألوان، بيانات التواصل، إعدادات Resend).
- `cms_pages` & `cms_sections`: محتوى الموقع التعريفي القابل للتحرير من لوحة السوبر أدمن (ثنائي اللغة).

### 4.2 نواة الشركة (Tenant Hub — RLS مفعل)
- `users`: مستخدمو الشركة (`tenant_id`, `email`, `password`, `pin_hash` للمشرفين، `locale`, `theme_mode`, `is_active`).
- `roles`, `permissions`, `model_has_roles`: نظام صلاحيات دقيق (RBAC) معزول لكل شركة.
- `tenant_settings`: الإعدادات المالية والضريبية (العملة، الرقم الضريبي، السجل التجاري، العنوان الوطني، التقويم الهجري/الميلادي، نسبة الضريبة الافتراضية).
- `tenant_branding`: الشعار، الألوان المخصصة، نتائج فحص تباين WCAG، المتغيرات المولدة.
- `branches`: فروع الشركة (العنوان، بيانات الاتصال، حالة النشاط).
- `fiscal_years` & `accounting_periods`: السنوات والفترات المحاسبية (`start_date`, `end_date`, `status`: `open | soft_closed | hard_closed`).
- `print_templates`: قوالب الطباعة (نوع القالب: `invoice_a4`, `quotation_a4`, `pos_receipt_80mm`, `pos_receipt_58mm`؛ بنية JSON الخاصة بـ Craft.js؛ قالب HTML المجمّع).
- `media_files`: سجل الملفات المعزولة (`disk_path`, `mime_type`, `size_bytes`, `owner_type`, `owner_id`, `uploaded_by`).
- `audit_logs`: سجل تدقيق غير قابل للتعديل أو الحذف (`Append-Only`).
- `import_jobs`: تتبع مهام استيراد Excel (مرحلة Dry-Run، الأخطاء، ومرحلة التنفيذ).

### 4.3 النواة المحاسبية (Accounting Core — RLS مفعل)
- `accounts`: دليل الحسابات الشجري (`code`, `name_ar`, `name_en`, `type`: `asset | liability | equity | revenue | expense`, `parent_id`, `is_system`, `is_postable`).
- `tax_rates`: نسب الضرائب الخليجية (`code`, `name_ar`, `name_en`, `rate NUMERIC(8,4)`, `tax_category`: `S | Z | E | O`, `exemption_reason_code`).
- `contacts`: العملاء والموردون (`type`: `customer | supplier | both`, `vat_number`, `cr_number`, `national_address JSONB`, `credit_limit`).
- `items`: الأصناف والخدمات (`type`: `service | product`, `sku`, `barcode`, `name_ar`, `name_en`, `sale_price`, `cost_price`, `tax_rate_id`, `track_inventory`, `revenue_account_id`, `cogs_account_id`, `inventory_account_id`).
- `item_variants` & `item_modifier_groups` & `item_modifiers`: المتغيرات والإضافات للمطاعم والتجزئة.
- `warehouses` & `stock_movements`: المستودعات وحركات المخزون (`in | out | adjustment | transfer`, `quantity`, `unit_cost`, `weighted_avg_cost`).
- `quotations` & `quotation_lines`: عروض الأسعار القابلة للتحويل إلى فواتير.
- `invoices` & `invoice_lines`: الفواتير وإشعارات الدائن/المدين (`uuid`, `icv`, `pih`, `invoice_hash`, `invoice_type`: `B2B | B2C`, `invoice_subtype`: `388 | 381 | 383`, `related_invoice_id`, `status`: `draft | posted`, `qr_tlv`, `zatca_status`, `subtotal`, `discount_total`, `tax_total`, `grand_total`).
- `bank_cash_accounts`: الخزائن والحسابات البنكية ومربوطاتها في دليل الحسابات.
- `payments` & `payment_allocations`: سندات القبض والصرف وتوزيعها على الفواتير.
- `expenses`: المصاريف التشغيلية ومرفقاتها وحساباتها.
- `journal_entries` & `journal_lines`: قيود اليومية المزدوجة (مخفية تلقائية أو يدوية) مع قيد توازن `SUM(debit) = SUM(credit)` على مستوى PostgreSQL.
- `partner_accounts` & `partner_transactions`: جاري الشركاء (مسحوبات، تمويلات، تسويات).

### 4.4 نظام الكاشير المزدوج (Dual POS: Retail + F&B — RLS مفعل)
- `pos_registers`: أجهزة/نقاط البيع المرتبطة بكل فرع ووسائل الدفع المتاحة لها.
- `pos_sessions`: الورديات (`register_id`, `opened_by`, `closed_by`, `opening_cash`, `expected_cash`, `counted_cash`, `variance_amount`, `status`: `open | closing | closed`, `closing_journal_entry_id`).
- `pos_cash_movements`: حركات النقدية اليدوية داخل الوردية (`cash_in | cash_out`, `amount`, `reason`).
- `pos_orders`, `pos_order_lines`, `pos_order_line_modifiers`, `pos_order_payments`: طلبات الكاشير، بنودها، إضافاتها، والمدفوعات المقسّمة (`cash | mada | card | bank_transfer | wallet`) مع `client_uuid`, `idempotency_key`, `order_type`: `retail | dine_in | takeaway | delivery`, وربطها بالـ `invoice_id` و`session_id`.
- `pos_held_orders`: الطلبات المعلّقة (Hold Orders).
- `pos_sync_idempotency`: سجل مفاتيح عدم التكرار (`UNIQUE(tenant_id, idempotency_key)`) لضمان Idempotency مطلق للمزامنة.
- `pos_supervisor_overrides`: سجل اعتمادات PIN المشرف (الخصومات، الإلغاء، المرتجعات).
- `dining_halls` & `dining_tables`: صالات وطاولات المطاعم والكافيهات وإحداثياتها وحالتها.
- `kitchen_stations`, `kds_tickets`, `kds_ticket_items`: محطات المطبخ وتذاكر التحضير اللحظية وحالاتها الزمنية.

### 4.5 التواصل والدعم الفني (Communication & Support)
- **معزول لكل شركة (RLS مفعل):**
  - `chat_rooms` (`direct | group`), `chat_room_members`, `chat_messages` (`reply_to_message_id`, `document_ref_type`, `document_ref_id`), `chat_message_reactions` (Emoji), `chat_attachments`.
  - `chatter_entries`: التعليقات وسجل التغيرات الملحق بكل مستند محاسبي (`subject_type`, `subject_id`).
- **مشترك على مستوى المنصة مع عزل عرض لكل شركة:**
  - `support_departments`: أقسام الدعم الفني.
  - `support_tickets` & `support_ticket_messages`: تذاكر الدعم (قد تكون من زائر للموقع العام `tenant_id IS NULL` أو من شركة مسجلة `tenant_id = ...`) مع سياسة وصول تسمح للشركة برؤية تذاكرها فقط وللسوبر أدمن برؤية وإدارة الجميع.
  - `email_campaigns` & `email_logs`: سجل الرسائل المرسلة عبر Resend وحالات التسليم.

---

## 5. معمارية محرك العمل بدون إنترنت والمزامنة (`apps/pos` Offline-First Engine)

صُمّم تطبيق `frontend/apps/pos` ليعمل كنظام نقاط بيع عالي الاعتمادية لا يتوقف ثانية واحدة عند انقطاع الإنترنت.

### 5.1 مخطط دورة حياة المبيعات والمزامنة

```mermaid
sequenceDiagram
    participant Cashier as الكاشير (apps/pos)
    participant IDB as IndexedDB (Dexie.js)
    participant Printer as الطابعة الحرارية (80mm/58mm)
    participant Sync as Background Sync Engine
    participant API as Laravel API (/api/pos/sync)
    participant DB as PostgreSQL (RLS + Idempotency)

    Cashier->>API: 1. فتح الوردية (Online)
    API-->>Cashier: Session Token + Snapshot (Items, Prices, Taxes, Tables, ZATCA Info)
    Cashier->>IDB: حفظ Snapshot محلياً

    Note over Cashier,Printer: === انقطاع الإنترنت (Offline Mode) ===
    Cashier->>Cashier: إنشاء طلب + حساب دقيق (decimal.js) + توليد client_uuid & idempotency_key
    Cashier->>Cashier: توليد ZATCA TLV QR محلياً في المتصفح
    Cashier->>IDB: حفظ الطلب في offline_orders_queue (status: pending)
    Cashier->>Printer: طباعة الإيصال الحراري فوراً مع QR صالح نظامياً

    Note over Sync,DB: === عودة الاتصال (Online Restored) ===
    Sync->>IDB: قراءة الطلبات (status: pending) مرتبة زمنياً
    Sync->>API: POST /api/pos/sync/orders (Idempotency-Key + Batch)
    API->>DB: التحقق من pos_sync_idempotency داخل Transaction
    alt لم يُعالج مسبقاً
        API->>DB: إنشاء pos_order + فاتورة B2C بـ icv/pih متسلسل + حركة مخزون
        API-->>Sync: 200 OK (server_invoice_id, icv, synced_at)
    else مُعالج مسبقاً (Duplicate Retry)
        API-->>Sync: 200 OK (نفس النتيجة المخزنة دون تكرار)
    end
    Sync->>IDB: تحديث الحالة إلى synced

    Note over Cashier,API: === إغلاق الوردية (Z-Report Gate) ===
    Cashier->>IDB: فحص pending_count & failed_count
    alt يوجد طلبات معلقة أو فاشلة
        IDB-->>Cashier: حظر إغلاق الوردية حتى إتمام المزامنة ومعالجة الأخطاء
    else جميع الطلبات متزامنة (0 pending, 0 failed)
        Cashier->>API: POST /api/pos/sessions/{id}/close
        API->>DB: إصدار Z-Report + توليد القيد المحاسبي المجمّع للوردية
    end
```

### 5.2 جداول IndexedDB المحلية (`Dexie.js`)
1. `session_state`: معلومات الوردية المفتوحة، الفرع، نقطة البيع، بيانات المنشأة الضريبية (لـ TLV QR)، وتوقيت آخر مزامنة.
2. `catalog_items`: الأصناف، الباركود (مفهرس للبحث الفوري)، الأسعار، الضرائب، خيار تتبع المخزون، والمتغيرات.
3. `modifier_groups`: مجموعات إضافات المطاعم وأسعارها.
4. `dining_tables`: خريطة الطاولات للفرع (عند تفعيل `pos_fnb`).
5. `held_orders`: الطلبات المعلّقة محلياً.
6. `offline_orders_queue`: طابور الفواتير المعلقة (`client_uuid`, `idempotency_key`, `payload`, `zatca_local_qr`, `status`: `pending | syncing | synced | failed`, `retry_count`, `last_error`, `created_at`).
7. `offline_cash_movements_queue`: حركات النقدية اليدوية التي تمت أثناء انقطاع الاتصال.

### 5.3 ضمانات الموثوقية ومعالجة التعارضات (Reliability & Conflict Resolution)
- **قفل تعدد التبويبات (Multi-Tab Sync Lock):** استخدام `Web Locks API` (مع Fallback عبر `BroadcastChannel`) لضمان أن تبويباً واحداً فقط ينفذ دورة المزامنة في أي لحظة.
- **الـ Service Worker (Workbox / Vite PWA):**
  - استراتيجية `CacheFirst` لأصول التطبيق الثابتة (`JS`, `CSS`, خطوط، أيقونات).
  - استراتيجية `NetworkOnly` لطلبات API الحساسة مع توجيه العمليات الكتابية عبر محرك Dexie Queue (تجنباً لضياع البيانات أو تعارض الـ Idempotency).
- **سياسة الأسعار عند التعديل أثناء الوردية:** تُعتمد أسعار ولقطة الضريبة وقت إنشاء الفاتورة على جهاز الكاشير لضمان تطابق الفاتورة المرسلة مع الإيصال المطبوع للعميل؛ ويُسجّل تنبيه تدقيقي للخادم في حال اختلاف السعر عن السعر المحدّث.
- **معالجة الأخطاء الدائمة (Dead-Letter Queue UI):** إذا رُفض طلب بسبب خطأ منطقي (4xx غير قابل لإعادة المحاولة تلقائياً)، ينتقل إلى حالة `failed` ويظهر للمشرف في شاشة **"إدارة طابور المزامنة"** لمراجعته وحلّه، مع استمرار منع إغلاق الوردية حتى تصفير الأخطاء.
- **وضع KDS أثناء انقطاع الإنترنت:** عند انقطاع الإنترنت بالكامل، يستمر الكاشير في أخذ الطلبات وطباعة تذاكر المطبخ محلياً (إن وُجدت طابعة مطبخ)، وتعود شاشة KDS للمزامنة اللحظية عبر Reverb فور عودة الاتصال.

---

## 6. تدفقات الأمان، الكاش، والأحداث (Cross-Cutting Flows)

### 6.1 طبقة الكاش والإبطال الذكي (Redis Strategy)
- **قاعدة Redis `db=0`:** مخصصة للكاش (`allkeys-lru`) مع بادئة namespace صريحة لكل شركة (`t:{tenant_uuid}:...`) وللمنصة (`p:...`).
- **قاعدة Redis `db=1`:** مخصصة لطوابير Laravel Queues و Horizon (`noeviction`) لمنع فقدان أي مهمة بريد أو استيراد.
- **قاعدة Redis `db=2`:** مخصصة للجلسات و Rate Limiters و Reverb Pub/Sub.

### 6.2 معمارية الأحداث المحاسبية (Event-Driven Financial Pipeline)
```
Document Posted (Invoice / Expense / Payment / POS Z-Report)
  ├──► AccountingPeriodGuard (التحقق أن التاريخ ضمن فترة مفتوحة)
  ├──► ZatcaEngine (توليد icv, pih, hash, TLV QR للفواتير)
  ├──► JournalPostingService (توليد قيد مزدوج متوازن Debit === Credit)
  ├──► InventoryService (خصم/إضافة مخزون + COGS عند تفعيل track_inventory)
  ├──► AuditLogger (توثيق غير قابل للتعديل في audit_logs)
  └──► ChatterService (إضافة سجل حدث في Chatter المستند)
```
جميع الخطوات الحرجة أعلاه تُنفذ داخل معاملة قاعدة بيانات واحدة (`DB::transaction()`) لضمان الذرّية الكاملة (Atomicity): إما أن يكتمل المستند وقيده وحركته المخزنية وسجل التدقيق معاً أو يُلغى بالكامل دون أي حالة وسطية مشوهة.
