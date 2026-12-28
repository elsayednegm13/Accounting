# دليل تأهيل المطورين والعمارة التشغيلية (Developer Onboarding Guide — `v2.9`)

> **الإصدار المرجعي:** `v2.9-cms-media-studio` | **النطاق:** المنظومة الكاملة (`backend/`, `frontend/`, `docker/`, `scripts/`)
> **المراجع المكملة:** `docs/PROJECT_RULES.md` · `docs/DESIGN_SYSTEM.md` · `docs/DATABASE_ERD.md` · `docs/CONTRIBUTING_NEW_MODULE.md` · `docs/LESSONS_LEARNED.md`

---

## 1. خريطة المستودع الكاملة (Monorepo Directory Map)

```text
Accounting/
├── backend/                          # Laravel 12 API + Reverb WebSockets + Redis Queues (PHP 8.4/8.5)
│   ├── app/
│   │   ├── Core/                     # Tenancy (TenantContext, TenantScoped), Audit, Http (ApiResponse, ApiPaginator)
│   │   ├── Http/
│   │   │   ├── Controllers/Api/V1/   # PublicSite/, SuperAdmin/, Tenant/, Pos/, Internal/
│   │   │   └── Middleware/           # ResolveTenantMiddleware, TenantFeatureMiddleware, TenantPermissionMiddleware,
│   │   │                             # SuperAdminGuardMiddleware, SecurityHeadersMiddleware
│   │   ├── Models/                   # 70+ Eloquent Models (UUIDv7, TenantScoped where tenant-owned)
│   │   └── Services/                 # Domain Services: Accounting/, Operations/, Inventory/, Purchasing/,
│   │                                 # Pos/, Platform/, Reporting/, Print/, Excel/, TenantHub/, Profile/
│   ├── database/
│   │   ├── migrations/               # DDL migrations executed strictly on `pgsql_migrator`
│   │   └── seeders/                  # DatabaseSeeder, PlansAndCmsSeeder, DemoTenantsSeeder
│   ├── routes/
│   │   ├── api.php                   # Modular loader under `/api/v1`
│   │   ├── api/                      # 9 modular route files (public, super_admin, tenant_*)
│   │   └── channels.php              # Isolated Reverb broadcast channels per tenant
│   └── tests/Feature/                # Pest test suites + PlatformSecurityAndStructuralAuditTest
│
├── frontend/                         # pnpm Workspace Monorepo (TypeScript strict, Tailwind CSS v4)
│   ├── packages/
│   │   ├── shared/                   # @accounting/shared: Decimal.js money math, ZATCA TLV QR, i18n, query cache
│   │   └── ui/                       # @accounting/ui: Design system, AppShell, DataTable, DialogBody,
│   │                                 # SmartCombobox, MediaDropzone, SaudiRiyalSymbol, @accounting/ui/charts
│   └── apps/
│       ├── web/                      # Next.js 15 (App Router, standalone): Marketing site, /checkout, /onboarding
│       ├── super-admin/              # React 19 + Vite 7: Platform ops, billing, gateways, CMS Media Studio
│       ├── tenant/                   # React 19 + Vite 7: Dual-mode Founder/Accountant company portal
│       └── pos/                      # React 19 + Vite 7 PWA: Offline-first IndexedDB Retail & Restaurant POS + KDS
│
├── docker/                           # Dev compose + Hostinger KVM 4 production stack
│   ├── docker-compose.yml            # Local: postgres:16, redis:7, gotenberg:8, mailpit
│   ├── docker-compose.prod.yml       # Prod: caddy, postgres, redis, gotenberg, backend, queue, scheduler, reverb, 4 frontends
│   ├── caddy/Caddyfile               # Wildcard & On-Demand TLS (asks `/api/v1/internal/caddy/ask`)
│   ├── backend/                      # PHP 8.4-FPM + Nginx + Supervisor image + entrypoint.sh
│   ├── frontend/                     # Dockerfile.web (Next.js standalone) & Dockerfile.spa (Nginx SPA)
│   └── scripts/                      # deploy.sh, backup-postgres.sh (AES-256-CBC), restore-postgres.sh
│
├── scripts/                          # Windows PowerShell local demo launcher (`start-demo.ps1`, `stop-demo.ps1`)
└── docs/                             # Engineering Constitution, Architecture, ERD, Audit, Lessons Learned
```

---

## 2. دورة حياة الطلب الكاملة (End-to-End Request Lifecycle)

### 2.1 مسار طلب الشركة العادي (`/api/v1/tenant/*` و`/api/v1/pos/*`)

