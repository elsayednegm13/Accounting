# تقرير بوابة الفحص والتجريب الشامل ما قبل الإطلاق (Pre-Launch QA & Co-Existence Release Report)

> **الإصدار المفحوص:** `v2.11-prelaunch-qa-audit` (المرحلة 24) | **التاريخ:** 2026-12-30
> **النطاق الإنتاجي:** `store-accura.com` (`Accura Store` / `أكيورا ستور`)
> **السيرفر المستهدف:** Hostinger KVM (`191.45.2.5` · `Ubuntu 24.04 LTS` · `15 GB RAM` · `142 GB` متاحة) بالتعايش المعزول بجانب `/opt/store-message` و`sm_caddy`
> **القرار التنفيذي:** **✅ جاهز للنشر الإنتاجي (GO FOR LAUNCH — 100% PASS عبر جميع البوابات)**

---

## 1. ملخص نتائج بوابات الاختبار وعدم التراجع (Zero-Regression Gates)

| البوابة | الأداة / الأمر | النتيجة الفعلية | الحالة |
| :--- | :--- | :--- | :---: |
| **اختبارات الباك-إند الكاملة** | `php artisan test` (Pest PHP) | **109 / 109 ناجح** (`2,053 assertions`، `0` فشل — بما فيها `Phase24PrelaunchReleaseGateTest` و`PlatformSecurityAndStructuralAuditTest` و`ProductionSecurityAndE2ETest`) | ✅ PASS |
| **التدقيق الأمني والتركيبي** | `PlatformSecurityAndStructuralAuditTest` | **`63/63`** جدول شركة بـ `ENABLE + FORCE ROW LEVEL SECURITY`، **`0`** أعمدة `FLOAT`، **`21`** Trigger حماية، `0` تسرب أسرار | ✅ PASS |
| **كاش Laravel الإنتاجي** | `config:cache` + `route:cache` + `optimize:clear` | `exit 0` (تم التفريغ نظيفاً بعد التحقق) | ✅ PASS |
| **فحص أنواع TypeScript** | `pnpm -r typecheck` | **6 / 6** حزم وتطبيقات (`0` أخطاء) | ✅ PASS |
| **اختبارات الفرونت-إند الكاملة** | `pnpm -r test` (Vitest) | **116 / 116 ناجح (36 ملف اختبار):** `15` shared · `19` ui · `12` web · `15` super-admin · `47` tenant · `8` pos | ✅ PASS |
| **البناء الإنتاجي الكامل** | `pnpm -r build` | **6 / 6** حزم وتطبيقات، مع توليد `ƒ /robots.txt` و`ƒ /sitemap.xml` في Next.js 15 | ✅ PASS |

---

## 2. نتائج فحص الهوية الديناميكية، `CaddyTlsAskController`، التصميم، الـ SEO، والأداء

### 2.1 الأمان والهوية الديناميكية و`CaddyTlsAskController`
- **الهوية العامة بدون تسرب (`GET /api/v1/public/branding` و`/api/v1/public/site`):**
  - يُرجعان هوية **`أكيورا ستور` / `Accura Store`** و`https://store-accura.com` و`support@store-accura.com` وإعدادات `seo` و`cms.visibility` و`cms.media` مع `0` تسرب لـ `storage_paths` أو `bank_receipt_path` أو `webhook_secret`.
  - تغيير اسم المنصة من السوبر أدمن يُبطل مفتاحي Redis فوراً (`PUBLIC_BRANDING_CACHE_KEY` و`PUBLIC_SITE_CACHE_KEY`) وينعكس لحظياً في `/api/v1/public/branding` وفي عنوان ومحتوى بريد الفاتورة (`PlatformInvoiceMail`) وفي `HTML` فاتورة PDF (`PlatformInvoicePdfService`).
- **تأكيد `CaddyTlsAskController` (`GET /api/v1/internal/caddy/ask`):**
  - إضافة `config('app.base_domain')` في `backend/config/app.php` وتوسيع قائمة نطاقات المنصة المعتمدة لتشمل: `store-accura.com`، `www.`، `api.`، `admin.`، `superadmin.`، `app.`، `pos.`، `ws.` (`200 OK`).
  - السماح لنطاقات الشركات الفرعية (`*.store-accura.com`) والنطاقات المخصصة (`custom_domain`) بحالات `active`, `trial`, `grace`, `readonly`, `suspended` (`200 OK`).
  - رفض النطاقات غير المسجّلة والمحجوزة غير المنصّية والشركات المحذوفة والنطاقات المتداخلة بـ **`404`**، وفرض `X-Caddy-Ask-Secret` عبر `hash_equals` بـ **`403`** عند غيابه أو عدم تطابقه.

### 2.2 فحص التصميم، الـ RTL، الـ SEO، والروابط في الفرونت-إند (`frontend/apps/{web,super-admin,tenant,pos}/src`)

| بند الفحص الآلي | النتيجة المقاسة | الحد المقبول | الحالة |
| :--- | :---: | :---: | :---: |
| عناصر `<select>` الخام | **`0`** | `0` | ✅ PASS |
| عناصر `<input type="checkbox">` الخام | **`0`** | `0` | ✅ PASS |
| نوافذ `<DialogContent>` بدون `<DialogBody>` | **`0`** | `0` | ✅ PASS |
| كلاسات RTL فيزيائية خطرة (`pl-/pr-/ml-/mr-/left-/right-/text-left/text-right`) | **`0`** | `0` | ✅ PASS |
| روابط `localhost` صلبة غير محمية بمتغير بيئة | **`0`** *(جميع الـ 17 موضعاً محمية بـ `import.meta.env` / `process.env` أو حراس التطوير)* | `0` | ✅ PASS |
| مسارات SEO في `apps/web` (`next build`) | `ƒ /robots.txt` (`127 B`) · `ƒ /sitemap.xml` (`127 B`) · `<h1>` وحيد · `Schema.org JSON-LD` محصّنة بـ `\u003c` · `noindex/nofollow` لـ `/checkout` و`/onboarding` | مكتمل | ✅ PASS |

