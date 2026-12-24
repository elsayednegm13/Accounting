# Accounting — نظام محاسبة سحابي متعدد الشركات ونقاط بيع مزدوج (Multi-Tenant SaaS + Dual POS)

> **الاسم المؤقت للمشروع:** `Accounting` (قابل للتخصيص بالكامل من لوحة السوبر أدمن).
> **الحالة الحالية:** المرحلة 0 مكتملة (`v0.0-init` — التأسيس والمرجع الهندسي الوحيد للحقيقة).

نظام سحابي متعدد الشركات (Multi-Tenant SaaS) يجمع بين **المحاسبة المتوافقة مع معايير السعودية والخليج (ZATCA Phase 1 & 2 Ready)** و**نظام نقاط البيع المزدوج (التجزئة + المطاعم والكافيهات) بتقنية Offline-First**، مصمّم للشركات الناشئة، شركات الخدمات، متاجر التجزئة، والمطاعم والكافيهات.

---

## المزايا والركائز المعمارية

- **عزل مطلق بنمط Zero-Trust:** فصل عبر النطاقات (`domain.com`, `superadmin.domain.com`, `api.domain.com`, `{slug}.domain.com`, `{slug}.domain.com/pos`) مع حماية ثلاثية (`TenantMiddleware` + `Global Scope` + `PostgreSQL 16 RLS`)، وحراس مصادقة منفصلين، وتخزين ملفات معزول عبر `Signed Temporary URLs`.
- **محاسبة دقيقة ومتوافقة مع ZATCA:** دقة مالية مطلقة بـ `NUMERIC(18,4)`، محرك قيد مزدوج تلقائي متوازن (`Debit === Credit`)، عدم قابلية التعديل/الحذف للمستندات المرحّلة (`Immutability` + `Audit Log`)، إغلاق الفترات المحاسبية، جاهزية ZATCA (`uuid`, `icv`, `pih`, `TLV QR`, `B2B/B2C`، الهجري والميلادي)، جاري الشركاء، ومؤشرات السيولة (`Cash Flow`, `Burn Rate`, `Runway`).
- **نظام كاشير مزدوج يعمل بدون إنترنت (Dual POS + Offline-First):**
  - **كاشير التجزئة (`pos_retail`):** فروع، نقاط بيع، ورديات (`X-Report` / `Z-Report` مع العجز/الزيادة)، باركود، دفع مقسم، تعليق الطلبات، PIN المشرف، وترحيل محاسبي مجمّع.
  - **كاشير المطاعم والكافيهات (`pos_fnb`):** صالات وطاولات، إضافات وتعديلات (`Modifiers`)، أنواع الطلب، وشاشة مطبخ لحظية (`KDS`) عبر Laravel Reverb.
  - **Offline-First:** تخزين محلي بـ `Dexie.js` (IndexedDB)، `client_uuid` + `idempotency_key`، توليد `ZATCA TLV QR` محلياً للطباعة الحرارية (`80mm`/`58mm`)، وبوابة صارمة تمنع إغلاق الوردية قبل مزامنة جميع الفواتير.
- **تجربة مستخدم على نمط Odoo:** تصميم موحد بـ CSS Grid (`packages/ui`)، دعم أصيل لـ RTL/LTR والوضع الليلي والنهاري، ثيم ديناميكي مع فحص التباين التلقائي، حقول ذكية بإنشاء فوري، `tabular-nums`، إشعارات Sonner، ومحرر قوالب طباعة بالسحب والإفلات (`Craft.js`) + تحويل A4 عبر `Gotenberg`.
- **تواصل وتكاملات حديثة:** شات داخلي معزول وChatter للمستندات عبر `Laravel Reverb`، بريد غير متزامن عبر `Resend` + `Redis Queues`، دعم فني مقسّم، كاش ذكي بـ `Redis`، واستيراد/تصدير Excel بـ `Maatwebsite Excel` مع فحص مسبق (`Dry-Run Validation`).

---

## هيكل المستودع (Monorepo Structure)

