# Accura Store (أكيورا ستور) — منظومة المحاسبة والمخزون ونقاط البيع السحابية (`v2.10-accura-brand-seo`)

> **الإصدار المستقر الحالي:** **`v2.10-accura-brand-seo`** (جميع المراحل 0–23 مكتملة ومختبرة ومُدقّقة أمنياً ومعمارياً بنسبة 100% — الهوية الافتراضية **أكيورا ستور / `Accura Store`** على النطاق `store-accura.com` مع نشر حي ومباشر لأي تغيير في الاسم أو الشعار أو `Favicon` أو إعدادات محركات البحث SEO عبر جميع التطبيقات الأربعة ورسائل البريد ومطبوعات PDF)
> **قابلية تخصيص الهوية البيضاء (White-Label):** يمكن تعديل اسم المنصة والشعار النهاري والليلي وأيقونة التبويب (`Favicon`) وصورة المشاركة الاجتماعية (`og_image`) والألوان وإعدادات محركات البحث في أي لحظة من لوحة السوبر أدمن فتنعكس تلقائياً في كامل المنظومة.

منظومة سحابية متعددة الشركات (Multi-Tenant SaaS) مصمّمة بمعيار **Calm Retail-FinTech** (`docs/DESIGN_SYSTEM.md`) لخدمة **متاجر التجزئة والسوبرماركت، الصيدليات والأغذية، المطاعم والكافيهات، والشركات الناشئة والخدمات** في المملكة العربية السعودية والخليج، وتجمع بين المحاسبة المتوافقة مع الفوترة الإلكترونية السعودية (ZATCA Phase 1 & 2 Ready)، ومحرك المخزون المتقدم متعدد الفروع، ودورة المشتريات الكاملة، ونظام نقاط البيع المزدوج (Offline-First PWA + KDS)، والمحرك التجاري للاشتراك الذاتي المباشر.