```mermaid
flowchart LR
    A["Client Browser / POS PWA"] --> B["Caddy Edge (TLS / Subdomain / Custom Domain)"]
    B --> C["Nginx + PHP-FPM (TrustProxies)"]
    C --> D["SecurityHeadersMiddleware"]
    D --> E["ResolveTenantMiddleware"]
    E --> F["PostgreSQL SET LOCAL app.current_tenant_id (FORCE RLS)"]
    F --> G["auth:sanctum + TenantUserBinding Check"]
    G --> H["TenantFeatureMiddleware & TenantPermissionMiddleware"]
    H --> I["SubstituteBindings (Route Model Binding inside RLS)"]
    I --> J["BranchScopeService + Domain Service"]
    J --> K["ApiResponse JSON Envelope"]
```

**ترتيب أولوية الوسائط الإلزامي (`bootstrap/app.php`):**
1. **`ResolveTenantMiddleware`** يعمل **قبل** `SubstituteBindings`؛ يحدد الشركة عبر النطاق الفرعي (`{slug}.domain.com`) أو النطاق المخصص (`custom_domain`) أو الترويسة `X-Tenant-Slug` (مع رفض الترويسة إذا كان الطلب على نطاق فرعي مقفل)، ويضبط `app.current_tenant_id` في PostgreSQL عبر `TenantContext::setTenant()`.
2. **اتصالان منفصلان بـ PostgreSQL:**
   - `pgsql` (دور `accounting_app` بـ `NOSUPERUSER NOBYPASSRLS`) لعمليات التطبيق والاختبارات — **يخضع إلزامياً لـ `FORCE ROW LEVEL SECURITY` Fail-Closed**.
   - `pgsql_migrator` (دور `postgres`) حصراً لتنفيذ DDL Migrations و`TestCase::resetTestState()`.
3. **حالة الشركة ووضع استرداد السداد (`suspended` / `readonly`):**
   - الشركات `active` و`trial` و`grace` تعمل بكامل صلاحياتها.
   - الشركات `readonly` تُمنع من عمليات الكتابة التشغيلية، وتسمح فقط بالقراءة ومسار الفوترة (`/tenant/billing/*`).
   - الشركات `suspended` تُحجب من المسارات التشغيلية بـ `423 Locked` (مع إرجاع `billing_recovery_allowed: true` + `recovery_path: '/billing'`), **باستثناء مسار استرداد السداد المسموح به صراحةً** (`auth/*`, `bootstrap`, `profile`, `billing/*`, `notifications`) حتى يتمكن العميل من تسجيل الدخول من رابط الفاتورة بالبريد وسداد فاتورته ليعود تلقائياً إلى `active`.
4. **نطاق الفروع (`BranchScopeService`):**
   - كل مستخدم يملك `branch_access_mode` من ثلاثة مستويات: `all` (جميع الفروع)، `assigned` (قائمة `user_branches` فقط)، أو `single` (فرع `primary_branch_id` فقط).
   - يُقرأ الفرع النشط من `X-Branch-Id` أو `branch_id` ويُتحقق من صلاحية المستخدم عليه، وتُرفض محاولات تمرير فرع خارج النطاق بـ `403`.
5. **الميزات والباقات (`TenantFeatureService`):**
   - يحسب الميزات الفعالة بدمج `plan.features` مع `tenant.feature_overrides`، والحدود الفعالة من `plan.quotas` مع `tenant.quota_overrides`.

---

## 3. الدخول الموحد بالبريد فقط (Unified Email + Password Auth)

للتخلص من إلزام العميل بحفظ معرّف الشركة (`tenant_slug`) دون أي إضعاف لـ PostgreSQL `FORCE RLS` على جدول `users`:

1. يرسل المستخدم `email` + `password` إلى `POST /api/v1/auth/unified-login`.
2. يستدعي `UnifiedAuthService` دالة PostgreSQL محدودة الصلاحية:
   ```sql
   SELECT tenant_id, user_id FROM public.auth_resolve_tenants_by_email($1)
   ```
   - الدالة مُعرَّفة بـ `SECURITY DEFINER SET search_path = public, pg_temp`، وممنوحة حصراً لـ `accounting_app` (`REVOKE ALL FROM PUBLIC`).
   - **لا تُرجع أي بيانات حساسة** (فقط أزواج `tenant_id`, `user_id` لحد أقصى 20 صفاً نشطاً).
