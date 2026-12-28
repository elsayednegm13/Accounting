# تقرير الفحص والتدقيق الشامل لصحة النظام (Deep System Health & Readiness Audit)

> **تاريخ التدقيق:** 2026-12-28 | **الإصدار المفحوص:** `v2.4-billing-automation-audit` (`8f31757`) | **آخر تحديث إغلاق:** `v2.5-p0-launch-blockers` (المرحلة 18 — إغلاق `10` بنود `P0` + `5` بنود `P1`)
> **منهجية الفحص:** تدقيق قراءة فقط (**Read-Only — ZERO Code Modifications**) قائم على الأدلة الرقمية الدقيقة (اسم الملف + رقم السطر + السبب الجذري) عبر كامل المستودع (`backend/`, `frontend/`, `docker/`, `scripts/`, `docs/`, وقاعدة بيانات `PostgreSQL 16` الحية).
> **المرجع القياسي:** `docs/PROJECT_RULES.md` · `docs/DESIGN_SYSTEM.md` · `docs/RELEASE_AUDIT_REPORT.md`

---

## 1. بطاقة صحة النظام الحالية (System Health Scorecard)

| المحور | التقييم (/10) | الحكم التنفيذي | التبرير الرقمي الدقيق |
| :--- | :---: | :--- | :--- |
| **1. الأمان وعزل الشركات** | **6.5 / 10** | ⚠️ قوي في النواة، ثغرات P0 في الدفع | نواة `PostgreSQL FORCE RLS` ممتازة (`63/63` جدول شركة، `0` أعمدة `FLOAT`، `21` Trigger)، لكن توجد **3 ثغرات P0** في الدفع/Webhooks/استرداد المعلّقين و**7 ثغرات P1** في `BranchScopeService` و`Chatter`/`File`/`PosPin` وحقن HTML في `DocumentPrintController`. |
| **2. الأداء والاستقرار** | **5.5 / 10** | ⚠️ حلقات إعادة تحميل وحزم ضخمة | **حلقة تحديث لا نهائية P0** في `PosAuthContext`، وتفريغ كامل للتطبيق على كل حفظ في `TenantAuthContext`، وعاصفة إعادة جلب على تبديل اللغة في `31+` صفحة، و`~90` استعلام N+1 في `/billing/overview`، و`5` استعلامات جدول كامل في `VAT Return`، وحزمة `tenant` تبلغ **`1,972 KB`** دون Lazy Loading. |
| **3. التصميم والـ UI/UX** | **6.0 / 10** | ⚠️ مكونات قوية مع كسور تخطيط حادة | صفر كلاسات RTL فيزيائية وتسرب لغوي واحد فقط (`PrintTemplatesPage.tsx:894`)، لكن يوجد **انهيار `GridItem` لعمود واحد** في 8 شبكات، **تداخل `KpiCard` مع Sparkline**، **انقطاع السايدبار المطوي واختفاء التنقل على الجوال**، و`87` `<select>` خام و`17` `checkbox` خام و`10` نوافذ بدون `<DialogBody>`. |
| **4. منطق الأعمال والتدفقات الحرجة** | **6.5 / 10** | ⚠️ كسور واضحة في 3 تدفقات | فشل دخول الشركات المعلّقة والمنتهية لسداد فواتيرها، وتوجيه الإنتاج في `/onboarding` إلى `localhost:5175`، وتجاهل قالب القطاع (`retail`/`fnb`) عند التسجيل الذاتي، وعكس دمج الميزات في `syncTenantWithSubscription` وعدم تصفية `feature_overrides`/`quota_overrides` عند الترقية، وكسر التحويل `monthly→yearly` لنفس الباقة. |
| **5. قابلية الصيانة والتوسع** | **5.5 / 10** | ⚠️ تضخم ملفات وتكرار برمجي | **`56` ملفاً تتجاوز 500 سطر** (أكبرها `apps/tenant/src/lib/api.ts` بـ `3,032` سطراً و`ItemsPage.tsx` بـ `2,137` سطراً)، تكرار `12` وحدة مشتركة عبر التطبيقات الأربعة (مثل `LoginPage` مكررة 3× بـ `948` سطراً و`ProfilePage` 2× بـ `1,258` سطراً)، وتقييم تأهيل مطور جديد **`6.0 / 10`**. |
| **6. جاهزية الإنتاج والـ DevOps** | **4.5 / 10** | 🔴 4 أعطال مؤكدة عند أول نشر VPS | ملف `docker-compose.prod.yml` يسقط `--queue=mail,default` (تعطل 100% من الإيميلات)، ويسقط `/api/v1` في `web` و`super-admin`، وغياب `trustProxies` في `bootstrap/app.php` (فشل 403 للروابط الموقّعة وتوحد IP كل المستخدمين)، ونقص `public/` في `Dockerfile.web`، وغياب نسخ احتياطي لـ `private_storage` وفقدان صلاحيات `accounting_app` عند الاستعادة. |
| **المتوسط العام للنظام** | **5.8 / 10** | **قوي وظيفياً ومختبر محلياً — يحتاج إغلاق P0 قبل النشر الإنتاجي** | البنية التحتية والاختبارات الآلية (81 Pest + 91 Vitest) تمنح أساساً متيناً جداً لإغلاق كافة العيوب بأمان تام دون تراجع. |

---

## 2. سجل المشاكل المكتشفة مصنّفاً بالأولوية (`P0` ← `P1` ← `P2`)

### أولاً: المشاكل الحرجة — **`P0` (حاجز إطلاق إنتاجي / عطل وظيفي أو أمني فوري — 14 بنداً)**

