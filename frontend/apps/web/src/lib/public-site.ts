export interface BilingualSection<T> {
  ar: T;
  en: T;
  meta?: Record<string, unknown>;
}

export interface PublicPlan {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
  description_ar: string | null;
  description_en: string | null;
  price_monthly: string;
  price_yearly: string;
  currency: string;
  trial_days: number;
  sort_order: number;
  quotas: Record<string, number>;
  features: Record<string, boolean>;
}

export interface BrandingContent {
  platform_name: string;
  tagline: string;
}

export interface HeroContent {
  badge?: string;
  title?: string;
  subtitle?: string;
  primary_cta?: string;
  secondary_cta?: string;
  highlights?: string[];
}

export interface FeatureListContent {
  title?: string;
  items?: Array<{ title: string; description: string }>;
}

export interface ModuleListContent {
  title?: string;
  items?: Array<{ key: string; title: string; description: string }>;
}

export interface FaqListContent {
  title?: string;
  items?: Array<{ question: string; answer: string }>;
}

export interface FooterContent {
  copyright?: string;
  address?: string;
  email?: string;
  phone?: string;
}

export interface SeoContent {
  title?: string;
  description?: string;
}

export interface PublicSitePayload {
  branding: BilingualSection<BrandingContent>;
  cms: {
    hero: BilingualSection<HeroContent>;
    features: BilingualSection<FeatureListContent>;
    modules: BilingualSection<ModuleListContent>;
    faq: BilingualSection<FaqListContent>;
    footer: BilingualSection<FooterContent>;
    seo: BilingualSection<SeoContent>;
  };
  plans: PublicPlan[];
}