**من تطوير [السيد نجم](https://elsayednegm.site). أعمال أخرى ودراسات حالة على الموقع.**

---

## المزايا والركائز المكتملة في الإصدار `v2.0-flagship-launch`

- **عزل مطلق بنمط Zero-Trust:** فصل كامل عبر النطاقات (`domain.com`, `superadmin.domain.com`, `api.domain.com`, `ws.domain.com`, `{slug}.domain.com`, `{slug}.domain.com/pos`) مع حماية ثلاثية (`ResolveTenantMiddleware` + `BelongsToTenant` Global Scope + `PostgreSQL 16 FORCE RLS` بحساب `accounting_app` المقيّد بـ `NOBYPASSRLS`)، وحراس مصادقة مفصولين (`super_admin` و`tenant`)، وتخزين ملفات معزول عبر `Signed Temporary URLs`، وتحقق Caddy On-Demand TLS (`/api/v1/internal/caddy/ask`).
- **محاسبة دقيقة ومتوافقة مع ZATCA ومراكز التكلفة:** دقة مالية مطلقة بـ `NUMERIC(18,4)` و`bcmath` و`decimal.js`، محرك قيد مزدوج تلقائي محمي بـ PostgreSQL Triggers للتوازن (`Debit === Credit`) ومنع التعديل/الحذف للمستندات المرحّلة وإقفال الفترات، جاهزية ZATCA (`uuid`, `icv`, `pih`, `TLV QR`, `B2B/B2C`، الهجري والميلادي)، جاري الشركاء، مؤشرات السيولة، الإقرار الضريبي، ومراكز التكلفة مع فلترة قائمة الدخل.
- **محرك المخزون المتقدم متعدد الفروع ودورة المشتريات الكاملة:** متوسط التكلفة المرجح (`WAC`) مع تعافي آمن من الرصيد السالب، أنواع المنتجات الأربعة (بسيط، متغيرات بالمقاسات والألوان، باقات ومجمّعة، تشغيلات وصلاحية بـ `FEFO` ورادار 30/60/90 يوماً)، التحويلات المخزنية بخطوتين عبر حساب بضاعة في الطريق `1132` أو التحويل الفوري، الجرد المخزني الحي بالباركود مع تسوية تلقائية (`4210`/`5120`)، طباعة ملصقات الباركود (`50×25`، `40×30`، `A4`)، وأوامر الشراء وفواتير ومرتجعات المشتريات المرتبطة بكشف المورد والإقرار الضريبي.
- **نظام نقاط البيع المزدوج والعمل دون إنترنت (`apps/pos` PWA):**
  - **التجزئة (`pos_retail`):** فروع، أجهزة كاشير، ورديات مع السحب والإيداع النقدي (`Cash In/Out`) وقيد إغلاق خالٍ من الازدواجية وحساب العجز/الزيادة، قارئ باركود، دفع مقسم، تعليق الطلبات، وتفويض المشرف.
  - **المطاعم والكافيهات (`pos_fnb`):** صالات وطاولات، إضافات وتعديلات، وشاشة مطبخ لحظية (`KDS`) عبر `Laravel Reverb`.
  - **العمل دون إنترنت:** قاعدة محلية بـ `Dexie.js` (محدّثة بأرصدة الفرع وتشغيلات `FEFO`)، `client_uuid` + `idempotency_key`، توليد رمز الاستجابة الضريبي محلياً للطباعة الحرارية (`80mm`/`58mm`)، وقفل إغلاق الوردية حتى تكتمل المزامنة.
- **المحرك التجاري للسوبر أدمن وبوابات الدفع والبروفايلات:** اشتراكات الشركات وفواتير المنصة بـ Gotenberg PDF والبريد التلقائي، بوابات الدفع (مدى/مُيسّر/تاب/سترايب/باي تابس/التحويل البنكي مع مراجعة الإيصالات/الدفع التجريبي) بمفاتيح مشفرة، مركز إعدادات وسجل Resend، صندوق طلبات عروض الأسعار والتواصل، نظام إشعارات السوبر أدمن، والملفات الشخصية المتكاملة بالصور الموقّعة وإدارة الجلسات النشطة وشاشة اشتراك وفواتير الشركة (`/billing`).
- **الموقع التسويقي الفاخر والاشتراك الذاتي الفوري (`apps/web`):** واجهة Retail-FinTech حديثة بـ `Framer Motion` و`Bento Grid` وعرض القطاعات الأربعة التفاعلي بلغة تسويق وأعمال صافية (`100% AR / 100% EN` بدون مصطلحات تقنية دخيلة)، مربوطة حياً بإعدادات الـ CMS والباقات وطلبات عروض الأسعار، ورحلة اشتراك مباشر (`/checkout` ← `/onboarding` ← الدخول الفوري `/auth/handoff`) خلال دقائق.
- **نطاق صلاحيات الفروع بـ 3 مستويات والوحدات المعيارية القابلة للتخصيص (`v2.3`):** `BranchScopeService` مع مبدّل الفرع النشط في الشريط العلوي أو قفل الفرع الواحد للموظفين المقيّدين، و`TenantFeatureService` للتخصيص المنفرد للوحدات والحدود لكل شركة وقوالب التشغيل الجاهزة بما فيها وضع «كاشير فقط» للمطاعم والمقاهي والتجزئة، مع رمز الريال السعودي الرسمي (SAMA SVG) والترقيم الشامل `ApiPaginator`.
- **أتمتة الفوترة وتغيير الباقات الهجين والتدقيق الأمني الآلي (`v2.4`):** محرك هجين لتغيير الباقات (ترقية ذاتية فورية ← فاتورة ودفع مباشر، مقابل مراجعة السوبر أدمن للتخفيض والتسعير الخاص وفحص تعارض الحدود ومفتاح تحكم عام)، أمر جدولة يومي (`platform:process-billing-reminders`) للتذكير والتجديد التلقائي مع منع التكرار خلال 24 ساعة، روابط سداد مباشرة في البريد مع إعادة توجيه آمن بعد تسجيل الدخول (`/billing/pay/:invoiceId`)، وتفعيل/ترقية ذرية مقفلة (`lockForUpdate()`) فور الدفع أو اعتماد التحويل البنكي.
- **التحصين الإنتاجي، الأداء الفائق، الدخول الموحّد، واستوديو وسائط CMS (`v2.5` – `v2.9`):**
  - **الدخول الموحّد بالبريد فقط واسترداد الشركات المعلّقة (`v2.8`):** تسجيل الدخول بالبريد وكلمة المرور فقط في `apps/tenant` و`apps/pos` مع منتقي المنشآت المتعددة عبر دالة PostgreSQL `SECURITY DEFINER` محدودة (`auth_resolve_tenants_by_email`) دون إضعاف `FORCE RLS`، وتوكن استرداد مقيّد (`billing-recovery`) للشركات `suspended`/`readonly` يتيح سداد الفاتورة والعودة التلقائية للحالة النشطة.
  - **استوديو وسائط CMS بالسحب والإفلات والتحكم الكامل بالموقع (`v2.9`):** رفع وإدارة مواضع بصرية متعددة (الشعار النهاري والليلي، `Favicon` الحي، صورة المشاركة الاجتماعية `og_image`، الغلاف، وصور القطاعات) عبر `MediaDropzone` بفحص `finfo`/`getimagesize` ورفض `SVG` وترويسة `X-Content-Type-Options: nosniff`، مع 10 مفاتيح إظهار/إخفاء للأقسام متزامنة مع شريط التنقل، ومعاينة حية تفاعلية (سطح مكتب/جوال + عربي/إنجليزي + نهاري/ليلي).
  - **تعميم الهوية الديناميكية `Accura Store` ومنظومة SEO الكاملة (`v2.10`):** نقطة `GET /api/v1/public/branding` خفيفة مخبأة في Redis تتجدد تلقائياً عند أي تحديث في CMS وتُغذّي التطبيقات الأربعة (`web`, `super-admin`, `tenant`, `pos`) وكل قوالب البريد (14 قالباً) وفواتير PDF (مع تضمين الشعار كـ `data:` URI لـ Gotenberg) دون أي نصوص صلبة؛ ومنظومة Next.js 15 SEO كاملة تشمل `generateMetadata` (OpenGraph 1200×630، Twitter Cards، Canonical، Verification)، `robots.txt` و`sitemap.xml` ديناميكيين يحترمان `robots_index`، بيانات منظمة `Schema.org JSON-LD` محصّنة ضد XSS (`Organization`, `SoftwareApplication`, `FAQPage`)، `noindex/nofollow` لصفحات `/checkout` و`/onboarding`، وتبويب **إعدادات محركات البحث** في السوبر أدمن مع عدّاد الأحرف المثالي ومعاينة نتيجة بحث جوجل الحية.
  - **الأداء والهيكلة المعيارية (`v2.6` – `v2.10`):** `33` فهرساً مركّباً في PostgreSQL، تقارير SQL `GROUP BY/SUM`، `React.lazy` و`manualChunks` وفصل `@accounting/ui/charts` (حزمة دخول `tenant` خفيفة و`0` أثر لـ `recharts` في `apps/pos`)، `SmartCombobox`، **`0` `<select>` خام و`0` `checkbox` خام** عبر كل التطبيقات، ووثائق تأهيل المطورين الكاملة.

---

## سجل الإصدارات وبوابات الجودة (Final Verification Gate — `v2.10-accura-brand-seo`)

| البوابة (Verification Gate) | النتيجة الموثّقة |
| :--- | :--- |
| **اختبارات الباك-إند (`php artisan test` — Pest PHP)** | **106/106 اختباراً ناجحاً** — المراحل 1–23 كاملة دون أي فشل |
| **اختبارات الفرونت-إند (`pnpm -r test` — Vitest)** | **116/116 اختباراً ناجحاً (36 ملف اختبار)** عبر الـ 6 حزم وتطبيقات (`15` shared · `19` ui · `12` web · `15` super-admin · `47` tenant · `8` pos) |
| **فحص الأنواع والبناء (`pnpm -r typecheck` & `pnpm -r build`)** | **6/6 حزم وتطبيقات بدون أي أخطاء** (`shared`, `ui`, `web` مع `/`, `/checkout`, `/onboarding`, `/robots.txt`, `/sitemap.xml`, `super-admin`, `tenant`, `pos`) |
| **التدقيق الأمني والتركيبي الآلي (`SYSTEM_HEALTH_AUDIT.md`)** | **63/63 جدول شركة بـ FORCE RLS · `0` أعمدة FLOAT · `21` Trigger · `33` فهرساً مركّباً · `0` عناصر HTML خام · `route:cache` و`config:cache` ناجحة** |
| **التطهير اللغوي الصارم (`100% AR / 100% EN`)** | **100% ناجح آلياً** في اختبارات الموقع التسويقي وبوابة الشركات والسوبر أدمن والكاشير |
| **تقييم صحة النظام وتأهيل المطورين (`v2.4` ← `v2.10`)** | **ارتفع من `5.8 / 10` ← `9.5 / 10`** (هوية ديناميكية شاملة + SEO إنتاجي كامل) |

**خريطة وسوم Git الكاملة:**
`v0.0-init` → `v0.1-core` → `v0.2-ui-kit` → `v0.3-platform` → `v0.4-tenant-hub` → `v0.5-accounting-core` → `v0.6-operations` → `v0.7-pos-offline` → `v0.8-reports-io` → `v1.0-launch` → `v1.1-design-i18n` → `v1.2-superadmin-commerce` → `v1.3a-inventory-engine` → `v1.3b-purchasing-retail` → `v1.4-profiles-polish` → `v2.0-flagship-launch` → `v2.1-visual-overhaul` → `v2.2-ui-forms-sar-perf` → `v2.3-branches-modular-pos` → `v2.4-billing-automation-audit` → `v2.5-p0-launch-blockers` → `v2.6-security-perf-refactor` → `v2.7-ui-polish-modular` → `v2.8-unified-auth-recovery` → `v2.9-cms-media-studio` → **`v2.10-accura-brand-seo`**.

---

## هيكل المستودع (Monorepo Structure)

```text
Accounting/
├── docs/
│   ├── PROJECT_RULES.md           # الدستور الهندسي الصارم
│   ├── DESIGN_SYSTEM.md           # دستور التصميم التنافسي Calm Retail-FinTech واللغة الصافية
│   ├── ARCHITECTURE.md            # المعمارية وتوزيع الموارد والنطاقات
│   ├── DEVELOPER_ONBOARDING.md    # دليل تأهيل المطورين ودورة حياة الطلب الكاملة (v2.9)
│   ├── DATABASE_ERD.md            # خريطة الـ 86 جدولاً والـ 63 FORCE RLS والـ 21 Trigger والـ 33 فهرساً
│   ├── CONTRIBUTING_NEW_MODULE.md # قائمة فحص إضافة وحدة جديدة دون كسر الأمان أو التصميم
│   ├── SYSTEM_HEALTH_AUDIT.md     # تقرير التدقيق الشامل وبطاقة صحة النظام قبل/بعد (v2.4 → v2.9)
│   ├── ROADMAP.md                 # خارطة المراحل الـ 22 المكتملة + المرحلة 23
│   ├── RELEASE_AUDIT_REPORT.md    # تقرير الجاهزية والتدقيق الأمني والتركيبي
│   ├── LESSONS_LEARNED.md         # سجل الدروس المستفادة الوقائي
│   ├── DEMO_GUIDE.md              # دليل الاستعراض المحلي السريع
│   └── DEPLOYMENT_HOSTINGER.md    # دليل النشر الإنتاجي على Hostinger KVM 4
├── scripts/                       # start-demo.ps1, stop-demo.ps1
├── backend/                       # Laravel 12 Central API + Reverb WebSockets + Redis Queues
├── frontend/
│   ├── apps/
│   │   ├── web/                   # الموقع التسويقي الفاخر + /checkout + /onboarding (Next.js 15)
│   │   ├── super-admin/           # بوابة السوبر أدمن والتجارة والبروفايل (React 19 + Vite 7)
│   │   ├── tenant/                # بوابة الشركات: المحاسبة، المخزون، المشتريات، البروفايل والفواتير
│   │   └── pos/                   # تطبيق الكاشير PWA Offline-First + KDS (React 19 + Dexie.js)
│   └── packages/
│       ├── shared/                # محرك المال (decimal.js)، ثيم WCAG، ZATCA TLV، ومعجم i18n
│       └── ui/                    # نظام التصميم الموحد + المكونات الذكية + Recharts & Motion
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

```powershell
# تشغيل استعراض محلي كامل بضغطة زر على Windows PowerShell (Docker + API + Reverb + 4 Frontend Apps)
.\scripts\start-demo.ps1

# إيقاف جميع الخدمات المحلية بنظافة
.\scripts\stop-demo.ps1
```

أو يدوياً للتحقق والاختبارات:

```bash
# 1. تشغيل البنية التحتية المحلية (PostgreSQL 16, Redis 7, Gotenberg 8, Mailpit)
docker compose -f docker/docker-compose.yml up -d

# 2. ترحيل وبذر قاعدة البيانات وتشغيل اختبارات الباك-إند (106 اختبارات)
cd backend
php artisan migrate --database=pgsql_migrator --force
php artisan db:seed --force
php artisan test

# 3. فحص واختبار وبناء الفرونت-إند بالكامل (116 اختباراً + 6 تطبيقات وحزم)
cd ../frontend
pnpm -r typecheck && pnpm -r test && pnpm -r build
```

## النشر الإنتاجي على Hostinger KVM 4

راجع الدليل التفصيلي الكامل في **[docs/DEPLOYMENT_HOSTINGER.md](docs/DEPLOYMENT_HOSTINGER.md)**، ثم نفّذ على الخادم بعد تجهيز `docker/.env.prod` و`backend/.env`:

```bash
./docker/scripts/deploy.sh
```