| الرقم | المحور | الملف والأسطر الدقيقة | الوصف الدقيق والسبب الجذري | الأثر الفعلي |
| :---: | :--- | :--- | :--- | :--- |
| **P0-01** | الأمان / التدفق 1 | `backend/app/Core/Tenancy/Middleware/ResolveTenantMiddleware.php:90-109`<br>`backend/app/Http/Controllers/Api/V1/Internal/CaddyTlsAskController.php:57-67`<br>`frontend/apps/tenant/src/context/TenantAuthContext.tsx:318-329` | حظر `POST /auth/login` و`/auth/me` و`/bootstrap` و`/billing/overview` بـ `403` للشركات `suspended`؛ وحظر `POST /auth/login` و`logout` و`forgot-password` للشركات `readonly` (لأنها ليست ضمن `GET/HEAD/OPTIONS`)؛ ورفض Caddy إصدار/تجديد شهادة TLS للنطاق الفرعي للشركة المعلّقة. | **العميل المعلّق أو المنتهي اشتراكه لا يستطيع تسجيل الدخول أصلاً عند ضغط رابط السداد في البريد الإلكتروني.** |
| **P0-02** ✅ *(مغلق في `v2.5`)* | الأمان / الدفع | `backend/app/Services/Platform/Payments/SandboxDriver.php:52-66`<br>`backend/app/Http/Controllers/Api/V1/PublicSite/CheckoutController.php:145-184` | `SandboxDriver::verifyWebhookSignature()` ترجع `true` عند خلو `webhook_secret` (وهو الافتراضي في البذر)، و`CheckoutController::webhook()` لا تفحص `$gateway->is_enabled` ولا تطابق `$session->gateway_code === $provider` وتمرر `$request->all()` مباشرة. | **مغلق:** فشل مغلق عند خلو السر ورفض الإنتاج + فحص `is_enabled` و`gateway_code === $provider` + تمرير حقول مفحوصة فقط + إرسال `OnboardingReadyMail`. |
| **P0-03** ✅ *(مغلق في `v2.5`)* | الأمان / الدفع | `backend/app/Services/Platform/Payments/AbstractCardGatewayDriver.php:31-52`<br>`backend/app/Services/Platform/PlatformBillingService.php:768-785`<br>`backend/app/Services/Platform/SelfServeCheckoutService.php:178-215` | `verifyCallback()` في جميع بوابات البطاقات الأربع (`Stripe`, `Moyasar`, `Tap`, `PayTabs`) تعيد `['paid' => true]` تلقائياً حتى في وضع `mode === 'live'` دون أي استعلام فعلي لـ API مزود الدفع. | **مغلق:** رفض الاعتماد التلقائي تماماً في وضع `live` (`paid: false`) مع إبقاء وضع `sandbox` عاملاً للاختبار والعرض. |
| **P0-04** ✅ *(مغلق في `v2.5`)* | الأداء / الكاشير | `frontend/apps/pos/src/context/PosAuthContext.tsx:117-159, 206-256`<br>`frontend/apps/pos/src/App.tsx:11-26` | `refreshSnapshot` يعتمد على `bootstrap` (س158)، و`useEffect` التهيئة يعتمد على `refreshSnapshot` (س256) ويستدعي `setAuthStatus('checking')` و`setBootstrap(b)` ← إنشاء كائن جديد يكرر التشغيل بلا نهاية. | **مغلق:** فك الاعتماد الدائري عبر `bootstrapRef` وحارس `hydratedKeyRef` + `cancelled` لتشغيل التهيئة مرة واحدة فقط. |
| **P0-05** ✅ *(مغلق في `v2.5`)* | الأداء / بوابة الشركة | `frontend/apps/tenant/src/context/TenantAuthContext.tsx:316-352`<br>`frontend/apps/tenant/src/App.tsx:46-56` | `refreshBootstrap()` تضع `setAuthStatus('checking')` في كل استدعاء (8 مواضع بعد الحفظ/الرفع/الدفع)، كما تحذف التوكن في فرعي `if` و`else` عند أي خطأ شبكة عابر. | **مغلق:** تحديث صامت في الخلفية عند وجود جلسة فعالة دون تفريغ `<TenantLayout>`، وحصر مسح التوكن في `401/403` فقط. |
| **P0-06** ✅ *(مغلق في `v2.5`)* | التدفق 1 / العزل | `frontend/apps/tenant/src/lib/tenant.ts:90-121`<br>`frontend/apps/tenant/src/lib/api.ts:1387-1389`<br>`frontend/apps/tenant/src/App.tsx:90-91` | فتح رابط `?tenant=slugB` في تبويب ثانٍ يستبدل `localStorage['tenant_active_slug']` المشترك بين التبويبات، و`apiRequest` يقرأه حياً في كل طلب، بينما `TenantAuthProvider` يقع خارج `BrowserRouter`. | **مغلق:** عزل معرّف الشركة النشط لكل تبويب في `sessionStorage` (`apps/tenant` و`apps/pos`) دون تعديل التبويبات المفتوحة الأخرى. |
| **P0-07** ✅ *(مغلق في `v2.5`)* | DevOps / البريد | `docker/docker-compose.prod.yml:173-184` | حاوية `queue` تشغّل `php artisan queue:work redis` **دون `--queue=mail,default`** بينما جميع الـ 14 Mailable وJob في النظام مُرسلة عبر `$this->onQueue('mail')`. | **مغلق:** تمرير `--queue=mail,default --tries=3 --timeout=120` في `docker-compose.prod.yml`. |
| **P0-08** ✅ *(مغلق في `v2.5`)* | DevOps / الواجهات | `docker/docker-compose.prod.yml:248-251, 260-261, 275, 321`<br>`frontend/apps/web/src/lib/public-site.ts:587-610`<br>`frontend/apps/super-admin/src/lib/api.ts:231, 770`<br>`frontend/apps/pos/src/lib/tenant.ts:57` | `docker-compose.prod.yml` يمرر `https://api.${BASE_DOMAIN}` بدون `/api/v1` لـ `web` و`super-admin`، ويمرر `API_INTERNAL_URL` بدل `API_INTERNAL_BASE_URL`، ويمرر `VITE_BASE_DOMAIN` بينما `pos` يقرأ `VITE_TENANT_BASE_DOMAIN`. | **مغلق:** إضافة `/api/v1` و`API_INTERNAL_BASE_URL` و`NEXT_PUBLIC_TENANT_BASE_DOMAIN` وتوحيد قراءة `VITE_BASE_DOMAIN` في `apps/pos`. |
| **P0-09** ✅ *(مغلق في `v2.5`)* | DevOps / الأمان | `backend/bootstrap/app.php:32-55`<br>`docker/backend/nginx.conf:35-37` | غياب `$middleware->trustProxies(...)` في Laravel خلف Caddy → Nginx → PHP-FPM. | **مغلق:** تفعيل `$middleware->trustProxies(at: '*')` في `bootstrap/app.php` وتطبيق `TrustProxies::at(config('app.trusted_proxies'))` في `AppServiceProvider`. |
| **P0-10** ✅ *(مغلق في `v2.5`)* | DevOps / التدفق 2 | `frontend/apps/web/src/components/OnboardingPageClient.tsx:187-194`<br>`backend/app/Services/Platform/SelfServeCheckoutService.php:646, 654` | `OnboardingPageClient` يتجاهل `res.handoff_url` المرسل من الباك-إند ويبني الرابط من `NEXT_PUBLIC_TENANT_PORTAL_URL` غير الممرّر في Docker؛ و`SelfServeCheckoutService` يستدعي `env()` مباشرة خارج `config/` (فيسقط بعد `config:cache`). | **مغلق:** إزالة جميع استدعاءات `env()` في `backend/app/` (`0` متبقية) عبر `config('app.web_url')` و`config('app.tenant_portal_url')` واعتماد `res.handoff_url` أولاً في `OnboardingPageClient`. |
| **P0-11** | UI/UX / الشبكة | `frontend/packages/ui/src/components/layout/Grid.tsx:187-208`<br>`ReportsPage.tsx:306,446,515,589` · `ContactsPage.tsx:333` · `PaymentsPage.tsx:244` · `ExcelHubPage.tsx:274,419` | `GridItem` يضبط القيمة الافتراضية `colSpan = 12` (`col-span-12`) مما يكسر كل `<Grid>` يعمل بنمط الأعمدة (`cols={1} smCols={2} lgCols={4}`). | **انهيار 8 شبكات بطاقات وتقارير إلى عمود واحد طويل** مع توليد مسارات فارغة تشوّه المحاذاة. |
| **P0-12** | UI/UX / البطاقات | `frontend/packages/ui/src/components/layout/KpiCard.tsx:88, 155-171` | حقل القيمة يفرض `whitespace-nowrap` دون `overflow-hidden`/`truncate` وبجواره `<MiniSparkline>` بعرض ثابت `w-24` و`overflow-visible` مع `dir="ltr" text-start` في RTL. | **تجاوز النصوص الطويلة حدود البطاقة (`SubscriptionBillingPage`) وتداخل المبالغ المالية مباشرة فوق خط الـ Sparkline (`DashboardPage`, `AccountingDashboardPage`).** |
| **P0-13** | UI/UX / التخطيط | `frontend/packages/ui/src/components/layout/AppShell.tsx:48-74`<br>`TenantLayout.tsx:464-555` · `SuperAdminLayout.tsx:161-238` | طي السايدبار إلى `w-[4.5rem]` لا يُمرر حالة `isCollapsed` للمحتوى أو التذييل ويفتقر لـ `overflow-x-hidden`، مع إخفاء كامل للشريط الجانبي تحت `768px` (`hidden md:flex`) دون قائمة جوال (Drawer/Hamburger). | **انقطاع أزرار وعناوين السايدبار وظهور سكرول أفقي عند الطي، واختفاء التنقل بالكامل على الجوال والشاشات الضيقة.** |
| **P0-14** ✅ *(مغلق في `v2.5`)* | الأمان / PDF | `backend/app/Http/Controllers/Api/V1/Tenant/Print/DocumentPrintController.php:273-378` (و`PlatformInvoicePdfService.php:27-33,189-195`) | إدراج متغيرات نصية من قاعدة البيانات (`$supplierName`, `$branchName`, `$supplierVat`, `$brandColor`) دون `htmlspecialchars()` داخل HTML مُرسَل إلى Gotenberg 8 Chromium. | **مغلق:** ترميز جميع المتغيرات بـ `e()`/`htmlspecialchars()` والتحقق الصارم من `#RRGGBB` مع `#0F766E` كبديل آمن. |

---

### ثانياً: المشاكل المهمة — **`P1` (ثغرات صلاحيات/نطاق فروع، أخطاء منطق أعمال، أداء ثقيل، وجاهزية إنتاج — 23 بنداً)**

