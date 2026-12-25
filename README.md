# Accounting — نظام محاسبة سحابي متعدد الشركات ونقاط بيع مزدوج (Multi-Tenant SaaS + Dual POS)

> **الإصدار الرسمي:** `v1.0-launch` (جميع المراحل 0–9 مكتملة ومختبرة بالكامل بدون تراجع)
> **الاسم المؤقت للمشروع:** `Accounting` (قابل للتخصيص بالكامل من لوحة السوبر أدمن).

نظام سحابي متعدد الشركات (Multi-Tenant SaaS) يجمع بين **المحاسبة المتوافقة مع معايير السعودية والخليج (ZATCA Phase 1 & 2 Ready)** و**نظام نقاط البيع المزدوج (التجزئة + المطاعم والكافيهات KDS) بتقنية Offline-First PWA**، مصمّم للشركات الناشئة، شركات الخدمات، متاجر التجزئة، والمطاعم والكافيهات، ومجهّز للنشر الإنتاجي المباشر على **Hostinger KVM 4**.

---

## المزايا والركائز المعمارية المكتملة

- **عزل مطلق بنمط Zero-Trust:** فصل عبر النطاقات (`domain.com`, `superadmin.domain.com`, `api.domain.com`, `ws.domain.com`, `{slug}.domain.com`, `{slug}.domain.com/pos`) مع حماية ثلاثية (`ResolveTenantMiddleware` + `BelongsToTenant` Global Scope + `PostgreSQL 16 FORCE RLS` عبر دور `accounting_app` المقيّد بـ `NOBYPASSRLS`)، وحراس مصادقة مفصولين (`super_admin` و`tenant`)، وتخزين ملفات معزول عبر `Signed Temporary URLs`، وتحقق Caddy On-Demand TLS (`/api/v1/internal/caddy/ask`).
- **محاسبة دقيقة ومتوافقة مع ZATCA:** دقة مالية مطلقة بـ `NUMERIC(18,4)` و`bcmath` و`decimal.js`، محرك قيد مزدوج تلقائي محمي بـ PostgreSQL Triggers للتوازن (`Debit === Credit`) ومنع التعديل/الحذف للمستندات المرحّلة وإقفال الفترات المحاسبية، جاهزية ZATCA (`uuid`, `icv`, `pih`, `TLV QR`, `B2B/B2C`، الهجري والميلادي)، جاري الشركاء، مؤشرات السيولة (`Cash Flow`, `Burn Rate`, `Runway`)، والإقرار الضريبي ZATCA VAT Return.
- **نظام كاشير مزدوج يعمل بدون إنترنت (`apps/pos` PWA):**
  - **التجزئة (`pos_retail`):** فروع، أجهزة كاشير، ورديات (`X-Report` / `Z-Report` مع القيد المجمّع وحساب العجز/الزيادة)، قارئ باركود، دفع مقسم (نقدي/مدى/بطاقة)، تعليق الطلبات، وPIN المشرف المحمي بـ Rate Limiting.
  - **المطاعم والكافيهات (`pos_fnb`):** صالات وطاولات، إضافات وتعديلات (`Modifiers`)، وشاشة مطبخ لحظية (`KDS`) عبر `Laravel Reverb`.
  - **Offline-First:** تخزين محلي بـ `Dexie.js` (IndexedDB)، `client_uuid` + `idempotency_key`، توليد `ZATCA TLV QR` محلياً للطباعة الحرارية (`80mm`/`58mm`)، وقفل صارم يمنع `Z-Report` قبل مزامنة جميع الفواتير المعلقة.
- **تجربة مستخدم على نمط Odoo واستوديو طباعة + Excel الذكي:** نظام تصميم موحد بـ CSS Grid (`@accounting/ui`)، دعم أصيل لـ RTL/LTR والوضع الليلي والنهاري، ثيم ديناميكي بحارس تباين WCAG، حقول ذكية (`SmartSelect` + `SmartLineItemsGrid`)، `tabular-nums`، إشعارات Sonner، استوديو قوالب طباعة بالسحب والإفلات (`@dnd-kit`) مع محرك `Gotenberg 8` PDF عربي (خطوط `Noto Sans Arabic` المدمجة + SVG QR)، واستيراد/تصدير Excel بـ `PhpSpreadsheet` مع فحص مسبق (`Dry-Run Validation`).
- **التحصين الإنتاجي والبنية التحتية (Hostinger KVM 4):** ترويسات أمان API (`SecurityHeadersMiddleware`)، حدود طلبات مخصصة (`auth-login`, `auth-password-reset`, `public-contact`, `pos-pin-verify`, `heavy-io`)، فحوصات الجاهزية `/health/live` و`/health/ready`، حزمة Docker إنتاجية من 12 حاوية مع `Caddy 2` ونسخ احتياطي مشفر (`AES-256-CBC` + SHA-256 + R2/S3).

