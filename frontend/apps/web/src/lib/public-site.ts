import {
  buildThemeCssVariables,
  calculateLineItem,
  toDecimal,
  type GccCurrency,
} from '@accounting/shared';

export type WebLocale = 'ar' | 'en';
export type BillingCycle = 'monthly' | 'yearly';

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

export interface ContactFormContent {
  auto_reply?: string;
}

export interface ContactFormConfigMeta {
  show_company_field?: boolean;
  show_phone_field?: boolean;
  show_branches_field?: boolean;
  show_employees_field?: boolean;
  show_plan_selector?: boolean;
  notification_email?: string;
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
  contact_form?: BilingualSection<ContactFormContent>;
  contact_form_config?: BilingualSection<ContactFormContent>;
  plans: PublicPlan[];
}

export interface PublicPaymentGateway {
  code: string;
  name_ar: string;
  name_en: string;
  description_ar: string | null;
  description_en: string | null;
  is_default: boolean;
  mode: string;
  supported_currencies: string[];
  public_config: Record<string, unknown>;
}

export interface PublicCheckoutOptions {
  vat_rate: string;
  plans: PublicPlan[];
  gateways: PublicPaymentGateway[];
}

export interface CheckoutSessionRecord {
  id: string;
  session_token: string;
  plan_id: string;
  billing_cycle: BillingCycle;
  gateway_code: string;
  status: string;
  currency: string;
  subtotal: string;
  tax_rate: string;
  tax_amount: string;
  total: string;
  payer_name?: string | null;
  payer_email?: string | null;
  payer_phone?: string | null;
  bank_receipt_original_name?: string | null;
  plan?: Partial<PublicPlan>;
}

export interface CreateCheckoutSessionResult {
  session: CheckoutSessionRecord;
  payment_instructions: Record<string, unknown>;
  idempotent_replay: boolean;
}

export interface ConfirmCheckoutSessionResult {
  session: CheckoutSessionRecord;
  onboarding_token: string | null;
  onboarding_url: string | null;
  paid: boolean;
  message: string;
}

export interface SlugAvailabilityResult {
  slug: string;
  available: boolean;
  reason: 'invalid_format' | 'reserved' | 'taken' | null;
}

export interface CompleteOnboardingResult {
  tenant: {
    id: string;
    name: string;
    slug: string;
    status: string;
  };
  tenant_slug: string;
  portal_url: string;
  handoff_url: string;
  handoff_token: string;
  invoice_number: string;
  invoice_id: string;
  subscription_id: string;
}

export interface CreatedContactLead {
  id: string;
  lead_number: string;
  inquiry_type: string;
  status: string;
  name: string;
  email: string;
}

export const DEFAULT_CONTACT_FORM_META: Required<ContactFormConfigMeta> = {
  show_company_field: true,
  show_phone_field: true,
  show_branches_field: true,
  show_employees_field: true,
  show_plan_selector: true,
  notification_email: 'sales@accounting.local',
};