| الرقم | المحور | الملف والأسطر الدقيقة | الوصف الدقيق والسبب الجذري | الأثر الفعلي |
| :---: | :--- | :--- | :--- | :--- |
| **P1-01** | الأمان / الفروع | `JournalEntryController.php:30-189`, `AccountingOverviewController.php:43-56`, `AccountController.php:28-53,232-248`, `AccountingMetricsService.php:179-184`, `CostCenterController.php:24-178`, `TreasuryController.php:28-151`, `ExcelController.php:103-124`, `ItemController.php:43,183,222`, `ContactController.php:60-80,224-243`, `PosOrderController.php:141-155`, `PosRegisterController.php:48-52`, `routes/channels.php:22-37` | غياب تطبيق `BranchScopeService` على القيود اليدوية وميزان المراجعة ودفتر الأستاذ ومراكز التكلفة والخزائن وتصدير Excel وكشوف العملاء/الموردين ومخزون الأصناف وقنوات بث KDS/الطاولات في Reverb. | موظف مقيّد بفرع واحد يستطيع قراءة/تصدير بيانات فروع أخرى عبر تصدير Excel أو المحاسبة أو الاشتراك في قناة مطبخ فرع آخر. |
| **P1-02** | الأمان / RBAC | `ChatterController.php:37-128`, `routes/api.php:340-341`, `FileController.php:54-64,87-96`, `routes/api.php:321-326` | غياب فحص الصلاحية و`BranchScopeService` على `/chatter/{entityType}/{entityId}` و`/files/{file}/signed-url`، وغياب فلتر `tenant_id` في ORM على `SupportTicket` في `ChatterController.php:112`. | أي موظف (حتى كاشير فرع واحد) يمكنه قراءة ملاحظات أو تحميل أي ملف خاص بالشركة بمعلومية الـ UUID. |
| **P1-03** | الأمان / POS PIN | `PosPinController.php:19-39`, `PosPinService.php:27-82`, `routes/api.php:818` | `POST /pos/pin/set` يقبل `user_id` عشوائياً بصلاحية `pos.override` فقط دون فحص `users.manage`؛ و`verifyManagerPin()` يفحص جميع المستخدمين دون تقييد الفرع (مع حلقة `Hash::check` مكلفة CPU). | مشرف فرع يستطيع تغيير الرقم السري لمالك الشركة، أو اعتماد مرتجع على فرع غير مسند له. |
| **P1-04** | الأمان / الصلاحيات | `RoleController.php:48-139`, `UserController.php:90-147,201-338`, `routes/api.php:969-1028`, `ExcelController.php:42-101` | 1) صاحب `roles.manage` يستطيع منح صلاحيات لا يملكها؛ 2) صاحب `users.manage` المقيّد بفرع يستطيع تعيين دور `owner` أو حذف آخر مالك نشط؛ 3) فواتير اشتراك المنصة `/billing/invoices` بلا صلاحية وطلبات الدفع/الترقية مكتفية بـ `company.settings.view` بدل `manage`؛ 4) استيراد Excel لا يتحقق من صلاحية كل جدول مستهدف. | تصعيد صلاحيات داخل الشركة وسماح لقارئ الإعدادات بتنفيذ ترقية/سداد أو تنزيل فواتير الاشتراك. |
| **P1-05** | الأمان / الشات | `backend/app/Services/TenantHub/ChatService.php:271-303` | إشعارات الإشارة `@email` ترسل نص الرسالة الكامل لأي مستخدم في الشركة دون التأكد من عضويته في القناة الخاصة (`ChatChannelMember`). | تسرب محتوى رسائل الغرف الخاصة والمحادثات المباشرة لغير الأعضاء. |
| **P1-06** | الأمان / الدفع | `SelfServeCheckoutService.php:56-75, 153-216`, `PlanChangeRequestService.php:196-200`, `AbstractCardGatewayDriver.php:54-79`, `StripeDriver.php:7-14` | 1) تصادم `idempotency_key` عالمياً بين الزوار يكشف بيانات عميل آخر؛ 2) `confirmPayment` يعيد توليد `onboarding_token` لجلسة `paid`؛ 3) إمكانية الاشتراك/الترقية الذاتية إلى باقات مخفية `is_public = false` بالـ UUID؛ 4) فشل توقيع `Stripe-Signature` الحقيقي (`t=...,v1=...`) وغياب حماية Replay وضياع إيميل التأسيس عند اكتمال Webhook. | كشف بيانات جلسة عميل آخر، تجاوز حجب الباقات الخاصة، وتعطل Webhooks Stripe الفعلية. |
| **P1-07** ✅ *(مغلق في `v2.5`)* | التدفق 2 / البذر | `OnboardingPageClient.tsx:55-88`, `CheckoutController.php:203-204`, `AccountingBootstrapService.php:45-47`, `ChartOfAccountsTemplateService.php:13-17` | التسجيل الذاتي يرسل `industry_template` بقيم `services`/`retail`/`fnb` بينما المحرك يتوقع `services_startup`/`retail_pos`/`fnb_restaurant` فيسقط دائماً إلى `services_startup`. | **مغلق:** توحيد الربط إلى `services_startup`/`retail_pos`/`fnb_restaurant` في الواجهة والتحقق و`AccountingBootstrapService::normalizeTemplate()`. |
| **P1-08** | التدفق 3 / الباقات | `PlatformBillingService.php:569-581, 635-640, 978-997`, `PlanChangeRequestService.php:69-108, 129-148` | 1) `syncTenantWithSubscription` تدمج `array_merge($plan->features, $tenant->features)` بالعكس فتطغى الميزات القديمة؛ 2) عدم تصفية/مصالحة `feature_overrides` و`quota_overrides` بعد سداد الترقية؛ 3) تحويل نفس الباقة `monthly → yearly` يُحسب بفرق سعر `0` ويُرفض كترقية ذاتية؛ 4) الفاتورة بقيمة `0` تحوّل العميل لبوابة الدفع وتمدد المدة مجاناً عند التخفيض. | عميل كاشير فقط يدفع للترقية للباقة المتكاملة ويبقى عالقاً في وضع «كاشير فقط»؛ وتكسر الترقية السنوية لنفس الباقة. |
| **P1-09** ✅ *(مغلق في `v2.5`)* | التدفق 1 / الدخول | `frontend/apps/tenant/src/pages/LoginPage.tsx:31-37, 65`, `apps/super-admin/src/pages/LoginPage.tsx:26`, `HandoffLoginPage.tsx:88-90` | تثبيت بيانات دخول تجريبية في `useState` بدون حراسة `DEV`؛ وتعارض `?tenant=slugB` مع النطاق الفرعي المقفول؛ وفقدان `?tenant=` عند انتهاء رمز `handoff`. | **مغلق:** حصر التعبئة المسبقة بـ `import.meta.env.DEV` وقفل `slug` عند النطاق الفرعي وحفظ `?tenant=` في رابط الرجوع من `HandoffLoginPage`. |
| **P1-10** | التدفق 5 / CMS | `CmsPage.tsx:120-209, 379-386`, `LandingPageClient.tsx:469, 664-875, 1600-1607`, `public-site.ts:744-775` | حفظ الـ CMS يمسح `branding.meta.vat_number` (المطلوب لـ ZATCA فواتير المنصة!) ويمسح `cms_hero.highlights`؛ والموقع يتجاهل `cms.modules` و`cms.features.items` ويسقط `meta`؛ ولا يوجد رفع وسائط أو إظهار/إخفاء أقسام أو معاينة حية. | فقدان الرقم الضريبي للمنصة عند أي تعديل في الـ CMS وانفصال جزئي بين لوحة السوبر أدمن والموقع. |
| **P1-11** | الأداء / الباك-إند | `FinancialReportService.php:325-372, 422-601, 740-809`, `PosDashboardController.php:43, 53` | جلب صفوف 5 جداول كاملة إلى ذاكرة PHP في `getVatReturnReport()` وكل سطور النقدية في `getCashFlowStatement()` دون SQL `GROUP BY`، مع استخدام `whereRaw('DATE(...)')` غير القابل للفهرسة. | استنفاد ذاكرة PHP (OOM) وبطء حاد على بيانات 100 ألف سطر فما فوق. |
| **P1-12** | الأداء / N+1 | `Tenant/BillingInvoiceController.php:92, 106-126`, `PlanChangeRequestService.php:60-80, 145`, `TenantQuotaService.php:27-45` | `overview()` تستدعي `evaluatePlanChange()` مرتين لكل باقة وكل استدعاء يشغل `summary()` (4 استعلامات + 2× `set_config` RLS) = **~90 استعلام SQL في طلب واحد**. | بطء واضح في شاشة الاشتراك والفواتير وتضغط على اتصالات PostgreSQL. |
| **P1-13** | الأداء / السوبر أدمن | `SuperAdmin/DashboardController.php:30-48, 129-162`, `SuperAdmin/PlatformInvoiceController.php:69-87`, `SuperAdmin/SubscriptionController.php:42` | جلب جميع الفواتير والاشتراكات إلى ذاكرة PHP لحساب المجاميع بدلاً من `SUM()`/`GROUP BY` في PostgreSQL، وغياب الترقيم عن `SubscriptionController::index()`. | تدهور سرعة لوحة السوبر أدمن طردياً مع نمو عدد الشركات والفواتير. |
| **P1-14** | الأداء / المخزون | `InventoryOverviewController.php:86, 121`, `InventoryService.php:786-880` | غياب الترقيم في `branchStocks`/`listBatches`، وتنفيذ استعلام كتابة `UPDATE item_batches` داخل طلب `GET /inventory/overview`، وجلب كل التشغيلات دون سقف وتكرار تسلسلها 4 مرات في JSON. | حمل كتابة غير ضروري على كل قراءة وتضخم حجم استجابة JSON. |
| **P1-15** | الأداء / الفرونت-إند | `TenantAuthContext.tsx:170-181, 207-225, 362-406, 541-600` + `31+` صفحة (`ReportsPage.tsx:100-133`, إلخ) | 1) إدراج `direction` في `useEffect` لـ Reverb Echo يعيد الاتصال عند تبديل اللغة؛ 2) إدراج `isAr` في `useCallback` لـ 31+ صفحة يطلق عاصفة طلبات API عند تبديل اللغة؛ 3) `ReportsPage` تجلب التقارير الـ 5 الثقيلة دفعة واحدة حتى لو المستخدم على تبويب واحد؛ 4) `setActiveBranchId` يمسح كامل الكاش شاملاً الجداول العامة؛ 5) `TenantAuthContext` ضخم غير مقسّم يسبب 5–6 إعادة رسم للشجرة عند البداية وكل إشعار. | تجربة ثقيلة، وميض تحميل عند تبديل اللغة، وضغط مضاعف على الخادم. |
| **P1-16** | الأداء / الحزم | `apps/tenant/src/App.tsx:8-44` (`1,972 KB`), `apps/super-admin/src/App.tsx:7-18` (`1,363 KB`), `apps/pos/src/App.tsx:6-9` (`1,173 KB`), `packages/ui/vite.config.ts:19-28` | تحميل جميع الـ 37 صفحة بشكل متزامن بدون `React.lazy` / `Suspense` وبدون `manualChunks`، وتضمين `recharts` + `framer-motion` + `lucide-react` داخل `packages/ui/dist/index.js` (`1,334 KB`) مما يجبر حتى `apps/pos` على تحميل `recharts`. | بطء التحميل الأولي للمتصفح (خاصة على شبكات الجوال والكاشير). |
| **P1-17** | UI/UX / التمرير | `AppShell.tsx:45, 68, 83`, `DataTable.tsx:100, 287`, `ChatPage.tsx:605`, `Tabs.tsx:13`, `ReportsPage.tsx:283` | `DataTable` يفرض `max-h-[540px] overflow-auto` داخل `<main className="overflow-y-auto">` (سكرول مزدوج/ثلاثي + Scroll Trapping)؛ `AppShell` يستخدم `h-screen` بدل `h-dvh`؛ `ChatPage` تترك فراغاً سفلياً 250–400px على الشاشات العالية؛ `TabsList` بارتفاع ثابت `h-10` يتقاطع عند التفاف التبويبات. | تجربة تمرير مزعجة، فراغ سفلي غير مبرر، وتداخل التبويبات على الشاشات المتوسطة. |
| **P1-18** | UI/UX / الحقول | `29` ملفاً (`87` `<select>` خام) · `9` ملفات (`17` `checkbox` خام) · `7` ملفات (`10` `<DialogContent>` بلا `<DialogBody>`) | تبقّي حقول HTML بدائية ونوافذ منبثقة بلا `<DialogBody>` (مثل `ItemsPage` 4 نوافذ، `PurchaseBillsPage`, `PurchaseOrdersPage`, `PurchaseReturnsPage`, `ContactsPage`, `PaymentsPage`, `CostCentersPage`) و`34` قائمة كيانات (أصناف/عملاء/حسابات/شركات) بدون `SmartCombobox`. | تلاصق الحقول داخل 10 نوافذ وتفاوت مظهر الحقول وصعوبة البحث عند كثرة العملاء/الأصناف. |
| **P1-19** ✅ *(مغلق في `v2.5`)* | DevOps / Docker | `docker/frontend/Dockerfile.web:51-53` | بناء Next.js standalone لا ينسخ مجلد `/app/apps/web/public` إلى الحاوية النهائية. | **مغلق:** إضافة `COPY --from=builder --chown=nextjs:nodejs /app/apps/web/public ./apps/web/public`. |
| **P1-20** ✅ *(مغلق في `v2.5`)* | DevOps / النسخ والاعتمادية | `docker/scripts/backup-postgres.sh:34-49`, `docker/scripts/restore-postgres.sh:85-92`, `backend/config/queue.php:76`, `backend/config/sanctum.php:25` | 1) لا يوجد نسخ احتياطي لمجلد الملفات الخاصة `backend_private_storage`؛ 2) `pg_restore --no-privileges` يسقط صلاحيات `accounting_app` بعد الاستعادة؛ 3) `queue.redis.after_commit => false` يهدد بمهام شبحية؛ 4) توكنات Sanctum بلا تاريخ انتهاء (`expiration = null`). | **مغلق:** نسخ مشفّر لـ `backend_private_storage` + إعادة منح صلاحيات `accounting_app` بعد `pg_restore` + `after_commit => true` + `SANCTUM_EXPIRATION=10080`. |
| **P1-21** ✅ *(جزئي في `v2.5`)* | DevOps / التشغيل | `docker/docker-compose.prod.yml:11-337`, `backend/.env.production.example:81-87`, `docker/scripts/deploy.sh:57-61` | 1) غياب `log rotation` (`max-size`/`max-file`) على جميع الـ 12 حاوية؛ 2) `REVERB_HOST=ws.example.com:443` في الباك-إند يسبب Hairpin NAT بدل `reverb:8080` الداخلي؛ 3) عدم حفظ `optimize` بعد إعادة بناء الحاويات وغياب `storage/app/public` و`storage:link`. | **مغلق (1 و2):** تفعيل `json-file` log rotation (`20m`×`5`) على الحاويات الـ 12 وضبط `REVERB_HOST=reverb:8080` داخلياً (البند 3 مُجدول مع وسائط CMS بالمرحلة 22). |
| **P1-22** | قاعدة البيانات / الفهارس | `backend/database/migrations/*` (16 جدولاً تشغيلياً) | غياب الفهارس المركّبة (`Composite Indexes`) الحرجة على جداول `invoices`, `expenses`, `payments`, `quotes`, `journal_entries`, `journal_entry_lines`, `inventory_movements`, `item_batches`, `purchase_orders/bills/returns`, `pos_orders/sessions/cash_movements`, `stock_transfers/stocktakes`, `platform_invoices`, `platform_subscriptions`, و`users(LOWER(email))`. | تباطؤ حاد (Full Seq Scans) بمجرد وصول البيانات إلى 100 ألف سجل. |
| **P1-23** ✅ *(مغلق في `v2.5`)* | DevOps / CORS | `docker/docker-compose.prod.yml:295,320`, `backend/config/cors.php:37-43` | تطبيقات `tenant` و`pos` مبرمجة على `https://api.${BASE_DOMAIN}` مما يكسر CORS للشركات ذات النطاق المخصص (`custom_domain`) رغم أن Caddy يمرر `/api/*` أصلاً على نفس النطاق. | **مغلق:** استخدام المسار النسبي نفس-النطاق (`/`) كافتراضي لـ `VITE_API_BASE_URL` في بناء الإنتاج لـ `tenant` و`pos` خلف Caddy. |

