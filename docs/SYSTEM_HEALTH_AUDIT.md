# تقرير الفحص والتدقيق الشامل لصحة النظام (Deep System Health & Readiness Audit)

> **تاريخ التدقيق:** 2026-12-28 | **الإصدار المفحوص:** `v2.4-billing-automation-audit` (`8f31757`) | **آخر تحديث إغلاق:** `v2.7-ui-polish-modular` (المرحلة 18: إغلاق `10` بنود `P0` + `5` بنود `P1` · المرحلة 19: إغلاق `14` بنداً `P1` + `6` بنود `P2` + `33` فهرساً مركّباً + تفكيك أكبر 5 ملفات بالباك-إند · المرحلة 20: إغلاق `3` بنود `P0` + `4` بنود `P1` + `6` بنود `P2`، صفر `<select>`/`checkbox`/نوافذ ناقصة، تقليص حزمة `tenant` بنسبة `87%` إلى `252.8 KB`، إزالة `recharts` كلياً من `apps/pos`، وتفكيك `api.ts`/`ItemsPage`/`InvoicesPage`)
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
| **P0-11** ✅ *(مغلق في `v2.7`)* | UI/UX / الشبكة | `frontend/packages/ui/src/components/layout/Grid.tsx` | `GridItem` كان يفرض `colSpan = 12` افتراضياً مما يكسر الشبكات بنمط `cols={1} smCols={2} lgCols={4}`. | **مغلق:** جعل `colSpan` اختيارياً بحيث يأخذ `<GridItem>` عموداً واحداً تلقائياً، مما أعاد التوازن الأفقي لجميع الشبكات الـ 8 (موثق باختبار Vitest). |
| **P0-12** ✅ *(مغلق في `v2.7`)* | UI/UX / البطاقات | `frontend/packages/ui/src/components/layout/KpiCard.tsx` | حقل القيمة كان يفرض `whitespace-nowrap` دون `overflow-hidden` وبجواره `MiniSparkline` بـ `overflow-visible`. | **مغلق:** دعم `valueType="numeric" | "text"` مع اكتشاف تلقائي و`line-clamp-2 break-words` وعزل `MiniSparkline` داخل حاوية `overflow-hidden` وإزالة الحاوية السفلية الفارغة. |
| **P0-13** ✅ *(مغلق في `v2.7`)* | UI/UX / التخطيط | `frontend/packages/ui/src/components/layout/AppShell.tsx` · `TenantLayout.tsx` · `SuperAdminLayout.tsx` | طي السايدبار لم يمرر `isCollapsed` وغياب التنقل على الجوال `< 768px`. | **مغلق:** تمرير `isCollapsed` عبر Render-Prop و`useAppShell` مع `overflow-x-hidden` وشريط أيقونات وتلميحات، وإضافة درج تنقل متجاوب للجوال (`mobile-menu-trigger`) و`h-dvh`. |
| **P0-14** ✅ *(مغلق في `v2.5`)* | الأمان / PDF | `backend/app/Http/Controllers/Api/V1/Tenant/Print/DocumentPrintController.php:273-378` (و`PlatformInvoicePdfService.php:27-33,189-195`) | إدراج متغيرات نصية من قاعدة البيانات (`$supplierName`, `$branchName`, `$supplierVat`, `$brandColor`) دون `htmlspecialchars()` داخل HTML مُرسَل إلى Gotenberg 8 Chromium. | **مغلق:** ترميز جميع المتغيرات بـ `e()`/`htmlspecialchars()` والتحقق الصارم من `#RRGGBB` مع `#0F766E` كبديل آمن. |

---

### ثانياً: المشاكل المهمة — **`P1` (ثغرات صلاحيات/نطاق فروع، أخطاء منطق أعمال، أداء ثقيل، وجاهزية إنتاج — 23 بنداً)**