---

## سجل الإصدارات والاختبارات (Release & Quality Gate Summary)

| البوابة (Verification Gate) | النتيجة |
| :--- | :--- |
| **اختبارات الباك-إند (`php artisan test` — Pest PHP)** | **48/48 اختباراً ناجحاً** (المراحل 1–9، شاملةً العزل RLS، المحاسبة، ZATCA، الكاشير Offline، Gotenberg PDF، Excel Dry-Run، الأمان، وGolden-Path E2E) |
| **اختبارات الفرونت-إند (`pnpm test` — Vitest)** | **42/42 اختباراً ناجحاً** عبر الـ 6 حزم وتطبيقات |
| **فحص الأنواع والبناء (`pnpm typecheck` & `pnpm build`)** | **6/6 حزم وتطبيقات بدون أي أخطاء** (`shared`, `ui`, `web`, `super-admin`, `tenant`, `pos`) |
| **التحقق الإنتاجي (`docker compose config`, `caddy validate`, Encrypted Backup)** | **100% ناجح** (`Valid configuration` + تحقق AES-256-CBC + SHA-256 + `pg_restore --list`) |

**خريطة وسوم Git:** `v0.0-init` → `v0.1-core` → `v0.2-ui-kit` → `v0.3-platform` → `v0.4-tenant-hub` → `v0.5-accounting-core` → `v0.6-operations` → `v0.7-pos-offline` → `v0.8-reports-io` → **`v1.0-launch`**.

---

## هيكل المستودع (Monorepo Structure)

```text
Accounting/
├── docs/
│   ├── PROJECT_RULES.md           # الدستور الهندسي الصارم
│   ├── ARCHITECTURE.md            # المعمارية وتوزيع الموارد والنطاقات
│   ├── ROADMAP.md                 # خارطة المراحل الـ 10 المكتملة
│   ├── LESSONS_LEARNED.md         # سجل الدروس المستفادة الوقائي
│   └── DEPLOYMENT_HOSTINGER.md    # دليل النشر الإنتاجي خطوة بخطوة على Hostinger KVM 4
├── backend/                       # Laravel 12 Central API + Reverb WebSockets + Redis Queues
├── frontend/
│   ├── apps/
│   │   ├── web/                   # الموقع التعريفي + CMS (Next.js 15.5 Standalone)
│   │   ├── super-admin/           # بوابة السوبر أدمن (React 19 + Vite 7)
│   │   ├── tenant/                # بوابة الشركات المحاسبية (React 19 + Vite 7)
│   │   └── pos/                   # تطبيق الكاشير PWA Offline-First (React 19 + Dexie.js)
│   └── packages/
│       ├── shared/                # محرك المال الدقيق (decimal.js)، ثيم WCAG، وZATCA TLV
│       └── ui/                    # نظام التصميم الموحد + المكونات الذكية بنمط Odoo
└── docker/
    ├── docker-compose.yml         # بيئة التطوير المحلية (Postgres, Redis, Gotenberg, Mailpit)
    ├── docker-compose.prod.yml    # حزمة الإنتاج الكاملة (12 خدمة لـ Hostinger KVM 4)
    ├── caddy/Caddyfile            # بوابة Caddy 2 مع On-Demand TLS
    ├── backend/ & frontend/       # Dockerfiles وإعدادات Nginx / PHP 8.4 OPcache
    ├── postgres/                  # ضبط PostgreSQL 16 الإنتاجي وتهيئة accounting_app
    └── scripts/                   # backup-postgres.sh, restore-postgres.sh, deploy.sh
```

---

## أوامر التشغيل المحلي (Local Development)

```bash
# 1. تشغيل البنية التحتية المحلية (PostgreSQL 16, Redis 7, Gotenberg 8, Mailpit)
docker compose -f docker/docker-compose.yml up -d

# 2. ترحيل وبذر قاعدة البيانات وتشغيل اختبارات الباك-إند
cd backend
php artisan migrate --database=pgsql_migrator --force
php artisan db:seed --force
php artisan test

# 3. فحص واختبار وبناء الفرونت-إند بالكامل
cd ../frontend
pnpm typecheck && pnpm test && pnpm build
```

## النشر الإنتاجي على Hostinger KVM 4

راجع الدليل التفصيلي الكامل في **[docs/DEPLOYMENT_HOSTINGER.md](docs/DEPLOYMENT_HOSTINGER.md)**، ثم نفّذ على الخادم بعد تجهيز `docker/.env.prod` و`backend/.env`:

```bash
./docker/scripts/deploy.sh
```