---

### ثالثاً: مشاكل الصيانة والتحسين — **`P2` (توحيد الكود، تنظيف، وحوكمة أمنية إضافية — 11 بنداً)**

| الرقم | المحور | الملف والأسطر الدقيقة | الوصف الدقيق |
| :---: | :--- | :--- | :--- |
| **P2-01** | الأمان / الملفات | `SuperAdmin/PlatformInvoiceController.php:252-272`, `SubscriptionController.php:144-159`, `Tenant/FileController.php:80-84`, `ExcelImportService.php:55-60`, `ExcelExportService.php:76-78`, `SettingsController.php:82`, `PrintTemplateController.php:66-71` | تمرير `bank_receipt_original_name` غير معقّم في `Content-Disposition`، وعرض PDF غير موثوق بوضع `inline` بدل `attachment`، وتقييم صيغ في `PhpSpreadsheet` دون `setReadDataOnly(true)`، وعدم تحييد صيغ `=,+,-,@` في تصدير Excel، وعدم فحص MIME صورة للشعار والختم عند الربط. |
| **P2-02** | الأمان / الكشف | `BillingInvoiceController.php:47,138,150,195-316`, `Tenant/SupportTicketController.php:58-97`, `HealthController.php:61-118`, `routes/api.php:75-115`, `CaddyTlsAskController.php:19-82` | تسرب `bank_receipt_path` في `index`/`overview` و`admin_notes` في `PlanChangeRequest` و`disk/path` في `TenantFile` (غياب `$hidden`)؛ خطأ `500` عند تمرير ID غير UUID في `SupportTicketController`؛ غياب `throttle` على `/public/onboarding/check-slug` و`/public/payments/webhooks/{provider}`؛ كشف رسائل استثناء خام في `/health`؛ غياب سر داخلي اختياري على `/internal/caddy/ask`. |
| **P2-03** | الأمان / Mass Assignment | `Tenant.php`, `User.php`, `TenantRole.php`, `Account.php`, `PrintTemplate.php`, `PlatformInvoice.php`, `PlanChangeRequest.php` | صفر استخدام لـ `unguarded`/`$guarded=[]` وجميع المتحكمات تمرر `$validated`، لكن بقاء حقول حساسة (`status`, `plan_id`, `feature_overrides`, `is_system`, `branch_access_mode`) ضمن `$fillable` يضعف الدفاع بالعمق. |
| **P2-04** | الأداء / متفرقات | `BootstrapController.php:35-84`, `ChatController.php:34-46` (N+1), `PosSyncService.php:81,108-127` (N+1 للباقات), `ContactLedgerService.php:25-200`, `AccountingMetricsService.php:325-363,497`, `ExcelExportService.php:138-269`, `query-cache.ts:39-67,214-217`, `KdsPage.tsx:67-96` | N+1 في عدّ رسائل قنوات الشات وحساب كميات الباقات المجمّعة؛ استعلامات بلا سقف في دفتر الأستاذ وكشف الحساب وتصدير Excel؛ مسح `inFlight` داخل `queryCache.clear()`؛ واستمرار Polling كل 10 ثوانٍ في KDS رغم اتصال Reverb. |
| **P2-05** | التدفق 2 & 3 | `SelfServeCheckoutService.php:164`, `PlatformBillingService.php:942-960` | عدم فحص انتهاء الصلاحية لجلسات `failed`؛ وإلغاء فاتورة تغيير باقة (`voidInvoice`) يترك `PlanChangeRequest` معلّقاً بحالة `approved_awaiting_payment`. |
| **P2-06** | اللغة العربية | `frontend/apps/tenant/src/pages/PrintTemplatesPage.tsx:894` (و`ChatPage.tsx:691,783`) | **تسرب واحد حقيقي** لمصطلح تقني إنجليزي داخل نص عربي: `إظهار رمز ZATCA QR` ← يجب استبداله بـ `إظهار رمز الاستجابة الضريبي` (ومثال `#TKT-2026-0001` في الشات). |
| **P2-07** | UI/UX / تفاصيل | `PageHeader.tsx:27`, `KpiCard.tsx:136,173`, `SuperAdminLayout.tsx:162`, `MotionPrimitives.tsx:20,94`, `apps/web/src/app/globals.css:2-112` | هامش `mb-6` مزدوج مع `gap-6`؛ حاوية سفلية فارغة دائماً داخل `KpiCard`؛ وسم `<nav>` متداخل داخل `<nav>` في السوبر أدمن؛ رفع مضاعف (Double Hover Lift) عند تغليف `KpiCard` بـ `AnimatedCard`؛ وتكرار `@source` و100 سطر CSS tokens في `apps/web/globals.css`. |
| **P2-08** | الصيانة / God Files | `56` ملفاً تتجاوز `500` سطر (أبرزها `apps/tenant/src/lib/api.ts` `3,032` سطراً، `ItemsPage.tsx` `2,137`، `LandingPageClient.tsx` `1,557`، `routes/api.php` `955`، `DatabaseSeeder.php` `935`) | تضخم الملفات يبطئ مراجعة الكود ويزيد احتمالية التعارض ويصعّب الفهم والتوسع (انظر خطة التقسيم في المحور 5). |
| **P2-09** | الصيانة / التكرار | `12` نمطاً مكرراً عبر التطبيقات (منها `asGccCurrency` 4×، `LoginPage` 3× بـ `948` سطراً، `ProfilePage` 2× بـ `1,258` سطراً، `RESERVED_SUBDOMAINS` 3×، خرائط الحالات 3×، وتنسيق `toISOString().slice(0,10)` بخلل توقيت UTC في 15+ صفحة) | توحيدها في `@accounting/shared` و`@accounting/ui` يزيل ~2,500 سطر مكرر ويمنع الانحراف السلوكي. |
| **P2-10** | الصيانة / كود ميت | `TenantAuthContext.tsx:79,203,339-344`, `AuthContext.tsx:18,85`, `api.ts:24`, `currency-symbol.ts:14`, `packages/shared/src/index.ts`, `packages/ui/src/index.ts` | دوال وتصديرات غير مستخدمة (مثل `toggleWorkspaceMode`, `refreshAdmin`, `invalidateTenantApiCache`, `SAUDI_RIYAL_SVG_PATH`, `pickLocalized`) وفرع `if/else` متطابق. |
| **P2-11** | DevOps / إعدادات | `backend/.env.example:70`, `config/services.php:20`, `HealthController.php:108`, `docker-compose.prod.yml:93`, `routes/console.php:11-13` | تضارب `GOTENBERG_TIMEOUT` بين 5s و30s (يهدد بتعليق فحص الصحة 30s)؛ كشف كلمة مرور Redis في `ps` داخل أمر healthcheck؛ وغياب جدولة تنظيف `tenant_handoff_tokens` و`checkout_sessions` و`sanctum:prune-expired`. |