export const DEFAULT_PUBLIC_SITE_PAYLOAD: PublicSitePayload = {
  branding: {
    ar: {
      platform_name: 'Accounting',
      tagline: 'نظام المحاسبة السحابي ونقاط البيع الذكية للسوق السعودي والخليجي',
    },
    en: {
      platform_name: 'Accounting',
      tagline: 'Cloud Accounting & Offline-First Dual POS Built for Saudi & GCC Businesses',
    },
    meta: {
      primary_color: '#0F766E',
      accent_color: '#0284C7',
      logo_url: null,
      radius: '0.5rem',
    },
  },
  cms: {
    hero: {
      ar: {
        badge: 'متوافق مع الفوترة الإلكترونية ZATCA المرحلة 1 و 2',
        title: 'محاسبة سحابية دقيقة وكاشير يعمل بدون إنترنت في منصة واحدة',
        subtitle:
          'أدر فواتيرك الضريبية، القيود المزدوجة التلقائية، مخزونك، وكاشير التجزئة والمطاعم مع شاشة مطبخ KDS لحظية وعزل بيانات مطلق لكل شركة.',
        primary_cta: 'اطلب تجربة مجانية 14 يوماً',
        secondary_cta: 'استعرض الباقات',
        highlights: [
          'جاهزية ZATCA TLV QR و B2B/B2C',
          'عمل متواصل Offline-First للكاشير',
          'عزل بيانات ثلاثي بـ PostgreSQL RLS',
        ],
      },
      en: {
        badge: 'ZATCA Phase 1 & 2 E-Invoicing Ready',
        title: 'Precision Cloud Accounting & Offline-First Dual POS in One Platform',
        subtitle:
          'Automate double-entry accounting, Saudi VAT compliance, inventory COGS, and Retail/F&B POS with real-time KDS and zero-trust tenant isolation.',
        primary_cta: 'Request 14-Day Free Trial',
        secondary_cta: 'View Pricing Plans',
        highlights: [
          'ZATCA TLV QR & B2B/B2C Compliant',
          'Uninterrupted Offline-First POS',
          'Zero-Trust PostgreSQL RLS Isolation',
        ],
      },
    },
    features: {
      ar: {
        title: 'مبني بمعايير محاسبية وهندسية لا تقبل المساومة',
        items: [
          {
            title: 'دقة مالية مطلقة',
            description: 'حسابات عشرية بدقة 4 خانات NUMERIC(18,4) بدون أي أخطاء تقريب، وقيد مزدوج متوازن آلياً.',
          },
          {
            title: 'امتثال ZATCA الكامل',
            description: 'تسلسل ICV وربط PIH ورمز TLV QR وتقارير ضريبة القيمة المضافة للخليج (15%، 5%، 0%، معفى).',
          },
          {
            title: 'مؤشرات السيولة وجاري الشركاء',
            description: 'تتبّع التدفق النقدي ومعدل الحرق الشهري ومدة البقاء النقدي (Runway) وحسابات الشركاء لحظياً.',
          },
        ],
      },
      en: {
        title: 'Engineered with Zero-Compromise Accounting & Security Standards',
        items: [
          {
            title: 'Exact Financial Precision',
            description: '4-decimal NUMERIC(18,4) math with zero floating-point drift and automated balanced double-entry journals.',
          },
          {
            title: 'Saudi & GCC ZATCA Compliance',
            description: 'Sequential ICV, PIH hash chaining, TLV QR codes, and flexible GCC VAT presets (15%, 5%, 0%, Exempt).',
          },
          {
            title: 'Startup Cash & Partner Accounts',
            description: 'Monitor real-time Cash Flow, Burn Rate, Cash Runway, and Partner Current Accounts effortlessly.',
          },
        ],
      },
    },
    modules: {
      ar: {
        title: 'وحدات متكاملة تنمو مع نشاطك التجاري',
        items: [
          {
            key: 'accounting_core',
            title: 'المحاسبة الذكية والفوترة',
            description: 'دليل حسابات سعودي SOCPA، فواتير B2B/B2C، إشعارات دائن ومدين، إغلاق فترات، وتقارير مالية فورية.',
          },
          {
            key: 'pos_retail',
            title: 'كاشير التجزئة والمخزون',
            description: 'فروع ونقاط بيع، ورديات X/Z-Report مع العجز والزيادة، قارئ باركود، دفع مقسم، وPIN المشرف.',
          },
          {
            key: 'pos_fnb',
            title: 'كاشير المطاعم وشاشة KDS',
            description: 'إدارة الصالات والطاولات، الإضافات والتعديلات (Modifiers)، محلي/سفري/توصيل، وشاشة مطبخ لحظية.',
          },
          {
            key: 'offline_first',
            title: 'محرك العمل بدون إنترنت Offline-First',
            description: 'بيع وطباعة إيصال حراري بـ ZATCA QR حتى عند انقطاع الإنترنت، مع مزامنة آمنة بلا تكرار (Idempotency).',
          },
        ],
      },
      en: {
        title: 'Modular Architecture Built to Scale with Your Business',
        items: [
          {
            key: 'accounting_core',
            title: 'Smart Accounting & E-Invoicing',
            description: 'SOCPA chart of accounts, B2B/B2C invoices, credit/debit notes, period locking, and instant financial statements.',
          },
          {
            key: 'pos_retail',
            title: 'Retail POS & Inventory',
            description: 'Multi-branch registers, X/Z-Report shifts with variance tracking, barcode scanning, split payments, and supervisor PIN.',
          },
          {
            key: 'pos_fnb',
            title: 'Restaurant POS & Live KDS',
            description: 'Interactive dining halls & tables, paid/free modifiers, dine-in/takeaway/delivery, and real-time kitchen display.',
          },
          {
            key: 'offline_first',
            title: 'Offline-First Sync Engine',
            description: 'Keep selling and printing ZATCA QR thermal receipts offline with idempotent background sync and Z-Report gating.',
          },
        ],
      },
    },
    faq: {
      ar: {
        title: 'الأسئلة الشائعة',
        items: [
          {
            question: 'هل يعمل الكاشير فعلياً عند انقطاع الإنترنت؟',
            answer: 'نعم، يعمل تطبيق الكاشير PWA بالكامل عبر قاعدة IndexedDB محلية ويولّد رمز ZATCA QR ويطبع الإيصالات الحرارية فوراً، ثم يزامن الفواتير تلقائياً دون تكرار عند عودة الاتصال.',
          },
          {
            question: 'كيف تضمن المنصة عزل بيانات شركتي عن باقي الشركات؟',
            answer: 'نطبق عزلاً ثلاثياً: نطاق فرعي مخصص لكل شركة، عزل على مستوى التطبيق، وتفعيل Row-Level Security (RLS) الإلزامي داخل PostgreSQL 16 نفسه.',
          },
        ],
      },
      en: {
        title: 'Frequently Asked Questions',
        items: [
          {
            question: 'Does the POS truly continue operating when the internet drops?',
            answer: 'Yes. The standalone POS PWA stores catalog data locally in IndexedDB, generates valid ZATCA TLV QR codes offline, and syncs idempotently once connectivity returns.',
          },
          {
            question: 'How is our company data isolated from other tenants?',
            answer: 'We enforce zero-trust triple-layer isolation: dedicated company subdomains, application middleware + global scopes, and forced PostgreSQL 16 Row-Level Security (RLS).',
          },
        ],
      },
    },
    footer: {
      ar: {
        copyright: 'جميع الحقوق محفوظة © 2026 منصة Accounting للمحاسبة ونقاط البيع.',
        address: 'الرياض، المملكة العربية السعودية',
        email: 'support@accounting.local',
        phone: '+966 11 000 0000',
      },
      en: {
        copyright: '© 2026 Accounting Cloud Platform. All rights reserved.',
        address: 'Riyadh, Kingdom of Saudi Arabia',
        email: 'support@accounting.local',
        phone: '+966 11 000 0000',
      },
    },
    seo: {
      ar: {
        title: 'Accounting | نظام المحاسبة السحابي ونقاط البيع المتوافق مع ZATCA',
        description: 'منصة محاسبة سحابية متعددة الشركات ونظام كاشير للتجزئة والمطاعم يعمل بدون إنترنت.',
      },
      en: {
        title: 'Accounting | Cloud Accounting & Offline-First Dual POS',
        description: 'Multi-tenant SaaS accounting and Offline-First Retail & F&B POS platform.',
      },
    },
  },
  plans: [
    {
      id: 'fallback-startup',
      code: 'startup-services',
      name_ar: 'باقة الشركات الناشئة والخدمات',
      name_en: 'Startup & Services',
      description_ar: 'محاسبة سحابية ذكية وفوترة متوافقة مع ZATCA للشركات الناشئة والخدمات.',
      description_en: 'Automated double-entry accounting and ZATCA invoicing for startups and agencies.',
      price_monthly: '199.0000',
      price_yearly: '1990.0000',
      currency: 'SAR',
      trial_days: 14,
      sort_order: 1,
      quotas: { max_users: 5, max_branches: 1, max_registers: 0, max_storage_mb: 2048 },
      features: { accounting_core: true, pos_retail: false, pos_fnb: false, inventory: false, internal_chat: true, excel_io: true },
    },
    {
      id: 'fallback-business',
      code: 'business-pos',
      name_ar: 'باقة الأعمال وكاشير التجزئة',
      name_en: 'Business & Retail POS',
      description_ar: 'المحاسبة الكاملة مع المخزون وتطبيق الكاشير Offline-First لمتاجر التجزئة.',
      description_en: 'Full accounting, inventory COGS, and Offline-First Retail POS.',
      price_monthly: '449.0000',
      price_yearly: '4490.0000',
      currency: 'SAR',
      trial_days: 14,
      sort_order: 2,
      quotas: { max_users: 15, max_branches: 3, max_registers: 6, max_storage_mb: 10240 },
      features: { accounting_core: true, pos_retail: true, pos_fnb: false, inventory: true, internal_chat: true, excel_io: true },
    },
    {
      id: 'fallback-fnb',
      code: 'fnb-enterprise',
      name_ar: 'باقة المطاعم والفروع المتكاملة',
      name_en: 'F&B & Multi-Branch Enterprise',
      description_ar: 'الصالات والطاولات، الإضافات، شاشة المطبخ KDS اللحظية، وكاشير Offline-First.',
      description_en: 'Dining halls, modifiers, real-time KDS, and Offline-First POS across branches.',
      price_monthly: '799.0000',
      price_yearly: '7990.0000',
      currency: 'SAR',
      trial_days: 14,
      sort_order: 3,
      quotas: { max_users: 50, max_branches: 10, max_registers: 25, max_storage_mb: 51200 },
      features: { accounting_core: true, pos_retail: true, pos_fnb: true, inventory: true, internal_chat: true, excel_io: true },
    },
  ],
};