3. لكل `tenant_id` مرشح، يضبط الخادم `TenantContext::setTenant()` (داخل RLS العادي)، يقرأ سجل المستخدم ويتحقق من `Hash::check()` بـ Argon2id (مع تنفيذ فحص وهمي `Hash::check()` عند عدم وجود مطابقة لمنع Timing Attacks وكشف وجود البريد).
4. **النتيجة:**
   - **مطابقة واحدة:** يُصدر توكن Sanctum مباشرة ويعيد `mode: 'authenticated'` مع `token`, `tenant`, `billing_recovery_mode`.
   - **عدة شركات لنفس البريد:** يُصدر رمز اختيار مؤقت قصير العمر في Redis (`selection_token`, TTL 5 دقائق، استخدام لمرة واحدة) ويعيد `mode: 'select_workspace'` وقائمة المنشآت، ليكمل المستخدم الاختيار عبر `POST /api/v1/auth/select-workspace`.
5. مسار `POST /api/v1/tenant/auth/login` (بوجود `X-Tenant-Slug` أو Subdomain) يبقى عاملاً بالكامل للتوافق الخلفي.

---

## 4. البنية التحتية والخدمات المساندة

| الخدمة | المنفذ المحلي | الدور المعماري |
| :--- | :---: | :--- |
| **PostgreSQL 16** | `5432` | قاعدة البيانات المركزية + 63 جدول FORCE RLS + 21 Trigger + دقة `NUMERIC(18,4)` |
| **Redis 7** | `6379` | الكاش (`platform:public_site`, `selection_token`), طوابير الوظائف (`mail,default`), وRate Limiting |
| **Gotenberg 8** | `3005` | محرك تحويل HTML/CSS إلى PDF احترافي للفواتير والتقارير وملصقات الباركود وفواتير المنصة |
| **Laravel Reverb** | `8080` | WebSockets للبث اللحظي للإشعارات والمحادثات وشاشة المطبخ (KDS) بعزل قنوات لكل شركة |
| **Queue Worker** | — | يعمل إلزامياً على **`--queue=mail,default`** (لا تنسَ `mail` وإلا تتعطل رسائل البريد والحملات!) |
| **Mailpit** (تطوير فقط) | `1025` / `8025` | معاينة محلية لرسائل البريد الإلكتروني بجانب تكامل Resend/SMTP |
| **CMS Public Storage** | `storage/app/public/cms-media` | تخزين الشعارات والـ Favicon وصور الموقع التعريفي، تُخدم عبر `GET /api/v1/public/cms-media/{filename}` مع `X-Content-Type-Options: nosniff` |

---

## 5. التشغيل والاختبار المحلي في 5 دقائق (Local Quickstart)

### 5.1 المتطلبات الأساسية
- **PHP 8.4+** مع الإضافات: `pdo_pgsql`, `pgsql`, `bcmath`, `intl`, `mbstring`, `openssl`, `fileinfo`, `gd`, `zip` (و`predis/predis` للاتصال بـ Redis على Windows).
- **Composer 2**, **Node.js 22+**, **pnpm 9+**, **Docker Desktop**.

### 5.2 التشغيل التلقائي السريع على Windows (بضغطة زر)
```powershell
# تشغيل جميع حاويات Docker + Laravel API + Queue + Reverb + التطبيقات الأربعة
.\scripts\start-demo.ps1

# لإعادة تصفير قاعدة البيانات وبذر بيانات العرض قبل اجتماع عميل
.\scripts\start-demo.ps1 -FreshSeed -OpenBrowser

# إيقاف نظيف لجميع العمليات
.\scripts\stop-demo.ps1
```

### 5.3 أوامر التحقق والاختبار اليومية
```powershell
# 1. تشغيل ترحيلات قاعدة البيانات (دائماً على pgsql_migrator!)
cd backend
php artisan migrate --database=pgsql_migrator --force

# 2. تشغيل اختبارات Pest الكاملة (بما فيها التدقيق الأمني والهيكلي الآلي)
php artisan test

# 3. التحقق من توافق route:cache و config:cache (ثم مسحها بعد الفحص)
php artisan config:cache
php artisan route:cache
php artisan optimize:clear

# 4. الفحص الشامل للفرونت-إند (6 حزم وتطبيقات)
cd ..\frontend
pnpm -r typecheck
pnpm -r test
pnpm -r build
```

### 5.4 روابط التطوير المحلي الافتراضية
- الموقع التسويقي (`apps/web`): `http://localhost:3000`
- بوابة السوبر أدمن (`apps/super-admin`): `http://localhost:5174`
- بوابة الشركات (`apps/tenant`): `http://localhost:5175`
- تطبيق الكاشير PWA (`apps/pos`): `http://localhost:5176`
- واجهة البرمجة الخلفية (`backend`): `http://127.0.0.1:8000/api/v1`
- صندوق البريد المحلي (`Mailpit`): `http://localhost:8025`