---

## 3. تفاصيل المحور 1: الفهارس المركّبة المفقودة في PostgreSQL (`Composite Indexing Audit`)

بناءً على الفحص المباشر لـ `pg_indexes` على الجداول الـ 32 الأعلى كثافة في قاعدة `accounting`:

| الجدول | الفهارس المركّبة الموجودة حالياً | الفهارس المركّبة المفقودة الحرجة (عند 100K+ سجل) |
| :--- | :--- | :--- |
| **`invoices`** | `(tenant_id, status, due_date)` | `(tenant_id, branch_id, issue_date)`, `(tenant_id, branch_id, status)`, `(tenant_id, contact_id, status)` |
| **`expenses`** | فريدة للرقم والـ idempotency فقط | `(tenant_id, branch_id, expense_date)`, `(tenant_id, status, due_date)`, `(tenant_id, contact_id, status)` |
| **`payments`** | فريدة للرقم والـ idempotency فقط | `(tenant_id, branch_id, payment_date)`, `(tenant_id, direction, payment_date)`, `(tenant_id, contact_id, payment_date)` |
| **`quotes`** | فريد للرقم فقط | `(tenant_id, branch_id, status, created_at)` |
| **`journal_entries`** | `(tenant_id, status, entry_date)` | `(tenant_id, branch_id, status, entry_date)`, `(tenant_id, source_type, source_id)` |
| **`journal_entry_lines`** | `(tenant_id, account_id)` | `(tenant_id, cost_center_id, account_id)`, `(tenant_id, branch_id, account_id)` |
| **`inventory_movements`** | `(tenant_id, item_id, created_at)` | `(tenant_id, branch_id, item_id, created_at)` |
| **`item_batches`** | `(tenant_id, branch_id, item_id, expiry_date)` | `(tenant_id, status, expiry_date)` (لرادار الصلاحية الشامل) |
| **`purchase_bills`** | فريد للرقم والـ idempotency فقط | `(tenant_id, branch_id, status, bill_date)`, `(tenant_id, contact_id, status, due_date)` |
| **`purchase_orders` & `purchase_returns`** | فريد للرقم فقط | `(tenant_id, branch_id, status, order_date)` و`(tenant_id, branch_id, status, return_date)` |
| **`pos_orders`** | فريدة للرقم/UUID/ICV/idempotency | `(tenant_id, branch_id, status, created_at)`, `(tenant_id, session_id, status)` + فهرس تعبيري على `COALESCE(offline_created_at, created_at)` |
| **`pos_sessions` & `pos_cash_movements`** | فريد جزئي لـ open session فقط | `(tenant_id, branch_id, opened_at)` و`(tenant_id, session_id, created_at)` |
| **`stock_transfers` & `stocktakes`** | فريد للرقم فقط | `(tenant_id, status, transfer_date)`, `(tenant_id, from_branch_id, status)`, `(tenant_id, to_branch_id, status)`, `(tenant_id, branch_id, status, created_at)` |
| **`platform_invoices` & `platform_subscriptions`** | `(tenant_id, status)` | `(status, due_date)`, `(status, paid_at)` على الفواتير؛ `(status, auto_renew, ends_at)` على الاشتراكات (لأمر التذكير اليومي) |
| **`users`** | `(tenant_id, email)` فقط | `CREATE INDEX idx_users_lower_email ON users (LOWER(email)) WHERE deleted_at IS NULL` (للدخول الموحد بالبريد) |