### 2.3 أحجام حزم الإنتاج المقاسة (`pnpm -r build`)

| الحزمة / التطبيق | حزمة الدخول (`dist/`) | الحجم المضغوط (`gzip`) | ملاحظات الفحص |
| :--- | :---: | :---: | :--- |
| **`packages/ui` (`dist/index.js`)** | **`128.48 KB`** | `27.47 KB` | مفصول عن `@accounting/ui/charts` (`10.80 KB`) |
| **`apps/tenant` (`index-*.js`)** | **`267.17 KB`** | `78.92 KB` | أقل بكثير من سقف `< 450 KB` مع `React.lazy` و`manualChunks` |
| **`apps/super-admin` (`index-*.js`)** | **`209.66 KB`** | `65.46 KB` | مقسمة كسولياً بالكامل |
| **`apps/pos` (`index-*.js`)** | **`166.36 KB`** | `54.32 KB` | **`0` أثر لـ `recharts` داخل `apps/pos/dist`** |
| **`apps/web` (`/` Next.js 15)** | `75.5 KB` (`269 KB` First Load) | — | `/robots.txt` و`/sitemap.xml` ديناميكيان (`ƒ`) |

---

## 3. فحص جاهزية حزمة التعايش الإنتاجية المعزولة لسيرفر Hostinger (`191.45.2.5`)

| ملف / فحص البنية التحتية | التحقق المنفّذ فعلياً | النتيجة |
| :--- | :--- | :---: |
| **`docker/docker-compose.coexist.yml`** | `docker compose -f docker/docker-compose.coexist.yml --env-file docker/.env.accura.example config --quiet` | ✅ `exit 0` · **`0` منافذ منشورة (`PUBLISHED_PORTS_BLOCKS=0`)** · 12 حاوية `accura_*` · شبكتان فقط (`accura_internal`, `accura_edge`) |
| **`docker/caddy/Caddyfile.accura-gateway`** | `docker run --rm caddy:2-alpine caddy validate --config /etc/caddy/Caddyfile` | ✅ **`Valid configuration` (`exit 0`)** · يوجّه لـ `accura_backend:8000` (المنفذ الفعلي لـ Nginx داخل حاوية الباك-إند) ويحجب `/api/v1/internal/*` خارجياً |
| **`docker/caddy/sm-caddy-accura.snippet.caddy`** | دمج تجريبي مع `Caddyfile` محاكي لـ `storemessage.net` + `caddy:2-alpine caddy validate` | ✅ **`Valid configuration` (`exit 0`)** · علامتا `# >>> ACCURA_STORE_START >>>` / `END` · `X-Robots-Tag "noindex, nofollow"` على النطاقات التشغيلية · `tls { on_demand }` على `*.store-accura.com` |
| **`docker/scripts/attach-to-sm-caddy.sh`** | فحص `bash -n` + فحص بايتات `CR=0, BOM=False` | ✅ `exit 0` · يحفظ نسخة احتياطية · يكتب بـ `cat >` لحفظ `inode` الـ Single-File Bind Mount · يدعم التراجع التلقائي و`--detach` |
| **`docker/scripts/deploy-accura-coexist.sh`** | فحص `bash -n` + فحص بايتات `CR=0, BOM=False` | ✅ `exit 0` · يشغّل `PlansAndCmsSeeder` فقط (بلا شركات تجريبية) · يتحقق من `HTTP 200` لـ `storemessage.net` و`store-accura.com` و`api.store-accura.com/api/v1/health/ready` |
| **`docker/scripts/backup-accura-coexist.sh`** | فحص `bash -n` + فحص بايتات `CR=0, BOM=False` | ✅ `exit 0` · نسخ يومي لـ `accura_postgres` + `accura_private_storage` + `accura_public_storage` مع احتفاظ `14` يوماً |
| **`.gitattributes`** | فرض `eol=lf` على `*.sh`, `*.caddy`, `Caddyfile*`, `Dockerfile*`, `*.conf`, `*.yml` | ✅ جميع الملفات الـ 8 مؤكدة بـ `cr=0` و`bom=False` |

### ملاحظات هندسية حرجة تم ضبطها استباقياً أثناء الفحص:
1. **منفذ `accura_backend` الداخلي (`8000` وليس `80`):** حاوية `docker/backend/Dockerfile` تشغّل Nginx على المنفذ `8000` (`docker/backend/nginx.conf`), لذلك جرى ضبط التوجيه الداخلي في `Caddyfile.accura-gateway` و`API_INTERNAL_BASE_URL` في `docker-compose.coexist.yml` على `accura_backend:8000` لمنع أي `502 Bad Gateway`.
2. **مسار الجذر لـ `pos.store-accura.com` (`VITE_BASE_PATH=/`):** نظراً لأن تطبيق الكاشير في وضع التعايش يخدم على نطاق مستقل (`pos.store-accura.com`) وليس تحت `/pos/`، تم بناؤه بـ `VITE_BASE_PATH: /` وتوجيه `VITE_POS_APP_URL: https://pos.store-accura.com` في `accura_tenant` مع تحويل مسار `/pos/*` القديم من النطاقات الفرعية بسلاسة.
3. **رابط تسجيل الدخول من الموقع التسويقي:** تم تمرير `NEXT_PUBLIC_TENANT_PORTAL_URL: https://app.store-accura.com` في كل من `build.args` و`environment` لحاوية `accura_web` لمنع أي رجوع لـ `localhost:5175` في الإنتاج.