| الرقم | المحور | الملف والأسطر الدقيقة | الوصف الدقيق والسبب الجذري | الأثر الفعلي |
| :---: | :--- | :--- | :--- | :--- |
| **P1-01** ✅ *(مغلق في `v2.6`)* | الأمان / الفروع | `JournalEntryController.php`, `AccountingOverviewController.php`, `AccountController.php`, `AccountingMetricsService.php`, `CostCenterController.php`, `TreasuryController.php`, `ExcelController.php`, `ItemController.php`, `ContactController.php`, `ContactLedgerService.php`, `PosOrderController.php`, `PosRegisterController.php`, `routes/channels.php` | غياب تطبيق `BranchScopeService` على القيود اليدوية وميزان المراجعة ودفتر الأستاذ ومراكز التكلفة والخزائن وتصدير Excel وكشوف العملاء/الموردين ومخزون الأصناف وقنوات بث KDS/الطاولات في Reverb. | **مغلق:** تطبيق `BranchScopeService` عبر جميع المتحكمات والخدمات وقنوات Reverb KDS/الطاولات وإصلاح `BroadcastingAuthController` (منع recursion مع Reverb). |
| **P1-02** ✅ *(مغلق في `v2.6`)* | الأمان / RBAC | `ChatterController.php`, `FileController.php`, `routes/api/tenant_core.php` | غياب فحص الصلاحية و`BranchScopeService` على `/chatter/{entityType}/{entityId}` و`/files/{file}/signed-url`، وغياب فلتر `tenant_id` في ORM على `SupportTicket` في `ChatterController.php:112`. | **مغلق:** فرض خريطة صلاحيات RBAC ونطاق الفروع لكل كيان في `ChatterController` (مع `tenant_id` صريح لـ `SupportTicket`) والتحقق من ملكية/صلاحية الملفات في `FileController`. |
| **P1-03** ✅ *(مغلق في `v2.6`)* | الأمان / POS PIN | `PosPinController.php`, `PosPinService.php`, `PosOrderService.php`, `PosCashMovementService.php` | `POST /pos/pin/set` يقبل `user_id` عشوائياً بصلاحية `pos.override` فقط دون فحص `users.manage`؛ و`verifyManagerPin()` يفحص جميع المستخدمين دون تقييد الفرع. | **مغلق:** اشتراط `users.manage` لتعيين PIN لمستخدم آخر ومنع غير المالك من تعديل PIN المالك، وتقييد `verifyManagerPin` بنطاق الفرع النشط. |
| **P1-04** ✅ *(مغلق في `v2.6`)* | الأمان / الصلاحيات | `RoleController.php`, `UserController.php`, `routes/api/tenant_core.php`, `ExcelController.php` | 1) تصعيد صلاحيات في `roles.manage`؛ 2) تعيين/تعديل دور `owner` أو حذف آخر مالك نشط؛ 3) فواتير المنصة والترقية/الدفع بدون فصل `view`/`manage`؛ 4) استيراد Excel بدون صلاحية الجدول المستهدف. | **مغلق:** منع تصعيد الصلاحيات في `RoleController`، حماية دور `owner` وآخر مالك نشط في `UserController`، فصل `billing/*` بين `company.settings.view` و`manage`، وربط استيراد Excel بصلاحية كل كيان. |
| **P1-05** ✅ *(مغلق في `v2.6`)* | الأمان / الشات | `backend/app/Services/TenantHub/ChatService.php` | إشعارات الإشارة `@email` ترسل نص الرسالة الكامل لأي مستخدم في الشركة دون التأكد من عضويته في القناة الخاصة (`ChatChannelMember`). | **مغلق:** حصر مستلمي إشعارات `@mention` في أعضاء `ChatChannelMember` الفعليين فقط. |
| **P1-06** ✅ *(مغلق في `v2.6`)* | الأمان / الدفع | `SelfServeCheckoutService.php`, `PlanChangeRequestService.php` | 1) تصادم `idempotency_key` عالمياً؛ 2) إعادة توليد `onboarding_token` لجلسة `paid`؛ 3) السماح بالباقات المخفية `is_public = false`؛ 4) توقيع Stripe وReplay (أغلق في v2.5). | **مغلق:** إرجاع `409 Conflict` عند تضارب `idempotency_key`، منع إعادة توليد التوكن بعد الدفع، ورفض الباقات المخفية (`is_public = false`) بـ `422` في الدفع العام وتغيير الباقة. |
| **P1-07** ✅ *(مغلق في `v2.5`)* | التدفق 2 / البذر | `OnboardingPageClient.tsx:55-88`, `CheckoutController.php:203-204`, `AccountingBootstrapService.php:45-47`, `ChartOfAccountsTemplateService.php:13-17` | التسجيل الذاتي يرسل `industry_template` بقيم `services`/`retail`/`fnb` بينما المحرك يتوقع `services_startup`/`retail_pos`/`fnb_restaurant` فيسقط دائماً إلى `services_startup`. | **مغلق:** توحيد الربط إلى `services_startup`/`retail_pos`/`fnb_restaurant` في الواجهة والتحقق و`AccountingBootstrapService::normalizeTemplate()`. |
| **P1-08** ✅ *(مغلق في `v2.6`)* | التدفق 3 / الباقات | `PlatformBillingService.php`, `PlatformSubscriptionService.php`, `PlanChangeRequestService.php` | 1) عكس دمج الميزات في `syncTenantWithSubscription`؛ 2) عدم مصالحة `feature_overrides`/`quota_overrides`؛ 3) كسر تحويل `monthly → yearly` لنفس الباقة؛ 4) فواتير القيمة `0`. | **مغلق:** اعتماد ميزات الباقة كمصدر حقيقة، مصالحة القيود التقييدية و`deployment_preset` عند الترقية مع حفظ التخصيصات الإضافية، تصحيح `monthly→yearly` كترقية ذاتية، والإتمام التلقائي لفواتير `0` مع `preserveExpiry` عند التخفيض. |
| **P1-09** ✅ *(مغلق في `v2.5`)* | التدفق 1 / الدخول | `frontend/apps/tenant/src/pages/LoginPage.tsx:31-37, 65`, `apps/super-admin/src/pages/LoginPage.tsx:26`, `HandoffLoginPage.tsx:88-90` | تثبيت بيانات دخول تجريبية في `useState` بدون حراسة `DEV`؛ وتعارض `?tenant=slugB` مع النطاق الفرعي المقفول؛ وفقدان `?tenant=` عند انتهاء رمز `handoff`. | **مغلق:** حصر التعبئة المسبقة بـ `import.meta.env.DEV` وقفل `slug` عند النطاق الفرعي وحفظ `?tenant=` في رابط الرجوع من `HandoffLoginPage`. |
| **P1-10** | التدفق 5 / CMS | `CmsPage.tsx:120-209, 379-386`, `LandingPageClient.tsx:469, 664-875, 1600-1607`, `public-site.ts:744-775` | حفظ الـ CMS يمسح `branding.meta.vat_number` (المطلوب لـ ZATCA فواتير المنصة!) ويمسح `cms_hero.highlights`؛ والموقع يتجاهل `cms.modules` و`cms.features.items` ويسقط `meta`؛ ولا يوجد رفع وسائط أو إظهار/إخفاء أقسام أو معاينة حية. | فقدان الرقم الضريبي للمنصة عند أي تعديل في الـ CMS وانفصال جزئي بين لوحة السوبر أدمن والموقع. |
| **P1-11** ✅ *(مغلق في `v2.6`)* | الأداء / الباك-إند | `VatReturnReport.php`, `CashFlowReport.php`, `BranchPosReport.php`, `PosDashboardController.php` | جلب صفوف 5 جداول كاملة إلى ذاكرة PHP في `getVatReturnReport()` وكل سطور النقدية في `getCashFlowStatement()` دون SQL `GROUP BY`، مع استخدام `whereRaw('DATE(...)')`. | **مغلق:** تحويل الإقرار الضريبي والتدفقات النقدية بالكامل إلى SQL `SUM()`/`GROUP BY` مع نطاقات زمنية قابلة للفهرسة (`>= ? AND < ?`). |
| **P1-12** ✅ *(مغلق في `v2.6`)* | الأداء / N+1 | `Tenant/BillingInvoiceController.php`, `PlanChangeRequestService.php` | `overview()` كانت تنفذ ~90 استعلام SQL عبر إعادة استدعاء `summary()` و`platform_subscriptions` مرتين لكل باقة. | **مغلق:** حساب `quotas` و`subscription` و`config` مرة واحدة وتمريرها لـ `evaluatePlanChange` مع `subscriptionResolved: true` وربط `tenant` المسبق (انخفاض مُقاس من `~90` إلى `18` استعلاماً فقط). |
| **P1-13** ✅ *(مغلق في `v2.6`)* | الأداء / السوبر أدمن | `SuperAdmin/DashboardController.php`, `SuperAdmin/PlatformInvoiceController.php`, `SuperAdmin/SubscriptionController.php` | جلب جميع الفواتير والاشتراكات إلى ذاكرة PHP لحساب المجاميع وغياب الترقيم عن `SubscriptionController::index()`. | **مغلق:** تحويل مؤشرات لوحة السوبر أدمن والفواتير إلى SQL `SUM()`/`GROUP BY` وتفعيل الترقيم `ApiPaginator` في `SubscriptionController::index()`. |
| **P1-14** ✅ *(مغلق في `v2.6`)* | الأداء / المخزون | `InventoryOverviewController.php`, `InventoryAlertService.php` | غياب الترقيم في `branchStocks`/`listBatches`، وتنفيذ استعلام كتابة `UPDATE item_batches` داخل `GET /inventory/overview`، وتسلسل التشغيلات دون سقف. | **مغلق:** تفعيل `ApiPaginator`، إزالة `UPDATE` بالكامل من `GET /inventory/overview` (`0` كتابات)، فلترة SQL بأفق زمني وسقف `100` عنصر مع كائنات مدمجة. |
| **P1-15** ✅ *(مغلق في `v2.7`)* | الأداء / الفرونت-إند | `TenantAuthContext.tsx` + `ReportsPage.tsx` + `31` صفحة في `tenant` و`super-admin` | إدراج `isAr` في `useCallback`/`useEffect`، جلب التقارير الـ 5 دفعة واحدة، ومسح كامل الكاش عند تبديل الفرع. | **مغلق:** إزالة `isAr` من 31+ دالة جلب عبر `isArRef` (`0` طلبات عند تبديل اللغة)، تفعيل التحميل الكسول لتبويبات `ReportsPage`، وتحديد إبطال الكاش بالمسارات المرتبطة بالفرع فقط (`invalidateBranchScopedTenantApiCache`). |
| **P1-16** ✅ *(مغلق في `v2.7`)* | الأداء / الحزم | `packages/ui/{vite.config.ts,package.json,src/charts.ts}` · `apps/{tenant,super-admin,pos}/{src/App.tsx,vite.config.ts}` | غياب `React.lazy` و`manualChunks` وتضمين `recharts` داخل `packages/ui/dist/index.js` و`apps/pos`. | **مغلق:** فصل `@accounting/ui/charts` وتصدير `external` + `sideEffects: ["*.css"]` (تراجع `packages/ui/dist/index.js` من `1,334 KB` ← **`116 KB`**)، وتفعيل `React.lazy` و`manualChunks` (تراجع حزمة دخول `tenant` من `1,972 KB` ← **`252.8 KB`**، و`0` أثر لـ `recharts` في `apps/pos`). |
| **P1-17** ✅ *(مغلق في `v2.7`)* | UI/UX / التمرير | `AppShell.tsx`, `DataTable.tsx`, `ChatPage.tsx`, `Tabs.tsx`, `ReportsPage.tsx` | سكرول مزدوج في `DataTable` و`h-screen` وارتفاع ثابت في `ChatPage` و`TabsList`. | **مغلق:** إزالة `max-h-[540px]` من `DataTable`، استخدام `h-dvh`، ضبط `ChatPage` على `h-[calc(100dvh-9.5rem)] min-h-[520px]`، و`min-h-10 flex-wrap` في `TabsList` مع جدول مالي أنيق في `ReportsPage`. |
| **P1-18** ✅ *(مغلق في `v2.7`)* | UI/UX / الحقول | جميع التطبيقات الأربعة (`apps/{tenant,super-admin,pos,web}`) + `@accounting/ui` | وجود `87` `<select>` خام و`17` `checkbox` خام و`10` نوافذ بدون `<DialogBody>` وغياب `SmartCombobox`. | **مغلق 100%:** بناء `SmartCombobox` (بحث محلي وخادم بـ `debounce 250ms` + لوحة مفاتيح + إنشاء سريع) و`FilterBar`، واستبدال كامل العناصر لتصبح النتيجة الموثقة آلياً: **`0` `<select>` خام، `0` `checkbox` خام، و`0` نوافذ ناقصة `<DialogBody>`**. |
| **P1-19** ✅ *(مغلق في `v2.5`)* | DevOps / Docker | `docker/frontend/Dockerfile.web:51-53` | بناء Next.js standalone لا ينسخ مجلد `/app/apps/web/public` إلى الحاوية النهائية. | **مغلق:** إضافة `COPY --from=builder --chown=nextjs:nodejs /app/apps/web/public ./apps/web/public`. |
| **P1-20** ✅ *(مغلق في `v2.5`)* | DevOps / النسخ والاعتمادية | `docker/scripts/backup-postgres.sh:34-49`, `docker/scripts/restore-postgres.sh:85-92`, `backend/config/queue.php:76`, `backend/config/sanctum.php:25` | 1) لا يوجد نسخ احتياطي لمجلد الملفات الخاصة `backend_private_storage`؛ 2) `pg_restore --no-privileges` يسقط صلاحيات `accounting_app` بعد الاستعادة؛ 3) `queue.redis.after_commit => false` يهدد بمهام شبحية؛ 4) توكنات Sanctum بلا تاريخ انتهاء (`expiration = null`). | **مغلق:** نسخ مشفّر لـ `backend_private_storage` + إعادة منح صلاحيات `accounting_app` بعد `pg_restore` + `after_commit => true` + `SANCTUM_EXPIRATION=10080`. |
| **P1-21** ✅ *(جزئي في `v2.5`)* | DevOps / التشغيل | `docker/docker-compose.prod.yml:11-337`, `backend/.env.production.example:81-87`, `docker/scripts/deploy.sh:57-61` | 1) غياب `log rotation` (`max-size`/`max-file`) على جميع الـ 12 حاوية؛ 2) `REVERB_HOST=ws.example.com:443` في الباك-إند يسبب Hairpin NAT بدل `reverb:8080` الداخلي؛ 3) عدم حفظ `optimize` بعد إعادة بناء الحاويات وغياب `storage/app/public` و`storage:link`. | **مغلق (1 و2):** تفعيل `json-file` log rotation (`20m`×`5`) على الحاويات الـ 12 وضبط `REVERB_HOST=reverb:8080` داخلياً (البند 3 مُجدول مع وسائط CMS بالمرحلة 22). |
| **P1-22** ✅ *(مغلق في `v2.6`)* | قاعدة البيانات / الفهارس | `backend/database/migrations/2026_01_14_000001_add_performance_composite_indexes.php` | غياب الفهارس المركّبة (`Composite Indexes`) الحرجة على الجداول التشغيلية الـ 16 + `users(LOWER(email))`. | **مغلق:** إضافة **33 فهرساً مركّباً وتعبيرياً وجزئياً** على PostgreSQL وتوثيقها باختبار `pg_indexes` آلي. |
| **P1-23** ✅ *(مغلق في `v2.5`)* | DevOps / CORS | `docker/docker-compose.prod.yml:295,320`, `backend/config/cors.php:37-43` | تطبيقات `tenant` و`pos` مبرمجة على `https://api.${BASE_DOMAIN}` مما يكسر CORS للشركات ذات النطاق المخصص (`custom_domain`) رغم أن Caddy يمرر `/api/*` أصلاً على نفس النطاق. | **مغلق:** استخدام المسار النسبي نفس-النطاق (`/`) كافتراضي لـ `VITE_API_BASE_URL` في بناء الإنتاج لـ `tenant` و`pos` خلف Caddy. |

