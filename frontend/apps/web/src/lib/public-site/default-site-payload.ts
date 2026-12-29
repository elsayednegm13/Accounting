import type {
  CmsMediaMap,
  CmsSectionVisibility,
  ContactFormConfigMeta,
  PublicCheckoutOptions,
  PublicSeoConfig,
  PublicSitePayload,
} from './types';

export const DEFAULT_CONTACT_FORM_META: Required<ContactFormConfigMeta> = {
  show_company_field: true,
  show_phone_field: true,
  show_branches_field: true,
  show_employees_field: true,
  show_plan_selector: true,
  notification_email: 'support@store-accura.com',
};

export const DEFAULT_CMS_VISIBILITY: CmsSectionVisibility = {
  hero: true,
  trust_bar: true,
  sectors: true,
  features: true,
  modules: true,
  pricing: true,
  how_it_works: true,
  faq: true,
  contact: true,
  final_cta: true,
};

export const DEFAULT_CMS_MEDIA: CmsMediaMap = {
  hero_image: null,
  sector_retail: null,
  sector_pharmacy: null,
  sector_fnb: null,
  sector_services: null,
  og_image: null,
};

export const DEFAULT_CMS_SEO: PublicSeoConfig = {
  meta_title_ar: 'أكيورا ستور | منظومة المحاسبة والمخزون ونقاط البيع السحابية',
  meta_title_en: 'Accura Store | Cloud Accounting, Inventory & POS Platform',
  meta_description_ar:
    'أكيورا ستور — منظومة سحابية متكاملة لإدارة المبيعات، المخزون متعدد الفروع، نقاط البيع، المحاسبة، والفوترة الإلكترونية المعتمدة في المملكة والخليج.',
  meta_description_en:
    'Accura Store — Unified cloud platform for sales, multi-branch inventory, point of sale, accounting, and GCC e-invoicing.',
  keywords_ar:
    'أكيورا ستور, نظام محاسبة سحابي, نقاط البيع, كاشير مطاعم, إدارة المخزون, الفوترة الإلكترونية, السعودية',
  keywords_en:
    'Accura Store, cloud accounting, point of sale, inventory management, e-invoicing, Saudi Arabia, GCC',
  canonical_base_url: 'https://store-accura.com',
  og_image_url: null,
  twitter_handle: '@accurastore',
  google_site_verification: '',
  robots_index: true,
};

export const DEFAULT_PUBLIC_SITE_PAYLOAD: PublicSitePayload = {
  branding: {
    ar: {
      platform_name: 'أكيورا ستور',
      tagline: 'منظومة المحاسبة والمخزون ونقاط البيع السحابية المتكاملة',
    },
    en: {
      platform_name: 'Accura Store',
      tagline: 'Cloud Accounting, Inventory & POS Platform',
    },
    meta: {
      primary_color: '#0F766E',
      secondary_color: '#0284C7',
      accent_color: '#0284C7',
      logo_url: null,
      logo_light_url: null,
      logo_dark_url: null,
      favicon_url: null,
      og_image_url: null,
      radius: '0.75rem',
      vat_number: '310000000000003',
      cr_number: '',
      website_url: 'https://store-accura.com',
      support_email: 'support@store-accura.com',
    },
    logo_light_url: null,
    logo_dark_url: null,
    favicon_url: null,
    og_image_url: null,
  },
  seo: { ...DEFAULT_CMS_SEO },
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
        copyright: 'جميع الحقوق محفوظة © 2026 أكيورا ستور لإدارة الأعمال والمحاسبة ونقاط البيع.',
        address: 'الرياض، المملكة العربية السعودية',
        email: 'support@store-accura.com',
        phone: '+966 11 000 0000',
      },
      en: {
        copyright: '© 2026 Accura Store. All rights reserved.',
        address: 'Riyadh, Kingdom of Saudi Arabia',
        email: 'support@store-accura.com',
        phone: '+966 11 000 0000',
      },
    },
    seo: {
      ar: {
        title: DEFAULT_CMS_SEO.meta_title_ar,
        description: DEFAULT_CMS_SEO.meta_description_ar,
      },
      en: {
        title: DEFAULT_CMS_SEO.meta_title_en,
        description: DEFAULT_CMS_SEO.meta_description_en,
      },
    },
    visibility: { ...DEFAULT_CMS_VISIBILITY },
    media: { ...DEFAULT_CMS_MEDIA },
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
        account_name_ar: 'منصة أكيورا ستور السحابية',
        account_name_en: 'Accura Store Cloud Platform',
        iban: 'SA0380000000608010167519',
        account_number: '608010167519',
      },
    },
  ],
};