---

## 4. تفاصيل المحور 3: الجرد الكامل لتوحيد الحقول والنوافذ واللغة

### 4.1 أحجام الحزم المولّدة (`dist/`) — أثر غياب الـ Code Splitting
| الملف المولّد | الحجم الحالي | التشخيص |
| :--- | :---: | :--- |
| `frontend/apps/tenant/dist/assets/index-*.js` | **1,972.02 KB** | 37 صفحة + `recharts` + `@dnd-kit` + `pusher-js` + `qrcode` في حزمة واحدة متزامنة |
| `frontend/apps/super-admin/dist/assets/index-*.js` | **1,363.06 KB** | 12 صفحة + `recharts` + `framer-motion` بدون تقسيم |
| `frontend/packages/ui/dist/index.js` | **1,334.02 KB** | يدمج `recharts` و`framer-motion` و`lucide-react` دون `external` أو `sideEffects: false` |
| `frontend/apps/pos/dist/assets/index-*.js` | **1,172.55 KB** | يحمّل `recharts` كاملاً عبر `@accounting/ui` رغم عدم وجود أي رسم بياني في الكاشير! |

### 4.2 حصر النوافذ المنبثقة بدون `<DialogBody>` (10 نوافذ في 7 ملفات)
- `frontend/apps/tenant/src/pages/accounting/CostCentersPage.tsx:233` (1)
- `frontend/apps/tenant/src/pages/operations/ContactsPage.tsx:417` (1)
- `frontend/apps/tenant/src/pages/operations/ItemsPage.tsx:1157, 2013, 2090, 2123` (4)
- `frontend/apps/tenant/src/pages/operations/PaymentsPage.tsx:293` (1)
- `frontend/apps/tenant/src/pages/purchasing/PurchaseBillsPage.tsx:444` (1)
- `frontend/apps/tenant/src/pages/purchasing/PurchaseOrdersPage.tsx:417` (1)
- `frontend/apps/tenant/src/pages/purchasing/PurchaseReturnsPage.tsx:344` (1)

### 4.3 حصر `<input type="checkbox">` الخام (17 موضعاً في 9 ملفات — تُستبدل بـ `Switch` / `SwitchCard`)
- **`apps/super-admin` (2):** `ProfilePage.tsx:511`, `TicketsPage.tsx:372`
- **`apps/tenant` (15):** `accounting/ChartOfAccountsPage.tsx:434`, `operations/ItemsPage.tsx:1341, 1345, 1352, 1362`, `BranchesPage.tsx:356, 366`, `ExcelHubPage.tsx:329`, `PrintTemplatesPage.tsx:872, 889, 898, 949`, `ProfilePage.tsx:469`, `TeamPage.tsx:645, 736`

### 4.4 حصر `<select>` الخام (87 موضعاً في 29 ملفاً) وقوائم الكيانات المرشّحة لـ `SmartCombobox` (34 موضعاً)
- **`apps/pos` (3):** `CheckoutModal.tsx:179`, `RefundModal.tsx:164`, `PosTerminalPage.tsx:737` *(عميل — Combobox)*
- **`apps/super-admin` (10):** `CampaignsPage.tsx:228, 245` *(باقة — Combobox)*, `ProfilePage.tsx:388`, `TicketsPage.tsx:210, 222, 235, 248, 292, 304, 316` *(شركة — Combobox)* + قوائم `StyledSelect` للكيانات في `BillingInvoicesPage.tsx:696, 714`, `LeadsInboxPage.tsx:664`, `SubscriptionsPage.tsx:927`, `TenantsPage.tsx:558, 715`
- **`apps/tenant` (69):**
  - `accounting/AccountingSettingsPage.tsx:323, 337, 351*, 367*` (*حسابات — Combobox)
  - `accounting/ChartOfAccountsPage.tsx:404` *(حساب أب — Combobox)*
  - `accounting/CostCentersPage.tsx:251, 276`
  - `accounting/JournalsPage.tsx:576` *(حسابات — Combobox)*
  - `accounting/PartnersPage.tsx:370*` (*حساب — Combobox)
  - `accounting/TreasuryPage.tsx:270, 342*, 360*` (*خزائن/حسابات — Combobox)
  - `inventory/InventoryHubPage.tsx:337` + `StocktakesPage.tsx:404*`
  - `operations/ContactsPage.tsx:312, 429`
  - `operations/ExpensesPage.tsx:425*, 443*, 462, 519*, 554, 577` (*مورد/حساب مصروف/خزينة — Combobox)
  - `operations/InvoicesPage.tsx:555, 622, 1078*, 1094` (*خزينة — Combobox)
  - `operations/ItemsPage.tsx:1261*, 1319*, 1386, 1589, 2025, 2040, 2141` (*تصنيف/ضريبة/صنف مجمّع — Combobox)
  - `operations/PaymentsPage.tsx:305, 321, 338, 364, 389, 417*, 436*` (*عميل/مورد/فاتورة/خزينة — Combobox)
  - `purchasing/PurchaseBillsPage.tsx:458, 474, 489, 544*, 561*, 604` (*مورد/أمر شراء/صنف — Combobox)
  - `purchasing/PurchaseOrdersPage.tsx:429, 446, 462, 512*` (*مورد/صنف — Combobox)
  - `purchasing/PurchaseReturnsPage.tsx:356, 371, 385, 399, 419*, 454` (*مورد/فاتورة شراء — Combobox)
  - `ExcelHubPage.tsx:209`, `PosSetupPage.tsx:392*, 513, 542, 554, 571*, 584*`, `PrintTemplatesPage.tsx:655*, 790`, `ProfilePage.tsx:380`, `ReportsPage.tsx:240, 256`, `SupportPage.tsx:217, 233`
- **`apps/web` (5):** `CheckoutPageClient.tsx:357`, `LandingPageClient.tsx:1280, 1445, 1461`, `OnboardingPageClient.tsx:494`
- **الكلاسات الفيزيائية الخطرة (`pl-/pr-/ml-/mr-/left-/right-/text-left/text-right`):** **`0` مخالفات** عبر جميع التطبيقات وحزمة `@accounting/ui`.

---

## 5. تفاصيل المحور 4: مخطط الانتقال للدخول الموحد بالبريد فقط + استوديو CMS