export function getPublicApiBaseUrl(): string {
  if (typeof window === 'undefined') {
    return (
      process.env.API_INTERNAL_BASE_URL?.replace(/\/+$/, '') ||
      process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, '') ||
      'http://127.0.0.1:8000/api/v1'
    );
  }
  return (
    process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, '') ||
    'http://127.0.0.1:8000/api/v1'
  );
}

/**
 * Fetches live branding, CMS, and public plans from Laravel Redis-cached endpoint.
 * Gracefully falls back to DEFAULT_PUBLIC_SITE_PAYLOAD when the API is unreachable (e.g. during build).
 */
export async function fetchPublicSite(): Promise<PublicSitePayload> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);

    const response = await fetch(`${getPublicApiBaseUrl()}/public/site`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!response.ok) {
      return DEFAULT_PUBLIC_SITE_PAYLOAD;
    }

    const json = (await response.json()) as { success?: boolean; data?: Partial<PublicSitePayload> };
    if (!json?.success || !json.data) {
      return DEFAULT_PUBLIC_SITE_PAYLOAD;
    }

    return {
      branding: {
        ar: { ...DEFAULT_PUBLIC_SITE_PAYLOAD.branding.ar, ...(json.data.branding?.ar ?? {}) },
        en: { ...DEFAULT_PUBLIC_SITE_PAYLOAD.branding.en, ...(json.data.branding?.en ?? {}) },
        meta: { ...DEFAULT_PUBLIC_SITE_PAYLOAD.branding.meta, ...(json.data.branding?.meta ?? {}) },
      },
      cms: {
        hero: {
          ar: { ...DEFAULT_PUBLIC_SITE_PAYLOAD.cms.hero.ar, ...(json.data.cms?.hero?.ar ?? {}) },
          en: { ...DEFAULT_PUBLIC_SITE_PAYLOAD.cms.hero.en, ...(json.data.cms?.hero?.en ?? {}) },
        },
        features: {
          ar: json.data.cms?.features?.ar?.items?.length
            ? json.data.cms.features.ar
            : DEFAULT_PUBLIC_SITE_PAYLOAD.cms.features.ar,
          en: json.data.cms?.features?.en?.items?.length
            ? json.data.cms.features.en
            : DEFAULT_PUBLIC_SITE_PAYLOAD.cms.features.en,
        },
        modules: {
          ar: json.data.cms?.modules?.ar?.items?.length
            ? json.data.cms.modules.ar
            : DEFAULT_PUBLIC_SITE_PAYLOAD.cms.modules.ar,
          en: json.data.cms?.modules?.en?.items?.length
            ? json.data.cms.modules.en
            : DEFAULT_PUBLIC_SITE_PAYLOAD.cms.modules.en,
        },
        faq: {
          ar: json.data.cms?.faq?.ar?.items?.length
            ? json.data.cms.faq.ar
            : DEFAULT_PUBLIC_SITE_PAYLOAD.cms.faq.ar,
          en: json.data.cms?.faq?.en?.items?.length
            ? json.data.cms.faq.en
            : DEFAULT_PUBLIC_SITE_PAYLOAD.cms.faq.en,
        },
        footer: {
          ar: { ...DEFAULT_PUBLIC_SITE_PAYLOAD.cms.footer.ar, ...(json.data.cms?.footer?.ar ?? {}) },
          en: { ...DEFAULT_PUBLIC_SITE_PAYLOAD.cms.footer.en, ...(json.data.cms?.footer?.en ?? {}) },
        },
        seo: {
          ar: { ...DEFAULT_PUBLIC_SITE_PAYLOAD.cms.seo.ar, ...(json.data.cms?.seo?.ar ?? {}) },
          en: { ...DEFAULT_PUBLIC_SITE_PAYLOAD.cms.seo.en, ...(json.data.cms?.seo?.en ?? {}) },
        },
      },
      plans:
        Array.isArray(json.data.plans) && json.data.plans.length > 0
          ? json.data.plans
          : DEFAULT_PUBLIC_SITE_PAYLOAD.plans,
    };
  } catch {
    return DEFAULT_PUBLIC_SITE_PAYLOAD;
  }
}

export interface ContactSubmissionPayload {
  requester_name: string;
  requester_email: string;
  requester_phone?: string;
  requester_company?: string;
  department: 'sales' | 'technical' | 'billing' | 'accounting_support' | 'general';
  subject: string;
  message: string;
}

export interface CreatedWebsiteTicket {
  id: string;
  ticket_number: string;
  source: string;
  department: string;
  status: string;
  subject: string;
}

export async function submitPublicContact(
  payload: ContactSubmissionPayload
): Promise<CreatedWebsiteTicket> {
  const response = await fetch(`${getPublicApiBaseUrl()}/public/contact`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const json = (await response.json().catch(() => null)) as {
    success?: boolean;
    message?: string;
    data?: { ticket?: CreatedWebsiteTicket };
  } | null;

  if (!response.ok || !json?.success || !json.data?.ticket) {
    throw new Error(json?.message || `Failed to submit request (${response.status})`);
  }

  return json.data.ticket;
}