export const DEFAULT_PUBLIC_SITE_PAYLOAD: PublicSitePayload = {
  branding: {
    ar: {
      platform_name: 'Accounting',
      tagline:
        'منظومة سحابية متكاملة لإدارة المبيعات والمخزون ونقاط البيع والمحاسبة والفوترة الإلكترونية للأنشطة التجارية في المملكة والخليج',
    },
    en: {
      platform_name: 'Accounting',
      tagline:
        'Unified Cloud Platform for Retail Sales, Multi-Branch Inventory, Point of Sale, Accounting, and E-Invoicing in Saudi Arabia & GCC',
    },
    meta: {
      primary_color: '#0F766E',
      accent_color: '#0284C7',
      logo_url: null,
      radius: '0.75rem',
    },
  },
  cms: {
    hero: {
      ar: {
        badge: 'متوافق مع متطلبات الفوترة الإلكترونية في المملكة والخليج',
        title: 'منظومة واحدة تدير مبيعاتك ومخزونك ومحاسبتك بدقة لحظية',
        subtitle:
          'أدر فروعك ونقاط البيع، تابع المخزون وتواريخ الصلاحية، وأصدر فواتيرك الضريبية المعتمدة مع قيود محاسبية تلقائية في الخلفية دون تعقيد.',
        primary_cta: 'ابدأ اشتراكك الآن',
        secondary_cta: 'اطلب عرض سعر',
        highlights: [
          'تشغيل فوري لمنشأتك خلال دقائق',
          'فروع ومخازن مترابطة بمتوسط تكلفة دقيق',
          'بيع متواصل دون انقطاع حتى عند ضعف الشبكة',
        ],
      },
      en: {
        badge: 'Compliant with Saudi & GCC E-Invoicing Standards',
        title: 'One Unified Platform for Sales, Inventory, Point of Sale, and Accounting',
        subtitle:
          'Run your branches and checkout counters, monitor stock and expiry alerts, and issue compliant tax invoices with automated accounting running behind the scenes.',
        primary_cta: 'Start Your Subscription',
        secondary_cta: 'Request a Custom Quote',
        highlights: [
          'Launch your workspace in minutes',
          'Connected branches with live stock costing',
          'Uninterrupted checkout even without internet',
        ],
      },
    },
    features: {
      ar: {
        title: 'مزايا تجارية صُممت لتسريع نمو منشأتك وضبط أرباحك',
        items: [
          {
            title: 'محاسبة تلقائية تعمل في الخلفية',
            description:
              'كل عملية بيع أو شراء أو جرد تتحول فوراً إلى قيود مالية متوازنة وميزانيات جاهزة للمراجعة دون أي إدخال مكرر.',
          },
          {
            title: 'امتثال ضريبي وفوترة إلكترونية معتمدة',
            description:
              'إصدار فواتير المنشآت والفواتير المبسطة برمز الاستجابة الضريبي والإقرار الضريبي الجاهز بضغطة زر لجميع نسب الضريبة الخليجية.',
          },
          {
            title: 'مخزون متعدد الفروع ورادار الصلاحية',
            description:
              'تتبّع الكميات والتكاليف والتحويلات بين الفروع مع تنبيهات مبكرة للمنتجات قريبة الانتهاء والبيع بالأقرب انتهاءً تلقائياً.',
          },
          {
            title: 'رؤية مالية واضحة للسيولة والأرباح',
            description:
              'راقب التدفقات النقدية، ربحية الفروع ومراكز التكلفة، وحسابات الشركاء من لوحة تحكم هادئة وسريعة الفهم.',
          },
        ],
      },
      en: {
        title: 'Commercial Capabilities Built to Accelerate Growth and Protect Margins',
        items: [
          {
            title: 'Automated Accounting in the Background',
            description:
              'Every sale, purchase, and inventory count generates balanced financial records automatically with zero manual double entry.',
          },
          {
            title: 'Certified E-Invoicing & GCC Tax Compliance',
            description:
              'Issue standard and simplified tax invoices with compliant QR codes and ready-to-file VAT returns across GCC tax rates.',
          },
          {
            title: 'Multi-Branch Inventory & Expiry Radar',
            description:
              'Track stock levels, weighted average costing, branch transfers, and proactive expiry alerts with earliest-expiry dispatch.',
          },
          {
            title: 'Clear Visibility Into Cash & Profitability',
            description:
              'Monitor live cash flow, branch and cost-center profitability, and partner accounts from one calm executive dashboard.',
          },
        ],
      },
    },
    modules: {
      ar: {
        title: 'وحدات مترابطة تنمو مع توسّع نشاطك التجاري',
        items: [
          {
            key: 'accounting_core',
            title: 'المحاسبة والفوترة الإلكترونية',
            description:
              'دليل حسابات جاهز حسب نشاطك، عروض أسعار وفواتير ضريبية، مصروفات، سندات قبض وصرف، وقوائم مالية فورية.',
          },
          {
            key: 'pos_retail',
            title: 'نقاط البيع لمتاجر التجزئة',
            description:
              'شاشة بيع سريعة بقارئ الباركود، دفع مقسم بين النقد والبطاقات، إدارة ورديات الكاشير، وجرد الصندوق بدقة.',
          },
          {
            key: 'pos_fnb',
            title: 'إدارة المطاعم والكافيهات وشاشة المطبخ',
            description:
              'تنظيم الصالات والطاولات، إضافات الوجبات، الطلبات المحلية والسفرية والتوصيل، وشاشة مطبخ فورية لتسريع التحضير.',
          },
          {
            key: 'inventory',
            title: 'المخزون والمشتريات متعددة الفروع',
            description:
              'أوامر الشراء وفواتير الموردين، تحويلات الفروع، الجرد بالباركود، طباعة الملصقات، ومتابعة التشغيلات وتواريخ الانتهاء.',
          },
        ],
      },
      en: {
        title: 'Connected Modules That Scale with Your Business',
        items: [
          {
            key: 'accounting_core',
            title: 'Smart Accounting & E-Invoicing',
            description:
              'Sector-ready chart of accounts, quotes and tax invoices, expenses, receipts, and real-time financial statements.',
          },
          {
            key: 'pos_retail',
            title: 'Retail Point of Sale',
            description:
              'High-speed barcode checkout, split cash and card payments, cashier shift tracking, and accurate drawer reconciliation.',
          },
          {
            key: 'pos_fnb',
            title: 'Restaurants, Cafes & Kitchen Display',
            description:
              'Dining halls and tables, meal add-ons, dine-in, takeaway, and delivery flows, plus a live kitchen screen.',
          },
          {
            key: 'inventory',
            title: 'Multi-Branch Inventory & Purchasing',
            description:
              'Purchase orders and supplier bills, branch stock transfers, barcode inventory counts, labels, and expiry tracking.',
          },
        ],
      },
    },
    faq: {
      ar: {
        title: 'الأسئلة الشائعة',
        items: [
          {
            question: 'هل يستمر الكاشير بالعمل إذا انقطع الاتصال بالإنترنت؟',
            answer:
              'نعم، يستمر الكاشير بإتمام المبيعات وطباعة الإيصالات الضريبية المزودة برمز الاستجابة الضريبي بشكل طبيعي دون توقف، وفور عودة الشبكة تُرفع جميع المبيعات تلقائياً إلى حسابك السحابي دون أي تكرار.',
          },
          {
            question: 'كم يستغرق تفعيل حساب منشأتي والبدء الفعلي بالعمل؟',
            answer:
              'تستطيع اختيار الباقة المناسبة وإتمام الاشتراك وإدخال بيانات منشأتك خلال أقل من 3 دقائق فقط، لتدخل مباشرة إلى مساحة عملك الجاهزة بدليل الحسابات والإعدادات الضريبية.',
          },
          {
            question: 'كيف تضمن المنصة خصوصية وأمان بيانات منشأتي المالية؟',
            answer:
              'تعمل كل منشأة ضمن مساحة سحابية مستقلة ومعزولة بالكامل برابطها الخاص وصلاحيات موظفيها وتشفير شامل للملفات والنسخ الاحتياطية اليومية.',
          },
          {
            question: 'هل يمكنني الترقية لاحقاً وإضافة فروع أو وحدات جديدة؟',
            answer:
              'بالتأكيد، يمكنك التوسع في أي وقت بإضافة فروع جديدة أو تفعيل إدارة المخزون أو نقاط البيع للمطاعم والتجزئة مع الحفاظ الكامل على سجل عملياتك السابق.',
          },
        ],
      },
      en: {
        title: 'Frequently Asked Questions',
        items: [
          {
            question: 'Does checkout keep working if the internet disconnects?',
            answer:
              'Yes. Cashiers continue completing sales and printing compliant tax receipts seamlessly, and all orders sync automatically to your cloud ledger once connectivity returns.',
          },
          {
            question: 'How quickly can we launch our company workspace?',
            answer:
              'Choose a plan, complete checkout, and enter your business details in under 3 minutes to sign straight into a ready-to-use workspace with preconfigured accounts and tax settings.',
          },
          {
            question: 'How is our company financial data protected?',
            answer:
              'Every business operates inside a strictly isolated cloud workspace with its own private web address, role-based staff access, encrypted storage, and automated daily backups.',
          },
          {
            question: 'Can we add branches or upgrade modules as we grow?',
            answer:
              'Absolutely. Upgrade your plan or unlock additional branches, registers, inventory tools, or restaurant workflows anytime without losing historical data.',
          },
        ],
      },
    },
    footer: {
      ar: {
        copyright: 'جميع الحقوق محفوظة © 2026 منظومة Accounting لإدارة الأعمال والمحاسبة ونقاط البيع.',
        address: 'الرياض، المملكة العربية السعودية',
        email: 'sales@accounting.local',
        phone: '+966 11 000 0000',
      },
      en: {
        copyright: '© 2026 Accounting Business, Inventory & Point of Sale Platform. All rights reserved.',
        address: 'Riyadh, Kingdom of Saudi Arabia',
        email: 'sales@accounting.local',
        phone: '+966 11 000 0000',
      },
    },
    seo: {
      ar: {
        title: 'Accounting | منظومة المبيعات والمخزون ونقاط البيع والمحاسبة السحابية',
        description:
          'منظومة سحابية متكاملة لإدارة المبيعات والمخزون ونقاط البيع والمحاسبة والفوترة الإلكترونية للأنشطة التجارية في المملكة والخليج.',
      },
      en: {
        title: 'Accounting | Unified Retail, Inventory, Point of Sale & Cloud Accounting',
        description:
          'All-in-one cloud platform for sales, multi-branch inventory, point of sale, accounting, and e-invoicing built for Saudi Arabia and the GCC.',
      },
    },
  },
  contact_form: {
    ar: {
      auto_reply:
        'شكراً لتواصلك معنا! تم استلام طلبك بنجاح وسيتواصل معك مستشار المبيعات خلال ساعات العمل الرسمية.',
    },
    en: {
      auto_reply:
        'Thank you for reaching out! We have received your request and our sales advisor will reply during business hours.',
    },
    meta: DEFAULT_CONTACT_FORM_META,
  },
  contact_form_config: {
    ar: {
      auto_reply:
        'شكراً لتواصلك معنا! تم استلام طلبك بنجاح وسيتواصل معك مستشار المبيعات خلال ساعات العمل الرسمية.',
    },
    en: {
      auto_reply:
        'Thank you for reaching out! We have received your request and our sales advisor will reply during business hours.',
    },
    meta: DEFAULT_CONTACT_FORM_META,
  },
  plans: [
    {
      id: 'fallback-startup',
      code: 'startup-services',
      name_ar: 'باقة الشركات الناشئة والخدمات',
      name_en: 'Startup & Services',
      description_ar:
        'مثالية للشركات الناشئة، المكاتب الاستشارية، وشركات الخدمات الباحثة عن محاسبة ذكية وفوترة إلكترونية معتمدة.',
      description_en:
        'Ideal for startups, agencies, and service businesses needing automated accounting and compliant e-invoicing.',
      price_monthly: '199.0000',
      price_yearly: '1990.0000',
      currency: 'SAR',
      trial_days: 14,
      sort_order: 1,
      quotas: { max_users: 5, max_branches: 1, max_registers: 0, max_storage_mb: 2048 },
      features: {
        accounting_core: true,
        pos_retail: false,
        pos_fnb: false,
        inventory: false,
        internal_chat: true,
        custom_print_templates: true,
        excel_io: true,
      },
    },
    {
      id: 'fallback-business',
      code: 'business-pos',
      name_ar: 'باقة الأعمال ونقاط البيع للتجزئة',
      name_en: 'Business & Retail Point of Sale',
      description_ar:
        'تجمع بين المحاسبة الكاملة وإدارة المخزون ونقاط البيع السريعة لمتاجر التجزئة والعمل المتواصل حتى دون اتصال بالإنترنت.',
      description_en:
        'Combines complete accounting, multi-branch inventory costing, and uninterrupted Retail Point of Sale.',
      price_monthly: '449.0000',
      price_yearly: '4490.0000',
      currency: 'SAR',
      trial_days: 14,
      sort_order: 2,
      quotas: { max_users: 15, max_branches: 3, max_registers: 6, max_storage_mb: 10240 },
      features: {
        accounting_core: true,
        pos_retail: true,
        pos_fnb: false,
        inventory: true,
        internal_chat: true,
        custom_print_templates: true,
        excel_io: true,
      },
    },
    {
      id: 'fallback-fnb',
      code: 'fnb-enterprise',
      name_ar: 'باقة المطاعم والفروع المتكاملة',
      name_en: 'Restaurants & Multi-Branch Enterprise',
      description_ar:
        'الحل الشامل للمطاعم والكافيهات وسلاسل الفروع: الصالات والطاولات، إضافات الوجبات، شاشة المطبخ اللحظية، والبيع دون انقطاع.',
      description_en:
        'Complete suite for restaurants, cafes, and branch chains: dining tables, meal add-ons, live kitchen display, and uninterrupted checkout.',
      price_monthly: '799.0000',
      price_yearly: '7990.0000',
      currency: 'SAR',
      trial_days: 14,
      sort_order: 3,
      quotas: { max_users: 50, max_branches: 10, max_registers: 25, max_storage_mb: 51200 },
      features: {
        accounting_core: true,
        pos_retail: true,
        pos_fnb: true,
        inventory: true,
        internal_chat: true,
        custom_print_templates: true,
        excel_io: true,
      },
    },
  ],
};