### 5.1 مخطط الدخول الموحد بالبريد وكلمة المرور (بدون `?tenant=` أو كسر RLS)
- **واقع المخطط:** قيد البريد في `users` هو `UNIQUE(tenant_id, email)` (`2026_01_01_000003:31`) — أي يمكن لنفس البريد الانتماء لأكثر من شركة، وجدول `users` محمي بـ `FORCE RLS` مغلق (`accounting_app` لا يقرأ دون `app.current_tenant_id`).
- **الحل المعماري النظيف (دون إضعاف RLS أو كسر أي اختبار):**
  1. **قاعدة البيانات:** إضافة فهرس جزئي `idx_users_lower_email ON users (LOWER(email)) WHERE deleted_at IS NULL` + دالة PostgreSQL **`SECURITY DEFINER`** محدودة الصلاحية (`auth_resolve_tenants_by_email(p_email)`) ترجع **فقط `(tenant_id, user_id)`** دون كشف أي كلمات مرور أو بيانات شخصية، ومنح `EXECUTE` لـ `accounting_app`.
  2. **الباك-إند (إضافة نقطتين مركزيتين مع إبقاء `/api/v1/tenant/auth/login` كما هي 100%):**
     - `POST /api/v1/auth/unified-login` (بـ `throttle:auth-login` + فحص `Hash::check` ثابت الزمن ضد كشف الإيميلات): يتحقق من كلمة المرور داخل `TenantContext::runForTenant()` لكل شركة مطابقة؛ إن طابقت **شركة واحدة** يُصدر التوكن فوراً؛ إن طابقت **أكثر من شركة** يعيد `{ mode: 'select_workspace', selection_token (2 min SHA-256 in Redis), workspaces: [...] }`.
     - `POST /api/v1/auth/select-workspace`: يستهلك `selection_token` لمرة واحدة ويُصدر توكن الشركة المختارة.
  3. **الفرونت-إند (`apps/tenant` و`apps/pos`):**
     - عند الدخول على النطاق الفرعي أو بـ `?tenant=` يستمر المسار الحالي (يحفظ نجاح كل الاختبارات القائمة).
     - عند الدخول العام دون `?tenant=` تُخفى خانة «معرّف المنشأة» وتظهر فقط خانتا البريد وكلمة المرور (مع منتقي الشركات التلقائي عند تعدد الشركات، وإصلاح `pos/src/pages/LoginPage.tsx:207` لإخفاء المعرّف على النطاق الفرعي).

### 5.2 ما ينقص نظام CMS لرفع الوسائط والتحكم بالأقسام والمعاينة الحية
1. **البنية التحتية والباك-إند:** إضافة حجم تخزين عام `backend_public_storage:/var/www/html/storage/app/public` + `storage:link` (أو مسار `/api/v1/public/cms-media/{path}` بكاش `immutable` و`nosniff`)، نقطتا `POST/DELETE /super-admin/cms/media` بفلتر MIME صارم (`png,jpg,jpeg,webp,ico` بدون SVG خام)، وتوسيع `platform_settings_group_check` لـ `cms_layout` و`cms_sectors`، وإصلاح مسح `branding.meta.vat_number` و`cms_hero.highlights` في `CmsPage.tsx`.
2. **لوحة السوبر أدمن (`CmsPage.tsx`):** مكون سحب وإفلات للصور (شعار نهاري، شعار ليلي، Favicon، صورة الغلاف، صور القطاعات)، تبويب «إظهار وإخفاء الأقسام» بـ 7 `SwitchCard` (`hero, features, sectors, modules, pricing, faq, contact`)، وتبويب معاينة حية تفاعلية (سطح مكتب/جوال + عربي/إنجليزي + نهاري/ليلي).
3. **الموقع التسويقي (`apps/web`):** حفظ `meta` و`visibility` في `public-site.ts`، استهلاك `logo_dark_url` و`favicon_url` و`cms.modules` و`cms.features.items` وروابط التصفية الديناميكية في `SiteHeader.tsx` و`LandingPageClient.tsx`.

---

## 6. تفاصيل المحور 5: خريطة الـ God Files (أكبر 20 ملفاً من أصل 56 ملفاً > 500 سطر) وخطة التقسيم

| الترتيب | المسار | الأسطر | خطة التقسيم المعيارية المقترحة (Modularization Plan) |
| :---: | :--- | :---: | :--- |
| 1 | `frontend/apps/tenant/src/lib/api.ts` | **3,032** | تقسيمه إلى `src/lib/api/{client,types,auth,hub,accounting,operations,inventory,purchasing,pos,reports,print-excel,billing}.ts` مع ملف برميل `index.ts` يحافظ على نفس التصدير `tenantApi`. |
| 2 | `frontend/apps/tenant/src/pages/operations/ItemsPage.tsx` | **2,137** | فصلها إلى `pages/operations/items/{ItemsTable,ItemFormModal,VariantMatrixPanel,BundleComponentsPanel,BatchDrawer,ModifiersTab,CategoriesTab}.tsx`. |
| 3 | `frontend/apps/web/src/components/LandingPageClient.tsx` | **1,557** | فصلها إلى `components/landing/{HeroSection,BentoFeaturesSection,SectorShowcaseSection,ModulesSection,PricingSection,FaqSection,ContactQuoteSection,SiteFooter}.tsx`. |
| 4 | `frontend/apps/super-admin/src/pages/BillingInvoicesPage.tsx` | **1,327** | فصلها إلى `billing/{InvoiceCreateDialog,InvoicePreviewSheet,InvoiceBankReviewPanel,BillingAutomationDialog}.tsx`. |
| 5 | `frontend/apps/tenant/src/pages/operations/InvoicesPage.tsx` | **1,125** | فصلها إلى `invoices/{InvoiceEditorDialog,InvoicePreviewSheet,CreditNoteDialog,RecordPaymentDialog}.tsx`. |
| 6 | `frontend/apps/super-admin/src/pages/SubscriptionsPage.tsx` | **1,120** | فصلها إلى `subscriptions/{SubscriptionsTab,BankTransfersTab,PlanChangeRequestsTab,ApprovePlanChangeDialog}.tsx`. |
| 7 | `frontend/apps/super-admin/src/lib/api.ts` | **1,069** | تقسيمه إلى `src/lib/api/{client,types,platform,commerce,comms,profile}.ts` مع إعادة تصدير موحد. |
| 8 | `frontend/apps/pos/src/pages/PosTerminalPage.tsx` | **987** | فصلها إلى `terminal/{CatalogGrid,CartPanel,DiningTablesDrawer,HoldOrdersDialog,BarcodeScannerHook}.tsx`. |
| 9 | `frontend/apps/web/src/lib/public-site.ts` | **974** | فصل الثوابت الافتراضية `default-site-payload.ts` عن `api-client.ts` و`types.ts`. |
| 10 | `backend/routes/api.php` | **955** | تقسيمه إلى `routes/api/{public,super_admin,tenant_core,tenant_accounting,tenant_operations,tenant_inventory,tenant_purchasing,tenant_pos,tenant_reports_print}.php`. |
| 11 | `backend/database/seeders/DatabaseSeeder.php` | **935** | تقسيمه إلى `PlansAndCmsSeeder`, `DemoTenantsSeeder`, `DemoOperationsSeeder`, `DemoInventoryPurchasingSeeder`, `DemoPlatformCommerceSeeder`. |
| 12 | `frontend/apps/tenant/src/pages/SubscriptionBillingPage.tsx` | **925** | فصل `PlanChangeDialog.tsx`, `PlanChangeHistoryCard.tsx`, و`QuotaUsageGrid.tsx`. |
| 13 | `frontend/apps/tenant/src/pages/PrintTemplatesPage.tsx` | **916** | فصل `TemplateCanvas.tsx`, `BlockInspector.tsx`, و`TemplatePresets.ts`. |
| 14 | `backend/app/Services/Platform/PlatformBillingService.php` | **905** | استخراج `PlatformSubscriptionService` و`PlatformInvoiceBankReviewService` وإبقاء `PlatformBillingService` للفواتير والتفعيل الذري. |
| 15 | `backend/app/Services/Operations/InventoryService.php` | **901** | استخراج `InventoryAlertService` (رادار الصلاحية والمخزون المنخفض) و`BatchFefoAllocatorService`. |
| 16 | `frontend/apps/tenant/src/pages/purchasing/PurchaseBillsPage.tsx` | **882** | فصل `PurchaseBillFormDialog.tsx` و`PurchaseBillDetailSheet.tsx`. |
| 17 | `backend/app/Services/Reports/FinancialReportService.php` | **875** | تقسيمه إلى `IncomeStatementReport`, `BalanceSheetReport`, `CashFlowReport`, `VatReturnReport`, `BranchPosReport`. |
| 18 | `frontend/apps/tenant/src/pages/ChatPage.tsx` | **852** | فصل `ChannelSidebar.tsx`, `MessageBubble.tsx`, `MessageComposer.tsx`, و`NewChannelDialog.tsx`. |
| 19 | `frontend/apps/tenant/src/pages/accounting/JournalsPage.tsx` | **836** | فصل `JournalEntryDialog.tsx`, `JournalDetailSheet.tsx`, و`ReverseEntryDialog.tsx`. |
| 20 | `frontend/apps/tenant/src/pages/DashboardPage.tsx` | **831** | فصل `PosOnlyDashboardView.tsx` عن `ExecutiveDashboardView.tsx`. |

