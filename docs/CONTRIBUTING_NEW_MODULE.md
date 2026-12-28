# دليل وقائمة فحص إضافة وحدة جديدة (Contributing a New Module Checklist — `v2.9`)

> استخدم قائمة الفحص الملزمة هذه قبل وأثناء وبعد بناء أي وحدة جديدة في الباك-إند أو الفرونت-إند لضمان عدم إدخال أي ثغرة عزل أو تراجع أداء أو كسر تصميمي.

---

## 1. قاعدة البيانات والترحيلات (`backend/database/migrations/`)

- [ ] **اتصال الترحيل:** ضبط `protected $connection = 'pgsql_migrator';` في أعلى كل Migration (ممنوع تنفيذ DDL على `accounting_app`).
- [ ] **المفاتيح والدقة المالية:**
  - استخدام `UUID` لجميع المفاتيح الأساسية والخارجية (`$table->uuid('id')->primary()`).
  - استخدام `$table->decimal(..., 18, 4)` (`NUMERIC(18,4)`) لجميع المبالغ والكميات والأسعار والنسب — **يُمنع `float`/`double` منعاً باتاً** (تُفحص آلياً في `PlatformSecurityAndStructuralAuditTest`).
- [ ] **الـ Self-Referencing Foreign Keys:** في PostgreSQL، أنشئ الجدول أولاً في `Schema::create()` ثم أضف الـ Self-FK في كتلة `Schema::table()` مستقلة بعدها مباشرة (درس موثّق في `docs/LESSONS_LEARNED.md`).
- [ ] **تفعيل `FORCE RLS` Fail-Closed على كل جدول يخص الشركة:**
  ```sql
  ALTER TABLE my_new_table ENABLE ROW LEVEL SECURITY;
  ALTER TABLE my_new_table FORCE ROW LEVEL SECURITY;
  CREATE POLICY my_new_table_tenant_isolation ON my_new_table
      USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
      WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));
  ```
- [ ] **الفهارس المركّبة والـ Triggers:**
  - أضف فهرساً مركّباً يبدأ بـ `(tenant_id, ...)` لاستعلامات القوائم والفلاتر (بأسماء ≤ 63 حرفاً).
  - إذا كان المستند مالياً أو مخزنياً قابلاً للترحيل، أضف Trigger عدم القابلية للتعديل (`BEFORE UPDATE, DELETE`) بعد الترحيل.
- [ ] **تحديث اختبارات التنظيف:** أضف اسم الجدول الجديد إلى جملة `TRUNCATE TABLE ... RESTART IDENTITY CASCADE` في `backend/tests/TestCase.php`.

---

## 2. طبقة الباك-إند والأمان (`backend/app/` و`backend/routes/api/`)

- [ ] **النموذج (`Model`):** استخدام `HasUuids` و`TenantScoped` وتحديد `$fillable` صراحةً (لا تضع `tenant_id` في قواعد الـ Request Validation ليُحقن من المستخدم؛ يُحقن حصراً من `TenantContext`).
- [ ] **الحسابات المالية:** استخدام `bcadd`/`bcsub`/`bcmul`/`bcdiv` (أو `MoneyMath`) مع 4 خانات عشرية — لا تعتمد على Float PHP.
- [ ] **استعلامات دفتر الأستاذ:** عند تجميع الأرصدة من `journal_entries` اشترط دائماً `status IN ('posted', 'reversed')` لتفادي فقدان القيود العكسية.
- [ ] **المسارات والوسائط (`backend/routes/api/`):**
  - أضف المسارات في الملف المعياري المناسب تحت `backend/routes/api/` (أو أنشئ ملفاً جديداً واستدعه من `backend/routes/api.php`).
  - اربط كل مسار بـ `tenant.feature:{feature_key}` و`tenant.permission:{permission_key}` (للعرض `.view` وللكتابة `.manage` أو `.create`).
  - أضف `throttle:heavy-io` لأي نقطة PDF أو Excel أو رفع ملفات.
- [ ] **نطاق الفروع (`BranchScopeService`):**
  - طبّق `BranchScopeService::applyToQuery()` على كل استعلام قائمة وتقرير.
  - طبّق `BranchScopeService::assertBranchAccess()` عند إنشاء أو عرض أو تعديل أو حذف أي سجل مرتبط بـ `branch_id`.