---

### ثالثاً: مشاكل الصيانة والتحسين — **`P2` (توحيد الكود، تنظيف، وحوكمة أمنية إضافية — 11 بنداً)**

| الرقم | المحور | الملف والأسطر الدقيقة | الوصف الدقيق |
| :---: | :--- | :--- | :--- |
| **P2-01** ✅ *(مغلق في `v2.6`)* | الأمان / الملفات | `SuperAdmin/PlatformInvoiceController.php`, `SubscriptionController.php`, `Tenant/FileController.php`, `ExcelImportService.php`, `ExcelExportService.php`, `SettingsController.php`, `PrintTemplateController.php` | **مغلق:** تعقيم أسماء الملفات في `Content-Disposition`، فرض `attachment` لـ PDF، تفعيل `setReadDataOnly(true)` عند استيراد Excel، تحييد حقن الصيغ (`sanitizeFormulaCell`) عند التصدير، وفحص MIME صورة للشعار والختم والتوقيع. |
| **P2-02** ✅ *(مغلق في `v2.6`)* | الأمان / الكشف | `BillingInvoiceController.php`, `Tenant/SupportTicketController.php`, `HealthController.php`, `routes/api/public.php`, `CaddyTlsAskController.php`, `TenantFile.php`, `PlatformInvoice.php` | **مغلق:** إخفاء `bank_receipt_path`/`payment_idempotency_key`/`disk`/`admin_notes`، التحقق من UUID (`404`) في تذاكر الشركة، إضافة `throttle` لـ `check-slug` و`webhooks`، إخفاء رسائل الاستثناء الخام في `/health`، وإضافة `CADDY_ASK_SECRET` اختياري لـ `/internal/caddy/ask`. |
| **P2-03** ✅ *(مغلق في `v2.6`)* | الأمان / Mass Assignment | `PlatformInvoice.php`, `PlanChangeRequest.php` | **مغلق:** تقليص `$fillable` وإخفاء الحقول الداخلية الحساسة مع الحفاظ على التوافق الكامل مع عمليات `forceFill` المعتمدة بالخدمات. |
| **P2-04** ✅ *(مغلق بالكامل في `v2.6` + `v2.7`)* | الأداء / متفرقات | الباك-إند (`ChatController`, `PosSyncService`, `ContactLedgerService`, `AccountingMetricsService`, `ExcelExportService`) + الفرونت-إند (`query-cache.ts` عدّاد جيل آمن + `KdsPage.tsx` إيقاف polling عند اتصال Reverb) | **مغلق بالكامل:** إزالة N+1 وسقوف التصدير في الباك-إند + حماية `query-cache.ts` بعدّاد أجيال + إيقاف الاستعلام الدوري في `KdsPage` أثناء اتصال Reverb WebSocket الحي. |
| **P2-05** ✅ *(مغلق في `v2.6`)* | التدفق 2 & 3 | `SelfServeCheckoutService.php`, `PlatformBillingService.php` | **مغلق:** فحص `expires_at` على الجلسات بحالة `failed`، وإلغاء `PlanChangeRequest` المفتوح تلقائياً عند `voidInvoice`. |
| **P2-06** ✅ *(مغلق في `v2.7`)* | اللغة العربية | `frontend/apps/tenant/src/pages/PrintTemplatesPage.tsx`, `ChatPage.tsx` | **مغلق:** استبدال `إظهار رمز ZATCA QR` بـ `إظهار رمز الاستجابة الضريبي` وتعريب مفاتيح الترويسة ومثال الشات مع اختبار Vitest يضمن `0` تسرب. |
| **P2-07** ✅ *(مغلق في `v2.7`)* | UI/UX / تفاصيل | `PageHeader.tsx`, `KpiCard.tsx`, `SuperAdminLayout.tsx`, `MotionPrimitives.tsx`, `apps/web/src/app/globals.css` | **مغلق:** إزالة `mb-6` المزدوج من `PageHeader`، وإزالة الحاوية السفلية الفارغة من `KpiCard`، وإصلاح `<nav>` المتداخل في `SuperAdminLayout`، وتخفيف `AnimatedCard` hover، وتنظيف 100 سطر مكرر من `apps/web/src/app/globals.css`. |
| **P2-08** ✅ *(مغلق للملفات المستهدفة في `v2.6` + `v2.7`)* | الصيانة / God Files | الباك-إند (`routes/api.php`, `DatabaseSeeder`, `FinancialReportService`, `PlatformBillingService`, `InventoryService`) + الفرونت-إند (`tenant/api.ts` 1 سطر + 13 ملفاً، `super-admin/api.ts` 1 سطر + 7 ملفات، `ItemsPage.tsx` 595 سطراً + 5 ملفات، `InvoicesPage.tsx` 375 سطراً + 4 ملفات) | **مغلق:** تقسيم أكبر 5 ملفات باك-إند وأكبر 4 ملفات فرونت-إند مع توافق 100% عبر ملفات إعادة التصدير (Barrels). |
| **P2-09** ✅ *(مغلق للمساعدات المشتركة في `v2.7`)* | الصيانة / التكرار | `packages/shared/src/utils.ts` + جميع التطبيقات الأربعة | **مغلق:** توحيد `asGccCurrency()` و`RESERVED_SUBDOMAINS` و`formatLocalIsoDate()` في `@accounting/shared` وإزالة جميع حالات `toISOString().slice(0,10)` ذات خلل توقيت UTC (`0` متبقية). |
| **P2-10** ✅ *(مغلق في `v2.7`)* | الصيانة / كود ميت | `TenantAuthContext.tsx`, `super-admin/AuthContext.tsx`, `tenant/api/client.ts`, `super-admin/api/client.ts` | **مغلق:** إزالة `toggleWorkspaceMode`, `refreshAdmin`, `invalidateTenantApiCache`, `invalidateSuperAdminApiCache` والفروع الميتة. |
| **P2-11** ✅ *(مغلق في `v2.6`)* | DevOps / إعدادات | `config/services.php`, `HealthController.php`, `routes/console.php` | **مغلق:** فصل مهلة فحص صحة Gotenberg إلى `3s` عن مهلة التوليد `30s`، وإضافة التنظيف اليومي المجدول لـ `sanctum:prune-expired --hours=24` و`tenant_handoff_tokens` و`checkout_sessions` المنتهية. |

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
| **المرحلة 19** ✅ *(مكتملة)* | `v2.6-security-perf-refactor` | **التحصين الشامل، الأداء، الفهارس، وهيكلة الباك-إند:**<br>• إكمال تغطية `BranchScopeService` على المحاسبة وتصدير Excel والأصناف والعملاء وقنوات Reverb (مع إصلاح `BroadcastingAuthController`)، وإغلاق ثغرات `Chatter`, `FileController`, `PosPinController`, `RoleController`, `UserController`, `ChatService @mention`, فصل صلاحيات `billing/*`، ورفض باقات `is_public=false`.<br>• إصلاح منطق تغيير الباقات (`syncTenantWithSubscription`، مصالحة `feature_overrides`/`quota_overrides` و`deployment_preset`، الترقية `monthly→yearly` لنفس الباقة، فواتير القيمة `0` مع `preserveExpiry`، وتعاقب `voidInvoice`).<br>• ترحيل إضافة **33 فهرساً مركّباً وتعبيرياً وجزئياً** على PostgreSQL + تحويل `VAT Return` و`Cash Flow` و`SuperAdmin Dashboard` و`PlatformInvoiceController` إلى SQL `GROUP BY/SUM` وإزالة N+1 من `/billing/overview` (`~90` ← `18` استعلاماً مُقاساً) و`ChatController` و`PosSyncService` + جعل `GET /inventory/overview` قراءةً فقط (`0` كتابات `UPDATE`) وترقيم `subscriptions`/`branch-stocks`/`batches`.<br>• تقسيم أكبر 5 ملفات بالباك-إند (`routes/api.php`, `DatabaseSeeder.php`, `PlatformBillingService`, `InventoryService`, `FinancialReportService`) + تشديد الملفات والـ Excel والنماذج وجدولة التنظيف اليومي. |
| **المرحلة 20** ✅ *(مكتملة)* | `v2.7-ui-polish-modular` | **إنقاذ التخطيط، توحيد الحقول الذكية، وتقسيم الحزم:**<br>• إصلاح `GridItem` (`colSpan` اختياري بلا كسر للشبكات)، وإصلاح تداخل `KpiCard` + `MiniSparkline`، وإصلاح `AppShell` (طي نظيف للسايدبار + Mobile Drawer تحت `768px` + `h-dvh` + إزالة السكرول المزدوج في `DataTable` و`ChatPage` + `min-h-10` في `TabsList`).<br>• توحيد الـ `10` نوافذ بـ `<DialogBody>`، استبدال الـ `17` `checkbox` بـ `Switch`/`SwitchCard`، استبدال الـ `87` `<select>` بـ `StyledSelect` أو `SmartCombobox` (بحث محلي وخادم بـ `debounce 250ms` بأسلوب Odoo) → **`0` خام عبر كل التطبيقات الأربعة**، وإغلاق تسرب `PrintTemplatesPage.tsx`.<br>• تفعيل `React.lazy`/`Suspense` و`manualChunks` وفصل `@accounting/ui/charts` وإزالة `recharts` كلياً من `apps/pos` (`0` أثر) وخفض حزمة دخول `tenant` من `1,972 KB` إلى **`252.8 KB`** (`-87%`) وحزمة `@accounting/ui` من `1,334 KB` إلى **`116 KB`**، وإيقاف عاصفة إعادة الجلب عند تبديل اللغة في `31+` صفحة، وتقسيم `tenant/api.ts` و`super-admin/api.ts` و`ItemsPage` و`InvoicesPage` وتوحيد `asGccCurrency`/`RESERVED_SUBDOMAINS`/`formatLocalIsoDate` في `@accounting/shared`. |
| **المرحلة 21** | `v2.8-unified-auth-recovery` | **الدخول الموحد بالبريد فقط واسترداد الشركات المعلّقة والمنتهية:**<br>• تطبيق الدخول الموحد بالبريد وكلمة المرور فقط (`/api/v1/auth/unified-login` + `select-workspace` عبر دالة `SECURITY DEFINER` آمنة وفهرس `idx_users_lower_email`) في `apps/tenant` و`apps/pos` دون كسر أي اختبار.<br>• فتح مسار استرداد السداد الكامل للشركات `suspended` و`readonly` (السماح بـ `login`/`bootstrap`/`billing` مع قفل التنقل داخل واجهة الاسترداد حتى إتمام السداد، وإتاحة TLS في Caddy للشركات المعلّقة غير المحذوفة). |
| **المرحلة 22** | `v2.9-cms-media-studio` | **استوديو الوسائط والتحكم الكامل بالموقع التسويقي:**<br>• تخزين عام دائم + رفع بالسحب والإفلات لشعار نهاري/ليلي و`Favicon` وصور الغلاف والقطاعات، ومفاتيح إظهار/إخفاء الأقسام السبعة، وإصلاح مسح `vat_number` و`highlights`، وربط `cms.modules` و`cms.features.items`، وإضافة المعاينة الحية التفاعلية في `CmsPage.tsx`، مع كتابة وثائق `DEVELOPER_ONBOARDING.md` و`DATABASE_ERD.md` و`CONTRIBUTING_NEW_MODULE.md`. |
| **المرحلة 23** | `v3.0-live-payments-ga` | **تكامل بوابات الدفع الحقيقية (`Moyasar`, `Tap`, `Stripe`, `PayTabs`) وإطلاق النسخة الثالثة للإنتاج:**<br>• ربط `verifyCallback` والتحقق الفعلي عبر API المزودين لوضع `live` + Webhooks حقيقية موقّعة مع إعادة إرسال `OnboardingReadyMail` ومطابقة المبلغ والعملة، وتجربة إطلاق حية كاملة على Hostinger KVM 4. |