### تقييم قابلية الفهم لمطور جديد (`Developer Onboarding Score`: **6.0 / 10**)
- **نقاط القوة:** وجود `PROJECT_RULES.md`, `DESIGN_SYSTEM.md`, `ARCHITECTURE.md`, `LESSONS_LEARNED.md`, `DEMO_GUIDE.md`, و`DEPLOYMENT_HOSTINGER.md`.
- **الوثائق الناقصة اللازمة لرفع التقييم إلى 9.5/10:**
  1. **`docs/DEVELOPER_ONBOARDING.md`:** خريطة المجلدات الشاملة، ودورة حياة الطلب الكاملة (Caddy → Nginx → Middleware Priority → PostgreSQL `SET LOCAL` RLS → BranchScope → Service → Response).
  2. **`docs/DATABASE_ERD.md`:** خريطة الجداول الـ 68 وعلاقاتها (مركزية مقابل معزولة بـ RLS) وقائمة الـ 21 Trigger.
  3. **`docs/CONTRIBUTING_NEW_MODULE.md`:** قائمة فحص معيارية لإضافة أي وحدة جديدة دون كسر RLS أو `BranchScopeService` أو `TestCase.php` أو قواعد اللغة العربية.

---

## 7. خطة المراحل المقترحة للإغلاق الكامل (Phased Remediation Roadmap)

| المرحلة | الوسم المقترح | الأهداف والبنود المغلقة |
| :---: | :--- | :--- |
| **المرحلة 18** ✅ *(مكتملة)* | `v2.5-p0-launch-blockers` | **إغلاق جميع الـ P0 الأمنية والتشغيلية وحلقات التحديث:**<br>• إصلاح `docker-compose.prod.yml` (`--queue=mail,default`, `/api/v1` في `web` و`super-admin`, `API_INTERNAL_BASE_URL`, `VITE_BASE_DOMAIN` في `pos`, `log rotation`, `REVERB_HOST=reverb`, المسار النسبي `/api/v1` لـ `tenant`/`pos`, نسخ `public/` في `Dockerfile.web`, وتصحيح `backup/restore` ومنح `accounting_app`).<br>• إضافة `trustProxies` في `bootstrap/app.php` + `AppServiceProvider`، وضبط `queue.after_commit = true` و`SANCTUM_EXPIRATION=10080`، وإزالة `env()` المباشر من `SelfServeCheckoutService` وتصحيح `OnboardingPageClient` ليستخدم `res.handoff_url`.<br>• إغلاق ثغرات الدفع والـ Webhooks (`SandboxDriver` empty-secret، `CheckoutController::webhook`، منع Auto-Approve لوضع `live` في `AbstractCardGatewayDriver`، إصلاح `StripeDriver` `t=,v1=` مع رفض الإعادة >300s، تصحيح `industry_template` عند التأسيس، وEscape كامل لـ HTML والتحقق الصارم من `#RRGGBB` في `DocumentPrintController` و`PlatformInvoicePdfService`).<br>• إصلاح **حلقة التحديث اللانهائية في `PosAuthContext`** وتفريغ التطبيق/مسح التوكن في `TenantAuthContext` وعزل التبويبات (`sessionStorage`) وفك `direction` من Echo وحصر تعبئة الدخول التجريبي في `DEV`. |
| **المرحلة 19** | `v2.6-security-perf-refactor` | **التحصين الشامل، الأداء، الفهارس، وهيكلة الباك-إند:**<br>• إكمال تغطية `BranchScopeService` على المحاسبة وتصدير Excel والأصناف والعملاء وقنوات Reverb، وإغلاق ثغرات `Chatter`, `FileController::signedUrl`, `PosPinController`, `RoleController`, `UserController`, `ChatService @mention`, وباقات `is_public=false`.<br>• إصلاح منطق تغيير الباقات (`syncTenantWithSubscription`، مصالحة `feature_overrides`/`quota_overrides`، الترقية `monthly→yearly` لنفس الباقة، وفواتير القيمة `0`).<br>• ترحيل إضافة **الفهارس المركّبة الـ 24** على PostgreSQL + تحويل `VAT Return` و`Cash Flow` و`SuperAdmin Dashboard` و`PlatformInvoiceController` إلى SQL `GROUP BY/SUM` وإزالة N+1 من `/billing/overview` (`~90` ← `6` استعلامات) و`ChatController` و`PosSyncService` + إيقاف كتابة `GET /inventory/overview`.<br>• تقسيم `routes/api.php` و`DatabaseSeeder.php` و`PlatformBillingService` و`FinancialReportService` وتشديد تحميل/تصدير الملفات وإضافة `$hidden` للموديلات. |
| **المرحلة 20** | `v2.7-ui-polish-modular` | **إنقاذ التخطيط، توحيد الحقول الذكية، وتقسيم الحزم:**<br>• إصلاح `GridItem` (`colSpan` اختياري بلا كسر للشبكات)، وإصلاح تداخل `KpiCard` + `MiniSparkline`، وإصلاح `AppShell` (طي نظيف للسايدبار + Mobile Drawer تحت `768px` + `h-dvh` + إزالة السكرول المزدوج في `DataTable` و`ChatPage` + `min-h-10` في `TabsList`).<br>• توحيد الـ `10` نوافذ بـ `<DialogBody>`، استبدال الـ `17` `checkbox` بـ `Switch`/`SwitchCard`، استبدال الـ `87` `<select>` بـ `StyledSelect` أو `SmartCombobox` للـ 34 قائمة كيانات (بحث حي من الخادم بأسلوب Odoo)، وإغلاق تسرب `PrintTemplatesPage.tsx:894`.<br>• تفعيل `React.lazy`/`Suspense` و`manualChunks` وفصل `recharts` عن `apps/pos` (خفض الحزمة الأولية لـ `tenant` من `1.97 MB` إلى `< 450 KB`)، وتقسيم `apps/tenant/src/lib/api.ts` و`ItemsPage` و`InvoicesPage` وتوحيد التكرارات في `@accounting/shared` و`@accounting/ui`. |
| **المرحلة 21** | `v2.8-unified-auth-recovery` | **الدخول الموحد بالبريد فقط واسترداد الشركات المعلّقة والمنتهية:**<br>• تطبيق الدخول الموحد بالبريد وكلمة المرور فقط (`/api/v1/auth/unified-login` + `select-workspace` عبر دالة `SECURITY DEFINER` آمنة وفهرس `idx_users_lower_email`) في `apps/tenant` و`apps/pos` دون كسر أي اختبار.<br>• فتح مسار استرداد السداد الكامل للشركات `suspended` و`readonly` (السماح بـ `login`/`bootstrap`/`billing` مع قفل التنقل داخل واجهة الاسترداد حتى إتمام السداد، وإتاحة TLS في Caddy للشركات المعلّقة غير المحذوفة). |
| **المرحلة 22** | `v2.9-cms-media-studio` | **استوديو الوسائط والتحكم الكامل بالموقع التسويقي:**<br>• تخزين عام دائم + رفع بالسحب والإفلات لشعار نهاري/ليلي و`Favicon` وصور الغلاف والقطاعات، ومفاتيح إظهار/إخفاء الأقسام السبعة، وإصلاح مسح `vat_number` و`highlights`، وربط `cms.modules` و`cms.features.items`، وإضافة المعاينة الحية التفاعلية في `CmsPage.tsx`، مع كتابة وثائق `DEVELOPER_ONBOARDING.md` و`DATABASE_ERD.md` و`CONTRIBUTING_NEW_MODULE.md`. |
| **المرحلة 23** | `v3.0-live-payments-ga` | **تكامل بوابات الدفع الحقيقية (`Moyasar`, `Tap`, `Stripe`, `PayTabs`) وإطلاق النسخة الثالثة للإنتاج:**<br>• ربط `verifyCallback` والتحقق الفعلي عبر API المزودين لوضع `live` + Webhooks حقيقية موقّعة مع إعادة إرسال `OnboardingReadyMail` ومطابقة المبلغ والعملة، وتجربة إطلاق حية كاملة على Hostinger KVM 4. |