- [ ] **الترقيم والتصريح (`ApiPaginator` و`ApiResponse`):**
  - استخدم `ApiPaginator::paginate()` لكل قائمة (بحد أقصى `per_page <= 100`) حتى لا تُحمّل جداول كاملة في الذاكرة.
  - تجنب استعلامات N+1 باستخدام `with()` أو SQL `GROUP BY` / `SUM` للتقارير والملخصات.
- [ ] **الملفات المرفوعة:** فحص MIME الحقيقي عبر `finfo`, رفض `SVG/HTML/PHP`, حد أقصى صريح للحجم، وترويسة `X-Content-Type-Options: nosniff`.

---

## 3. طبقة الفرونت-إند والتصميم (`frontend/`)

- [ ] **مكونات `@accounting/ui` القياسية فقط:**
  - النوافذ المنبثقة: `DialogHeader` + **`DialogBody`** + `DialogFooter` (ممنوع وضع `<form>` داخل `DialogContent` دون `DialogBody`).
  - القوائم المنسدلة والاختيارات: `StyledSelect` أو `SmartCombobox` للكيانات الكبيرة (العملاء/الموردون/الأصناف/الحسابات) — **`0` `<select>` خام**.
  - مفاتيح التفعيل: `Switch` أو `SwitchCard` — **`0` `<input type="checkbox">` خام**.
  - المبالغ والعملات: `FinancialAmount` (يحقن `<SaudiRiyalSymbol />` تلقائياً للريال السعودي بـ `tabular-nums`) مع `asGccCurrency()`.
  - رفع الصور والوسائط: `MediaDropzone` (يرفض `SVG` محلياً ويعرض معاينة وزر استعادة الافتراضي).
  - الرسوم البيانية: استيراد حصراً من `@accounting/ui/charts` (ممنوع استيراد `recharts` من `@accounting/ui` الجذري للحفاظ على حجم الحزمة).
  - التخطيط: `<GridItem>` بدون فرض `colSpan={12}` داخل شبكات الأعمدة المتعددة (`cols={1} lgCols={4}`).
- [ ] **الأداء وعزل الحالة:**
  - تحميل الصفحات الثقيلة بـ `React.lazy` داخل `Suspense`.
  - **ممنوع** وضع `isAr` أو `direction` في مصفوفة اعتماديات `useEffect` / `useCallback` التي تجلب بيانات الـ API (استخدم `isArRef` لرسائل الإشعارات فقط لمنع عاصفة إعادة الجلب عند تبديل اللغة).
  - توسيع `src/lib/api/` بإضافة وحدة فرعية معيارية وإعادة تصديرها من `src/lib/api/index.ts`.
- [ ] **اللغة وRTL الصارم (`100% AR / 100% EN`):**
  - خصائص منطقية فقط (`ms-*`, `me-*`, `ps-*`, `pe-*`, `text-start`, `start-*`, `end-*`).
  - لغة أعمال عربية نقية 100% بدون أي مصطلح برمجي في واجهة المستخدم النهائي.

---

## 4. بوابات التحقق الإلزامية قبل الـ Commit (Release Quality Gates)

لا يُقبل أي دمج إلا بعد اجتياز جميع البوابات التالية بنسبة **100%**:

1. **اختبارات الباك-إند + التدقيق الأمني الهيكلي:**
   ```powershell
   cd backend
   php artisan test
   ```
   *(يتحقق آلياً عبر `PlatformSecurityAndStructuralAuditTest` من: `0` جداول شركة بدون `FORCE RLS`, `0` أعمدة `FLOAT`, `0` مسارات مكررة أو غير محمية).*
2. **سلامة كاش المسارات والإعدادات للإنتاج:**
   ```powershell
   php artisan config:cache
   php artisan route:cache
   php artisan optimize:clear
   ```
3. **الفحص الساكن، الاختبارات، والبناء الإنتاجي للفرونت-إند (6/6):**
   ```powershell
   cd ..\frontend
   pnpm -r typecheck
   pnpm -r test
   pnpm -r build
   ```
4. **فحص عدم وجود عناصر HTML خام محظورة:**
   - التأكد من `0` `<select>` خام و`0` `<input type="checkbox">` خام في `frontend/apps/*/src/`.