export const DEFAULT_CHECKOUT_OPTIONS: PublicCheckoutOptions = {
  vat_rate: '15.0000',
  plans: DEFAULT_PUBLIC_SITE_PAYLOAD.plans,
  gateways: [
    {
      code: 'sandbox',
      name_ar: 'الدفع التجريبي الفوري',
      name_en: 'Instant Test Checkout',
      description_ar: 'معاينة فورية لإتمام الاشتراك وتأسيس المنشأة مباشرة دون خصم فعلي.',
      description_en: 'Instant simulated payment to launch your workspace immediately with no real charge.',
      is_default: true,
      mode: 'sandbox',
      supported_currencies: ['SAR', 'AED', 'USD'],
      public_config: {
        label_ar: 'معاينة فورية بدون خصم حقيقي',
        label_en: 'Instant preview with no real charge',
      },
    },
    {
      code: 'bank_transfer',
      name_ar: 'التحويل البنكي المباشر',
      name_en: 'Direct Bank Transfer',
      description_ar: 'تحويل مباشر إلى الحساب البنكي للمنصة مع إرفاق صورة الإيصال للتفعيل.',
      description_en: 'Direct corporate bank transfer with receipt upload for activation.',
      is_default: false,
      mode: 'live',
      supported_currencies: ['SAR', 'AED', 'USD'],
      public_config: {
        bank_name_ar: 'مصرف الراجحي',
        bank_name_en: 'Al Rajhi Bank',
        account_name_ar: 'منصة المحاسبة السحابية',
        account_name_en: 'Accounting Cloud Platform',
        iban: 'SA0380000000608010167519',
        account_number: '608010167519',
      },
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

export function getTenantPortalBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_TENANT_PORTAL_URL?.replace(/\/+$/, '') ||
    'http://localhost:5175'
  );
}

export function getTenantBaseDomain(): string {
  return (
    process.env.NEXT_PUBLIC_TENANT_BASE_DOMAIN ||
    process.env.NEXT_PUBLIC_BASE_DOMAIN ||
    'accounting.sa'
  );
}

export function asGccCurrency(value?: string | null): GccCurrency {
  const upper = (value ?? 'SAR').toUpperCase();
  const valid: GccCurrency[] = ['SAR', 'AED', 'KWD', 'BHD', 'QAR', 'OMR', 'USD'];
  return valid.includes(upper as GccCurrency) ? (upper as GccCurrency) : 'SAR';
}

export function calculateSubscriptionPricing(
  subtotalInput: string | number,
  vatRateInput: string | number = '15'
): { subtotal: string; taxAmount: string; total: string; taxRate: string } {
  const computed = calculateLineItem({
    quantity: '1',
    unitPrice: String(subtotalInput || '0'),
    discountType: 'none',
    discountValue: '0',
    taxRate: String(vatRateInput || '15'),
    taxInclusive: false,
  });

  return {
    subtotal: computed.subtotal,
    taxAmount: computed.taxAmount,
    total: computed.total,
    taxRate: toDecimal(String(vatRateInput || '15')).toDecimalPlaces(2).toString(),
  };
}

export function calculateYearlySavingsPercent(monthlyPrice: string, yearlyPrice: string): number {
  try {
    const monthly = toDecimal(monthlyPrice || '0');
    const yearly = toDecimal(yearlyPrice || '0');
    const fullYear = monthly.mul(12);
    if (fullYear.lte(0) || yearly.gte(fullYear)) {
      return 0;
    }
    const savedRatio = fullYear.minus(yearly).div(fullYear).mul(100);
    return Math.round(savedRatio.toNumber());
  } catch {
    return 0;
  }
}

export function applySiteBrandingToDocument(
  site: PublicSitePayload,
  locale: WebLocale,
  dark: boolean
): void {
  if (typeof document === 'undefined') {
    return;
  }
  const root = document.documentElement;
  root.dir = locale === 'ar' ? 'rtl' : 'ltr';
  root.lang = locale;
  root.classList.toggle('dark', dark);

  const meta = (site.branding.meta ?? {}) as Record<string, string | undefined>;
  const themeSet = buildThemeCssVariables({
    primary: meta.primary_color || '#0F766E',
    accent: meta.accent_color || '#0284C7',
    radius: meta.radius || '0.75rem',
  });
  const activeVars = dark ? themeSet.dark : themeSet.light;
  Object.entries(activeVars).forEach(([key, value]) => {
    root.style.setProperty(key, value);
  });
}

export function resolveContactFormConfig(site: PublicSitePayload): {
  autoReplyAr: string;
  autoReplyEn: string;
  meta: Required<ContactFormConfigMeta>;
} {
  const raw = site.contact_form_config ?? site.contact_form;
  const metaRaw = (raw?.meta ?? {}) as ContactFormConfigMeta;

  return {
    autoReplyAr:
      raw?.ar?.auto_reply ||
      DEFAULT_PUBLIC_SITE_PAYLOAD.contact_form_config!.ar.auto_reply!,
    autoReplyEn:
      raw?.en?.auto_reply ||
      DEFAULT_PUBLIC_SITE_PAYLOAD.contact_form_config!.en.auto_reply!,
    meta: {
      show_company_field: metaRaw.show_company_field ?? DEFAULT_CONTACT_FORM_META.show_company_field,
      show_phone_field: metaRaw.show_phone_field ?? DEFAULT_CONTACT_FORM_META.show_phone_field,
      show_branches_field: metaRaw.show_branches_field ?? DEFAULT_CONTACT_FORM_META.show_branches_field,
      show_employees_field: metaRaw.show_employees_field ?? DEFAULT_CONTACT_FORM_META.show_employees_field,
      show_plan_selector: metaRaw.show_plan_selector ?? DEFAULT_CONTACT_FORM_META.show_plan_selector,
      notification_email: metaRaw.notification_email ?? DEFAULT_CONTACT_FORM_META.notification_email,
    },
  };
}

/**
 * Fetches live branding, CMS, contact form config, and public plans from Laravel Redis-cached endpoint.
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

    const incomingContact = json.data.contact_form_config ?? json.data.contact_form;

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
      contact_form: incomingContact ?? DEFAULT_PUBLIC_SITE_PAYLOAD.contact_form,
      contact_form_config: incomingContact ?? DEFAULT_PUBLIC_SITE_PAYLOAD.contact_form_config,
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
    throw new Error(json?.message || `تعذر إرسال الطلب (${response.status})`);
  }

  return json.data.ticket;
}

export interface QuoteRequestSubmissionPayload {
  inquiry_type?: 'quote_request' | 'demo_request' | 'enterprise_inquiry';
  name: string;
  email: string;
  phone?: string;
  company_name?: string;
  employees_count?: string;
  branches_count?: number;
  interested_plan_id?: string;
  subject?: string;
  message: string;
}

export async function submitPublicQuoteRequest(
  payload: QuoteRequestSubmissionPayload
): Promise<CreatedContactLead> {
  const response = await fetch(`${getPublicApiBaseUrl()}/public/quote-requests`, {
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
    data?: { lead?: CreatedContactLead };
  } | null;

  if (!response.ok || !json?.success || !json.data?.lead) {
    throw new Error(json?.message || `تعذر إرسال طلب عرض السعر (${response.status})`);
  }

  return json.data.lead;
}

export async function fetchCheckoutOptions(): Promise<PublicCheckoutOptions> {
  try {
    const response = await fetch(`${getPublicApiBaseUrl()}/public/checkout/options`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });

    const json = (await response.json().catch(() => null)) as {
      success?: boolean;
      data?: Partial<PublicCheckoutOptions>;
    } | null;

    if (!response.ok || !json?.success || !json.data) {
      return DEFAULT_CHECKOUT_OPTIONS;
    }

    return {
      vat_rate: json.data.vat_rate ?? DEFAULT_CHECKOUT_OPTIONS.vat_rate,
      plans:
        Array.isArray(json.data.plans) && json.data.plans.length > 0
          ? json.data.plans
          : DEFAULT_CHECKOUT_OPTIONS.plans,
      gateways:
        Array.isArray(json.data.gateways) && json.data.gateways.length > 0
          ? json.data.gateways
          : DEFAULT_CHECKOUT_OPTIONS.gateways,
    };
  } catch {
    return DEFAULT_CHECKOUT_OPTIONS;
  }
}

export async function createCheckoutSession(
  payload: {
    plan_id: string;
    billing_cycle: BillingCycle;
    gateway_code: string;
    payer_name?: string;
    payer_email?: string;
    payer_phone?: string;
    locale: WebLocale;
  },
  idempotencyKey: string
): Promise<CreateCheckoutSessionResult> {
  const response = await fetch(`${getPublicApiBaseUrl()}/public/checkout/sessions`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify({ ...payload, idempotency_key: idempotencyKey }),
  });

  const json = (await response.json().catch(() => null)) as {
    success?: boolean;
    message?: string;
    data?: CreateCheckoutSessionResult;
  } | null;

  if (!response.ok || !json?.success || !json.data?.session) {
    throw new Error(json?.message || `تعذر بدء عملية الدفع (${response.status})`);
  }

  return json.data;
}

export async function confirmCheckoutSession(
  sessionToken: string,
  payload: {
    payer_name?: string;
    payer_email?: string;
    payer_phone?: string;
  }
): Promise<ConfirmCheckoutSessionResult> {
  const response = await fetch(
    `${getPublicApiBaseUrl()}/public/checkout/sessions/${encodeURIComponent(sessionToken)}/confirm`,
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }
  );

  const json = (await response.json().catch(() => null)) as {
    success?: boolean;
    message?: string;
    data?: ConfirmCheckoutSessionResult;
  } | null;

  if (!response.ok || !json?.success || !json.data) {
    throw new Error(json?.message || `تعذر تأكيد الدفع (${response.status})`);
  }

  return json.data;
}

export async function uploadCheckoutBankReceipt(
  sessionToken: string,
  payload: {
    payer_name: string;
    payer_email: string;
    payer_phone?: string;
    receipt: File;
  }
): Promise<CheckoutSessionRecord> {
  const formData = new FormData();
  formData.append('payer_name', payload.payer_name);
  formData.append('payer_email', payload.payer_email);
  if (payload.payer_phone) {
    formData.append('payer_phone', payload.payer_phone);
  }
  formData.append('receipt', payload.receipt);

  const response = await fetch(
    `${getPublicApiBaseUrl()}/public/checkout/sessions/${encodeURIComponent(sessionToken)}/bank-receipt`,
    {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: formData,
    }
  );

  const json = (await response.json().catch(() => null)) as {
    success?: boolean;
    message?: string;
    data?: { session?: CheckoutSessionRecord };
  } | null;

  if (!response.ok || !json?.success || !json.data?.session) {
    throw new Error(json?.message || `تعذر رفع إيصال التحويل (${response.status})`);
  }

  return json.data.session;
}

export async function checkOnboardingSlug(slug: string): Promise<SlugAvailabilityResult> {
  const response = await fetch(
    `${getPublicApiBaseUrl()}/public/onboarding/check-slug?slug=${encodeURIComponent(slug)}`,
    {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    }
  );

  const json = (await response.json().catch(() => null)) as {
    success?: boolean;
    data?: SlugAvailabilityResult;
  } | null;

  if (!response.ok || !json?.success || !json.data) {
    return { slug, available: false, reason: 'invalid_format' };
  }

  return json.data;
}

export async function completeOnboarding(payload: {
  onboarding_token: string;
  company_name: string;
  company_name_ar?: string;
  company_name_en?: string;
  slug: string;
  industry_template:
    | 'services'
    | 'retail'
    | 'pharmacy'
    | 'fnb'
    | 'services_startup'
    | 'retail_pos'
    | 'fnb_restaurant';
  locale: WebLocale;
  currency?: string;
  vat_number?: string;
  cr_number?: string;
  admin_name: string;
  admin_email: string;
  admin_password: string;
}): Promise<CompleteOnboardingResult> {
  const response = await fetch(`${getPublicApiBaseUrl()}/public/onboarding/complete`, {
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
    errors?: Record<string, string[]>;
    data?: CompleteOnboardingResult;
  } | null;

  if (!response.ok || !json?.success || !json.data) {
    const firstErr = json?.errors ? Object.values(json.errors)[0]?.[0] : undefined;
    throw new Error(firstErr || json?.message || `تعذر إكمال تأسيس المنشأة (${response.status})`);
  }

  return json.data;
}