```text
Accounting/
├── docs/                       # المرجع الوحيد للحقيقة (Single Source of Truth)
│   ├── PROJECT_RULES.md        # الدستور الهندسي الملزم قبل كل مهمة
│   ├── ARCHITECTURE.md         # المعمارية، Hostinger KVM 4، النطاقات، قاعدة البيانات، والـ Offline
│   ├── ROADMAP.md              # خارطة المراحل الـ 10 وبوابات القبول ووسوم Git
│   └── LESSONS_LEARNED.md      # سجل الأخطاء والدروس الوقائية
├── backend/                    # Laravel 12 Central API + Reverb WebSockets + Redis Queues
├── frontend/
│   ├── apps/
│   │   ├── web/                # الموقع التعريفي + CMS (Next.js)
│   │   ├── super-admin/        # بوابة السوبر أدمن (React + Vite)
│   │   ├── tenant/             # بوابة الشركات المحاسبية (React + Vite)
│   │   └── pos/                # تطبيق الكاشير المستقل PWA Offline-First (React + Vite)
│   └── packages/
│       └── ui/                 # نظام التصميم الموحد + الحقول الذكية + محرر القوالب (Craft.js)
├── docker/                     # إعدادات Docker Compose (PostgreSQL 16, Redis, Gotenberg, Caddy)
├── .gitignore
└── README.md
```

---

## وثائق المرجع الوحيد للحقيقة (Single Source of Truth)

| الوثيقة | الوصف |
| :--- | :--- |
| [docs/PROJECT_RULES.md](docs/PROJECT_RULES.md) | الدستور الهندسي الصارم: العزل، المحاسبة وZATCA، الكاشير والـ Offline، UX/UI، والاختبارات |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | الحزمة البرمجية، توزيع Hostinger KVM 4، مخطط النطاقات، قاعدة البيانات، ومحرك المزامنة |
| [docs/ROADMAP.md](docs/ROADMAP.md) | المراحل الـ 10 (`v0.0-init` إلى `v1.0-launch`) مع بوابات التحقق والملفات المستهدفة |
| [docs/LESSONS_LEARNED.md](docs/LESSONS_LEARNED.md) | سجل الدروس المستفادة والوقاية من تكرار الأخطاء |

---

## نظام العمل المرحلي (Phased Workflow)

1. قبل بدء أي مرحلة، يُلزم بقراءة `docs/PROJECT_RULES.md` و `docs/LESSONS_LEARNED.md` ومراجعة نطاق المرحلة في `docs/ROADMAP.md`.
2. تُنفذ كل مرحلة ضمن نطاق ملفاتها المحدد فقط دون كسر المراحل السابقة المغلقة.
3. لا يُقبل إغلاق أي مرحلة قبل اجتياز **بوابة القبول (Verification Gate)** (Pest PHP + Vitest + `tsc --noEmit` + `pnpm build`) وإنشاء الـ `Git Tag` الرسمي الخاص بها.

---

## أوامر التشغيل والاختبار المرجعية (تُفعّل بدءاً من المرحلة 1)

> **ملاحظة:** في المرحلة 0 لم تُثبت أي حزم برمجية بعد؛ الأوامر التالية هي المرجع المعتمد للتنفيذ بدءاً من المرحلة 1.

### البنية التحتية (Docker)
```bash
# تشغيل الخدمات الأساسية (PostgreSQL 16, Redis 7, Gotenberg 8, Caddy 2)
docker compose -f docker/docker-compose.yml up -d
```

### الباك-إند (Laravel 12 + Pest PHP)
```bash
# تشغيل اختبارات الباك-إند الكاملة (العزل، التوازن المحاسبي، Idempotency، الصلاحيات)
cd backend && ./vendor/bin/pest

# تشغيل خادم WebSockets (Laravel Reverb) وطوابير Redis
cd backend && php artisan reverb:start
cd backend && php artisan horizon
```

### الفرونت-إند (pnpm Monorepo + Vitest)
```bash
# تشغيل اختبارات الوحدة (الحسابات الضريبية، ZATCA TLV المحلي، طابور Offline)
cd frontend && pnpm test

# فحص الأنواع الإلزامي لجميع التطبيقات والحزم
cd frontend && pnpm -r exec tsc --noEmit

# التحقق من البناء الإنتاجي الشامل
cd frontend && pnpm build
```
