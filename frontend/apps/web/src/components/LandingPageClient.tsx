'use client';

import * as React from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Boxes,
  Briefcase,
  Building2,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileSpreadsheet,
  HeartPulse,
  Layers,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Receipt,
  Send,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Truck,
  UtensilsCrossed,
  WifiOff,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { PriceDisplay } from './PriceDisplay';
import {
  applySiteBrandingToDocument,
  asGccCurrency,
  calculateYearlySavingsPercent,
  resolveContactFormConfig,
  submitPublicContact,
  submitPublicQuoteRequest,
  type BillingCycle,
  type CreatedContactLead,
  type CreatedWebsiteTicket,
  type PublicPlan,
  type PublicSitePayload,
  type WebLocale,
} from '../lib/public-site';
import { ShowcaseVisual } from './ShowcaseVisual';
import { SiteHeader } from './SiteHeader';

export interface LandingPageClientProps {
  initialSite: PublicSitePayload;
  disableToaster?: boolean;
}

type IndustryKey = 'retail' | 'pharmacy' | 'fnb' | 'services';
type ContactTabKey = 'contact' | 'quote';

interface IndustryItem {
  key: IndustryKey;
  image: string;
  recommendedPlanCode: string;
  icon: React.ComponentType<{ className?: string }>;
  tabAr: string;
  tabEn: string;
  badgeAr: string;
  badgeEn: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  bulletsAr: string[];
  bulletsEn: string[];
  metricLabelAr: string;
  metricLabelEn: string;
  metricValueAr: string;
  metricValueEn: string;
}

const INDUSTRIES: IndustryItem[] = [
  {
    key: 'retail',
    image: '/images/retail-pos-scene.jpg',
    recommendedPlanCode: 'business-pos',
    icon: Store,
    tabAr: 'متاجر التجزئة والسوبرماركت',
    tabEn: 'Retail & Supermarkets',
    badgeAr: 'الأسرع في نقاط البيع وإدارة الفروع',
    badgeEn: 'Built for High-Speed Checkout & Multi-Branch Retail',
    titleAr: 'كاشير سريع بالباركود ومخزون مترابط لحظة بلحظة',
    titleEn: 'Fast Barcode Checkout with Real-Time Multi-Branch Inventory',
    descriptionAr:
      'أتمم مبيعاتك خلال ثوانٍ مع دعم الدفع المقسّم بين النقد ومدى والبطاقات، إدارة المنتجات المتغيرة بالمقاسات والألوان، وطباعة ملصقات الباركود والجرد الذكي لكل فرع.',
    descriptionEn:
      'Complete sales in seconds with split cash and card payments, size and color variants, barcode label printing, and rapid branch stock counts.',
    bulletsAr: [
      'قراءة فورية بالباركود وتعليق الطلبات والدفع المقسّم',
      'إدارة المنتجات المتغيرة والباقات المجمّعة بمتوسط تكلفة دقيق',
      'جرد مخزني بالباركود مع ترحيل تلقائي لفروقات الجرد',
      'طباعة ملصقات الأسعار والباركود بجميع المقاسات الحرارية',
    ],
    bulletsEn: [
      'Instant barcode scanning, held orders, and split payments',
      'Product variants and kits with weighted average costing',
      'Drift-safe barcode inventory counts with automatic reconciliation',
      'Thermal and sheet barcode label printing in one click',
    ],
    metricLabelAr: 'زمن إتمام الفاتورة',
    metricLabelEn: 'Average Checkout Time',
    metricValueAr: 'أقل من 6 ثوانٍ',
    metricValueEn: 'Under 6 seconds',
  },
  {
    key: 'pharmacy',
    image: '/images/pharmacy-inventory-scene.jpg',
    recommendedPlanCode: 'business-pos',
    icon: HeartPulse,
    tabAr: 'الصيدليات والأغذية والمستلزمات',
    tabEn: 'Pharmacies & Food Stores',
    badgeAr: 'حماية ذكية ضد التلف وانتهاء الصلاحية',
    badgeEn: 'Smart Protection Against Stock Expiry & Waste',
    titleAr: 'تتبع دقيق للتشغيلات وتواريخ الانتهاء مع الصرف بالأقرب انتهاءً',
    titleEn: 'Batch & Expiry Tracking with Automatic Earliest-Expiry Dispatch',
    descriptionAr:
      'تحكّم بكل تشغيلة وتاريخ صلاحية عبر جميع فروعك؛ ينبّهك رادار الصلاحية مبكراً قبل 30 و60 و90 يوماً ويمنع بيع الأصناف المنتهية تلقائياً عند نقطة البيع.',
    descriptionEn:
      'Control every lot and expiration date across branches. The Expiry Radar alerts your team 30, 60, and 90 days ahead and automatically blocks expired sales at checkout.',
    bulletsAr: [
      'تتبّع إلزامي لرقم التشغيلة وتاريخ الانتهاء عند الاستلام والبيع',
      'صرف تلقائي بالأقرب انتهاءً أولاً لتقليل الهدر المخزني',
      'رادار تنبيهات الصلاحية المسبقة خلال 30 و60 و90 يوماً',
      'تحويلات مخزنية بين الفروع تحافظ على التشغيلة والتكلفة الأصلية',
    ],
    bulletsEn: [
      'Mandatory batch and expiry capture on purchase receipt and sale',
      'Automatic earliest-expiry-first allocation to eliminate waste',
      'Proactive 30, 60, and 90-day expiry radar alerts by branch',
      'Inter-branch transfers that preserve original batch and unit cost',
    ],
    metricLabelAr: 'تقليل الهدر من الصلاحية',
    metricLabelEn: 'Expiry Waste Reduction',
    metricValueAr: 'حتى 42%',
    metricValueEn: 'Up to 42%',
  },
  {
    key: 'fnb',
    image: '/images/retail-pos-scene.jpg',
    recommendedPlanCode: 'fnb-enterprise',
    icon: UtensilsCrossed,
    tabAr: 'المطاعم والكافيهات',
    tabEn: 'Restaurants & Cafes',
    badgeAr: 'تناغم فوري بين الكاشير والصالة والمطبخ',
    badgeEn: 'Real-Time Sync Between Counter, Tables & Kitchen',
    titleAr: 'إدارة الصالات والطاولات وشاشة مطبخ فورية دون أي تأخير',
    titleEn: 'Dining Halls, Table Management & Live Kitchen Display',
    descriptionAr:
      'صمّم صالاتك وطاولاتك، قدّم خيارات الإضافات والتعديلات للوجبات والمشروبات، وأرسل الطلبات لحظياً إلى شاشة المطبخ مع خصم المكونات وإصدار الإيصال الضريبي فوراً.',
    descriptionEn:
      'Manage dining rooms and tables, configure paid and free add-ons, route tickets instantaneously to kitchen stations, and deduct ingredients automatically.',
    bulletsAr: [
      'خريطة تفاعلية للصالات والطاولات لطلبات المحلي والسفري والتوصيل',
      'إضافات وتعديلات مرنة للوجبات والمشروبات بتسعير فوري',
      'شاشة مطبخ لحظية لتتبع مراحل التحضير حتى التسليم',
      'استمرار البيع وطباعة الإيصالات حتى عند انقطاع الاتصال بالإنترنت',
    ],
    bulletsEn: [
      'Interactive dining rooms for dine-in, takeaway, and delivery',
      'Flexible meal and beverage modifiers with instant pricing',
      'Live kitchen display tracking orders from queue to ready',
      'Uninterrupted ordering and thermal receipt printing without internet',
    ],
    metricLabelAr: 'تسريع تسليم الطلبات',
    metricLabelEn: 'Faster Kitchen Turnaround',
    metricValueAr: '+35% سرعة',
    metricValueEn: '+35% faster',
  },
  {
    key: 'services',
    image: '/images/hero-ecosystem.jpg',
    recommendedPlanCode: 'startup-services',
    icon: Briefcase,
    tabAr: 'الشركات الناشئة والخدمات',
    tabEn: 'Startups & Service Firms',
    badgeAr: 'وضوح مالي كامل للمؤسسين والمدراء الماليين',
    badgeEn: 'Executive Financial Clarity for Founders & CFOs',
    titleAr: 'من عرض السعر إلى التحصيل وتقارير ربحية المشاريع بضغطة زر',
    titleEn: 'From Proposal to Collection and Project Profitability in One Click',
    descriptionAr:
      'أصدر عروض أسعار احترافية وحوّلها إلى فواتير ضريبية معتمدة فوراً، وتابع السيولة النقدية ومعدل المصروف الشهري وجاري الشركاء وربحية مراكز التكلفة بلغة أعمال واضحة.',
    descriptionEn:
      'Send polished proposals, convert approved quotes to tax invoices in one click, monitor cash burn and partner accounts, and compare cost-center profitability effortlessly.',
    bulletsAr: [
      'تحويل عروض الأسعار المعتمدة إلى فواتير ضريبية في ثانية واحدة',
      'تتبع أعمار الديون وتحصيلات العملاء ومصروفات الموردين',
      'وضع مزدوج: عرض تنفيذي مبسّط للمؤسس وعرض تفصيلي للمحاسب',
      'تقارير قائمة الدخل مفلترة حسب مركز التكلفة أو الفرع',
    ],
    bulletsEn: [
      'Convert approved quotes into compliant tax invoices instantly',
      'Track receivables aging, customer payments, and supplier bills',
      'Dual workspace view tailored for founders and accountants alike',
      'Income statements filtered by cost center, project, or branch',
    ],
    metricLabelAr: 'توفير وقت الإقفال الشهري',
    metricLabelEn: 'Monthly Close Time Saved',
    metricValueAr: '70% أقل وقت',
    metricValueEn: '70% faster',
  },
];

const FEATURE_LABELS: Record<string, { ar: string; en: string }> = {
  accounting_core: { ar: 'المحاسبة والفوترة الإلكترونية المعتمدة', en: 'Automated Accounting & E-Invoicing' },
  pos_retail: { ar: 'نقاط البيع السريعة لمتاجر التجزئة', en: 'High-Speed Retail Point of Sale' },
  pos_fnb: { ar: 'إدارة المطاعم والطاولات وشاشة المطبخ', en: 'Restaurants, Tables & Kitchen Screen' },
  inventory: { ar: 'إدارة المخزون متعدد الفروع والصلاحية', en: 'Multi-Branch Inventory & Expiry Radar' },
  internal_chat: { ar: 'المحادثات الداخلية ومتابعة الفريق', en: 'Team Messaging & Activity Notes' },
  custom_print_templates: { ar: 'استوديو تصميم قوالب الفواتير والإيصالات', en: 'Custom Invoice & Receipt Print Studio' },
  excel_io: { ar: 'استيراد وتصدير جداول إكسل الذكي', en: 'Smart Spreadsheet Import & Export' },
};

export function LandingPageClient({
  initialSite,
  disableToaster = false,
}: LandingPageClientProps): React.JSX.Element {
  const reducedMotion = useReducedMotion();
  const [locale, setLocale] = React.useState<WebLocale>('ar');
  const [dark, setDark] = React.useState(false);
  const [billingCycle, setBillingCycle] = React.useState<BillingCycle>('monthly');
  const [activeIndustry, setActiveIndustry] = React.useState<IndustryKey>('retail');
  const [openFaqIdx, setOpenFaqIdx] = React.useState<number>(0);
  const [activeFormTab, setActiveFormTab] = React.useState<ContactTabKey>('contact');

  // Direct Contact Form State (POST /api/v1/public/contact)
  const [contactSubmitting, setContactSubmitting] = React.useState(false);
  const [createdTicket, setCreatedTicket] = React.useState<CreatedWebsiteTicket | null>(null);
  const [contactForm, setContactForm] = React.useState({
    requester_name: '',
    requester_email: '',
    requester_phone: '',
    requester_company: '',
    department: 'sales' as 'sales' | 'technical' | 'billing' | 'accounting_support' | 'general',
    subject: '',
    message: '',
  });

  // Quote Request Form State (POST /api/v1/public/quote-requests)
  const [quoteSubmitting, setQuoteSubmitting] = React.useState(false);
  const [createdLead, setCreatedLead] = React.useState<CreatedContactLead | null>(null);
  const [quoteForm, setQuoteForm] = React.useState({
    name: '',
    email: '',
    phone: '',
    company_name: '',
    branches_count: '3',
    employees_count: '10-25',
    interested_plan_id: initialSite.plans[1]?.id ?? initialSite.plans[0]?.id ?? '',
    subject: '',
    message: '',
  });

  const isAr = locale === 'ar';
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  React.useEffect(() => {
    applySiteBrandingToDocument(initialSite, locale, dark);
  }, [initialSite, locale, dark]);

  const branding = initialSite.branding[locale];
  const hero = initialSite.cms.hero[locale];
  const faq = initialSite.cms.faq[locale];
  const footer = initialSite.cms.footer[locale];
  const contactConfig = React.useMemo(() => resolveContactFormConfig(initialSite), [initialSite]);

  const selectedIndustry =
    INDUSTRIES.find((item) => item.key === activeIndustry) ?? INDUSTRIES[0]!;

  const maxYearlySavings = React.useMemo(() => {
    return initialSite.plans.reduce((best, plan) => {
      const pct = calculateYearlySavingsPercent(plan.price_monthly, plan.price_yearly);
      return pct > best ? pct : best;
    }, 0);
  }, [initialSite.plans]);

  const jumpToQuoteRequest = (planId?: string) => {
    setActiveFormTab('quote');
    setCreatedLead(null);
    if (planId) {
      setQuoteForm((prev) => ({ ...prev, interested_plan_id: planId }));
    }
    const target = document.getElementById('quote-request');
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleContactSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setContactSubmitting(true);
    try {
      const ticket = await submitPublicContact({
        requester_name: contactForm.requester_name.trim(),
        requester_email: contactForm.requester_email.trim(),
        requester_phone: contactForm.requester_phone.trim() || undefined,
        requester_company: contactForm.requester_company.trim() || undefined,
        department: contactForm.department,
        subject: contactForm.subject.trim(),
        message: contactForm.message.trim(),
      });
      setCreatedTicket(ticket);
      setContactForm({
        requester_name: '',
        requester_email: '',
        requester_phone: '',
        requester_company: '',
        department: 'sales',
        subject: '',
        message: '',
      });
      if (!disableToaster) {
        toast.success(
          isAr
            ? `تم استلام رسالتك بنجاح برقم مرجعي ${ticket.ticket_number}`
            : `Message received successfully with reference ${ticket.ticket_number}`
        );
      }
    } catch (err) {
      if (!disableToaster) {
        toast.error(err instanceof Error ? err.message : isAr ? 'تعذر إرسال الطلب' : 'Failed to submit request');
      }
    } finally {
      setContactSubmitting(false);
    }
  };

  const handleQuoteSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setQuoteSubmitting(true);
    try {
      const parsedBranches = Number.parseInt(quoteForm.branches_count, 10);
      const isUuidPlan = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        quoteForm.interested_plan_id
      );

      const lead = await submitPublicQuoteRequest({
        inquiry_type: 'quote_request',
        name: quoteForm.name.trim(),
        email: quoteForm.email.trim(),
        phone: quoteForm.phone.trim() || undefined,
        company_name: quoteForm.company_name.trim() || undefined,
        branches_count: Number.isFinite(parsedBranches) && parsedBranches > 0 ? parsedBranches : undefined,
        employees_count: quoteForm.employees_count || undefined,
        interested_plan_id: isUuidPlan ? quoteForm.interested_plan_id : undefined,
        subject:
          quoteForm.subject.trim() ||
          (isAr ? 'طلب عرض سعر مخصص للمنشأة' : 'Custom Business Quote Request'),
        message: quoteForm.message.trim(),
      });
      setCreatedLead(lead);
      setQuoteForm((prev) => ({
        ...prev,
        name: '',
        email: '',
        phone: '',
        company_name: '',
        subject: '',
        message: '',
      }));
      if (!disableToaster) {
        toast.success(
          isAr
            ? `تم استلام طلب عرض السعر بنجاح برقم ${lead.lead_number}`
            : `Quote request submitted with reference ${lead.lead_number}`
        );
      }
    } catch (err) {
      if (!disableToaster) {
        toast.error(
          err instanceof Error ? err.message : isAr ? 'تعذر إرسال طلب عرض السعر' : 'Failed to submit quote request'
        );
      }
    } finally {
      setQuoteSubmitting(false);
    }
  };

  const getRecommendedPlanId = (code: string): string | undefined =>
    initialSite.plans.find((p) => p.code === code)?.id ?? initialSite.plans[0]?.id;

  const isPopularPlan = (plan: PublicPlan, idx: number): boolean =>
    plan.code === 'business-pos' || (initialSite.plans.length === 3 && idx === 1);

  return (
    <div className="min-h-screen bg-surface-canvas text-ink-primary">
      {!disableToaster && (
        <Toaster
          position={isAr ? 'top-left' : 'top-right'}
          dir={isAr ? 'rtl' : 'ltr'}
          richColors
        />
      )}

      {/* 1. Glass Sticky Navbar */}
      <SiteHeader
        site={initialSite}
        locale={locale}
        dark={dark}
        onToggleLocale={() => setLocale((prev) => (prev === 'ar' ? 'en' : 'ar'))}
        onToggleDark={() => setDark((prev) => !prev)}
      />

      <main>
        {/* 2. Flagship Hero Section */}
        <section className="hero-mesh relative overflow-hidden border-b border-edge-subtle/70 pb-20 pt-12 lg:pb-28 lg:pt-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
              {/* Hero Narrative */}
              <motion.div
                initial={reducedMotion ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45 }}
                className="space-y-6 text-start lg:col-span-6"
              >
                <div className="inline-flex items-center gap-2 rounded-full border border-brand-primary/20 bg-brand-primary-soft px-3.5 py-1.5 text-xs font-semibold text-brand-primary-soft-foreground shadow-xs">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>
                    {hero.badge ||
                      (isAr
                        ? 'متوافق مع متطلبات الفوترة الإلكترونية في المملكة والخليج'
                        : 'Compliant with Saudi & GCC E-Invoicing Standards')}
                  </span>
                </div>

                <h1 className="text-3xl font-extrabold leading-[1.2] tracking-tight text-ink-primary sm:text-5xl">
                  {hero.title ||
                    (isAr
                      ? 'منظومة واحدة تدير مبيعاتك ومخزونك ومحاسبتك بدقة لحظية'
                      : 'One Unified Platform for Sales, Inventory, Point of Sale, and Accounting')}
                </h1>

                <p className="max-w-xl text-base leading-relaxed text-ink-secondary sm:text-lg">
                  {hero.subtitle || branding.tagline}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    href="/checkout"
                    data-testid="hero-primary-cta"
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-brand-primary px-6 text-sm font-bold text-brand-primary-foreground shadow-lg shadow-brand-primary/20 transition-all hover:bg-brand-primary-hover"
                  >
                    <span>{hero.primary_cta || (isAr ? 'ابدأ اشتراكك الآن' : 'Start Your Subscription')}</span>
                    <ArrowIcon className="h-4 w-4" />
                  </Link>

                  <button
                    type="button"
                    data-testid="hero-quote-cta"
                    onClick={() => jumpToQuoteRequest()}
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-edge-strong bg-surface-card px-6 text-sm font-semibold text-ink-primary shadow-xs transition-colors hover:bg-surface-muted cursor-pointer"
                  >
                    <MessageSquare className="h-4 w-4 text-brand-primary" />
                    <span>{hero.secondary_cta || (isAr ? 'اطلب عرض سعر' : 'Request a Custom Quote')}</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs font-medium text-ink-secondary">
                  {(hero.highlights ?? []).slice(0, 3).map((item) => (
                    <span key={item} className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span>{item}</span>
                    </span>
                  ))}
                </div>
              </motion.div>

              {/* Hero Visual Ecosystem + Floating Glass Cards */}
              <div className="relative lg:col-span-6">
                <ShowcaseVisual
                  src="/images/hero-ecosystem.jpg"
                  alt={isAr ? 'منظومة المبيعات والمخزون والمحاسبة السحابية' : 'Unified Cloud Commerce & Accounting Ecosystem'}
                  fallbackTitle={branding.platform_name}
                  fallbackSubtitle={
                    isAr
                      ? 'المبيعات والمخزون ونقاط البيع والمحاسبة في شاشة واحدة متكاملة'
                      : 'Sales, Inventory, Checkout & Accounting Unified'
                  }
                  aspectClassName="aspect-[16/11]"
                  priority
                />

                {/* Floating KPI Card 1 — Synced Daily Sales */}
                <motion.div
                  initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                  animate={
                    reducedMotion
                      ? { opacity: 1 }
                      : { opacity: 1, y: [0, -5, 0] }
                  }
                  transition={
                    reducedMotion
                      ? { duration: 0.2 }
                      : { duration: 5.5, repeat: Infinity, ease: 'easeInOut' }
                  }
                  className="glass-surface absolute -top-4 start-3 hidden max-w-[230px] rounded-2xl border border-edge-subtle/90 p-3.5 shadow-xl sm:block"
                >
                  <div className="flex items-center gap-2 text-xs font-medium text-ink-muted">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    <span>{isAr ? 'مبيعات اليوم المتزامنة' : 'Synced Daily Sales'}</span>
                  </div>
                  <p className="mt-1.5 text-lg font-extrabold text-ink-primary tabular-nums">
                    <PriceDisplay amount="48750.00" currency="SAR" locale={locale} />
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    {isAr ? '+18.4% مقارنة بالأمس' : '+18.4% vs yesterday'}
                  </p>
                </motion.div>

                {/* Floating KPI Card 2 — Expiry Radar */}
                <motion.div
                  initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                  animate={
                    reducedMotion
                      ? { opacity: 1 }
                      : { opacity: 1, y: [0, 5, 0] }
                  }
                  transition={
                    reducedMotion
                      ? { duration: 0.2 }
                      : { duration: 6.2, repeat: Infinity, ease: 'easeInOut', delay: 0.5 }
                  }
                  className="glass-surface absolute -bottom-5 end-3 hidden max-w-[245px] rounded-2xl border border-edge-subtle/90 p-3.5 shadow-xl sm:block"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                    <span>{isAr ? 'تنبيه رادار الصلاحية والمخزون' : 'Expiry & Stock Radar Alert'}</span>
                  </div>
                  <p className="mt-1 text-xs text-ink-secondary">
                    {isAr
                      ? '3 تشغيلات قريبة الانتهاء — تم ترتيب الصرف بالأقرب انتهاءً تلقائياً'
                      : '3 lots expiring soon — earliest-expiry dispatch active'}
                  </p>
                </motion.div>

                {/* Floating KPI Card 3 — VAT Return Ready */}
                <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-edge-subtle bg-surface-card/95 px-4 py-3 shadow-sm sm:mx-6">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      <Receipt className="h-4 w-4" />
                    </div>
                    <div className="text-start">
                      <p className="text-xs font-bold text-ink-primary">
                        {isAr ? 'الإقرار الضريبي جاهز بضغطة زر' : 'VAT Return Ready in One Click'}
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        {isAr ? 'المبيعات والمشتريات والقيود متطابقة 100%' : 'Sales, purchases & ledger 100% reconciled'}
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    100%
                  </span>
                </div>
              </div>
            </div>

            {/* Trust & Milestone Strip */}
            <div className="mt-14 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  icon: Sparkles,
                  title: isAr ? 'تشغيل فوري خلال دقائق' : 'Launch in Minutes',
                  sub: isAr ? 'دليل حسابات وضرائب جاهزة لنشاطك' : 'Preconfigured accounts & tax rules',
                },
                {
                  icon: Boxes,
                  title: isAr ? 'فروع ومخازن مترابطة' : 'Connected Branches',
                  sub: isAr ? 'تحويلات وجرد بمتوسط تكلفة لحظي' : 'Live transfers, stocktakes & costing',
                },
                {
                  icon: WifiOff,
                  title: isAr ? 'عمل متواصل دون انقطاع' : 'Zero-Downtime Checkout',
                  sub: isAr ? 'مبيعات وإيصالات فورية حتى بلا إنترنت' : 'Keep selling even when internet drops',
                },
                {
                  icon: BarChart3,
                  title: isAr ? 'تقارير مالية وضريبية لحظية' : 'Instant Financial Reports',
                  sub: isAr ? 'قائمة دخل وميزانية وإقرار ضريبي فوري' : 'Balance sheet, P&L & VAT returns live',
                },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div
                    key={stat.title}
                    className="flex items-start gap-3 rounded-2xl border border-edge-subtle bg-surface-card/85 p-4 shadow-xs"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-primary-soft text-brand-primary">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 text-start">
                      <p className="text-sm font-bold text-ink-primary">{stat.title}</p>
                      <p className="mt-0.5 text-xs text-ink-secondary">{stat.sub}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 3. Interactive Industry Showcase */}
        <section id="industries" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-primary-soft px-3.5 py-1 text-xs font-semibold text-brand-primary-soft-foreground">
              <Building2 className="h-3.5 w-3.5" />
              <span>{isAr ? 'حلول متخصصة لكل قطاع' : 'Tailored to Every Commerce Vertical'}</span>
            </span>
            <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-ink-primary sm:text-4xl">
              {isAr ? 'مصمّم ليناسب نشاطك التجاري بدقة' : 'Designed Around How Your Business Operates'}
            </h2>
            <p className="mt-3 text-sm text-ink-secondary sm:text-base">
              {isAr
                ? 'اختر قطاعك التجاري لاستكشاف كيف تتكيّف المنظومة تلقائياً مع طريقة عملك من اليوم الأول.'
                : 'Select your industry to see how the platform adapts automatically to your workflows from day one.'}
            </p>
          </div>

          {/* Sector Tabs */}
          <div
            role="tablist"
            aria-label={isAr ? 'القطاعات التجارية' : 'Business Industries'}
            className="mt-10 grid grid-cols-2 gap-2.5 lg:grid-cols-4"
          >
            {INDUSTRIES.map((industry) => {
              const Icon = industry.icon;
              const isActive = industry.key === activeIndustry;
              return (
                <button
                  key={industry.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-testid={`industry-tab-${industry.key}`}
                  onClick={() => setActiveIndustry(industry.key)}
                  className={`flex items-center justify-center gap-2 rounded-2xl border px-4 py-3.5 text-xs font-bold transition-all cursor-pointer sm:text-sm ${
                    isActive
                      ? 'border-brand-primary bg-brand-primary text-brand-primary-foreground shadow-md shadow-brand-primary/20'
                      : 'border-edge-subtle bg-surface-card text-ink-secondary hover:border-brand-primary/40 hover:text-ink-primary'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{isAr ? industry.tabAr : industry.tabEn}</span>
                </button>
              );
            })}
          </div>

          {/* Animated Sector Detail Card */}
          <div className="mt-8">
            <AnimatePresence mode="wait">
              <motion.div
                key={selectedIndustry.key}
                initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? undefined : { opacity: 0, y: -10 }}
                transition={{ duration: 0.28 }}
                data-testid={`industry-panel-${selectedIndustry.key}`}
                className="grid grid-cols-1 items-center gap-8 rounded-3xl border border-edge-subtle bg-surface-card p-6 shadow-sm lg:grid-cols-12 lg:p-8"
              >
                <div className="space-y-5 text-start lg:col-span-6">
                  <div className="inline-flex items-center gap-2 rounded-full bg-surface-muted px-3 py-1 text-xs font-semibold text-brand-primary">
                    <span>{isAr ? selectedIndustry.badgeAr : selectedIndustry.badgeEn}</span>
                  </div>

                  <h3 className="text-2xl font-extrabold leading-snug text-ink-primary sm:text-3xl">
                    {isAr ? selectedIndustry.titleAr : selectedIndustry.titleEn}
                  </h3>

                  <p className="text-sm leading-relaxed text-ink-secondary sm:text-base">
                    {isAr ? selectedIndustry.descriptionAr : selectedIndustry.descriptionEn}
                  </p>

                  <ul className="space-y-3 pt-1">
                    {(isAr ? selectedIndustry.bulletsAr : selectedIndustry.bulletsEn).map((bullet) => (
                      <li key={bullet} className="flex items-start gap-2.5 text-sm text-ink-primary">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                          <Check className="h-3.5 w-3.5" />
                        </span>
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="flex flex-wrap items-center gap-3 pt-3">
                    <Link
                      href={`/checkout?plan=${encodeURIComponent(
                        getRecommendedPlanId(selectedIndustry.recommendedPlanCode) ?? ''
                      )}&cycle=${billingCycle}`}
                      className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand-primary px-5 text-sm font-bold text-brand-primary-foreground shadow-sm transition-colors hover:bg-brand-primary-hover"
                    >
                      <span>{isAr ? 'ابدأ بهذا القطاع الآن' : 'Start with This Setup'}</span>
                      <ArrowIcon className="h-4 w-4" />
                    </Link>

                    <div className="rounded-xl border border-edge-subtle bg-surface-muted/70 px-4 py-2 text-start">
                      <p className="text-[11px] text-ink-muted">
                        {isAr ? selectedIndustry.metricLabelAr : selectedIndustry.metricLabelEn}
                      </p>
                      <p className="text-sm font-extrabold text-brand-primary tabular-nums">
                        {isAr ? selectedIndustry.metricValueAr : selectedIndustry.metricValueEn}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <ShowcaseVisual
                    src={selectedIndustry.image}
                    alt={isAr ? selectedIndustry.titleAr : selectedIndustry.titleEn}
                    fallbackTitle={isAr ? selectedIndustry.tabAr : selectedIndustry.tabEn}
                    fallbackSubtitle={isAr ? selectedIndustry.badgeAr : selectedIndustry.badgeEn}
                    aspectClassName="aspect-[16/10]"
                  />
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </section>

        {/* 4. Interactive Bento Grid */}
        <section
          id="features"
          className="border-y border-edge-subtle/80 bg-surface-muted/40 py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-3xl text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-primary-soft px-3.5 py-1 text-xs font-semibold text-brand-primary-soft-foreground">
                <Layers className="h-3.5 w-3.5" />
                <span>{isAr ? 'قدرات متكاملة في قلب واحد' : 'Core Platform Capabilities'}</span>
              </span>
              <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-ink-primary sm:text-4xl">
                {initialSite.cms.features[locale].title ||
                  (isAr
                    ? 'كل ما تحتاجه لإدارة مبيعاتك ومخزونك ومحاسبتك بثقة'
                    : 'Everything You Need to Run Sales, Stock & Finance with Confidence')}
              </h2>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Bento Card 1 — Automated Background Accounting (Wide 7 cols) */}
              <div className="flex flex-col justify-between rounded-3xl border border-edge-subtle bg-surface-card p-6 shadow-xs transition-shadow hover:shadow-md lg:col-span-7">
                <div className="text-start">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-primary-soft text-brand-primary">
                    <Calculator className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-xl font-extrabold text-ink-primary">
                    {isAr ? 'محاسبة تعمل تلقائياً في الخلفية' : 'Accounting That Runs Automatically Behind the Scenes'}
                  </h3>
                  <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-secondary">
                    {isAr
                      ? 'كل فاتورة مبيعات، مشتريات، مصروف، أو إغلاق وردية كاشير يُنشئ قيداً محاسبياً متوازناً ويُحدّث الأرصدة والضريبة والتقارير المالية فوراً بلا أي جهد يدوي.'
                      : 'Every sale, supplier bill, expense, or cashier shift close automatically produces balanced accounting entries and updates live statements with zero manual rework.'}
                  </p>
                </div>

                <div className="mt-6 grid grid-cols-1 gap-3 rounded-2xl border border-edge-subtle bg-surface-canvas p-4 sm:grid-cols-3">
                  <div>
                    <p className="text-[11px] font-medium text-ink-muted">
                      {isAr ? 'إجمالي المبيعات الشهرية' : 'Monthly Revenue'}
                    </p>
                    <p className="mt-1 text-base font-extrabold text-ink-primary tabular-nums">
                      <PriceDisplay amount="342800.00" currency="SAR" locale={locale} />
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-ink-muted">
                      {isAr ? 'ضريبة القيمة المضافة المستحقة' : 'Net VAT Payable'}
                    </p>
                    <p className="mt-1 text-base font-extrabold text-brand-primary tabular-nums">
                      <PriceDisplay amount="38420.00" currency="SAR" locale={locale} />
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-ink-muted">
                      {isAr ? 'حالة توازن الدفاتر' : 'Ledger Integrity'}
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-bold text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{isAr ? 'متوازن 100%' : '100% Balanced'}</span>
                    </p>
                  </div>
                </div>
              </div>

              {/* Bento Card 2 — Multi-Branch Inventory & Smart Transfers (5 cols) */}
              <div className="flex flex-col justify-between rounded-3xl border border-edge-subtle bg-surface-card p-6 shadow-xs transition-shadow hover:shadow-md lg:col-span-5">
                <div className="text-start">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                    <Boxes className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-xl font-extrabold text-ink-primary">
                    {isAr ? 'مخزون متعدد الفروع وتحويلات ذكية' : 'Multi-Branch Stock & Smart Transfers'}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                    {isAr
                      ? 'اعرف رصيد كل فرع لحظياً، نفّذ التحويلات بخطوتين مع متابعة البضاعة في الطريق أو تحويل فوري، وأنجز الجرد بالباركود مع تسوية تلقائية.'
                      : 'Monitor real-time stock by branch, move goods via two-step in-transit or instant transfers, and finish barcode counts with automatic adjustments.'}
                  </p>
                </div>

                <div className="mt-6 flex flex-wrap gap-2">
                  {[
                    {
                      label: isAr ? 'متوفر وسليم' : 'Healthy Stock',
                      cls: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
                    },
                    {
                      label: isAr ? 'منخفض المخزون' : 'Low Stock Alert',
                      cls: 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
                    },
                    {
                      label: isAr ? 'بضاعة في الطريق' : 'In Transit',
                      cls: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
                    },
                    {
                      label: isAr ? 'رادار الصلاحية' : 'Expiry Radar',
                      cls: 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
                    },
                  ].map((pill) => (
                    <span
                      key={pill.label}
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${pill.cls}`}
                    >
                      {pill.label}
                    </span>
                  ))}
                </div>
              </div>

              {/* Bento Card 3 — Always-On Cashier (4 cols) */}
              <div className="rounded-3xl border border-edge-subtle bg-surface-card p-6 text-start shadow-xs transition-shadow hover:shadow-md lg:col-span-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-400">
                  <ShoppingBag className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-extrabold text-ink-primary">
                  {isAr ? 'كاشير لا يتوقف حتى لو انقطع الإنترنت' : 'Checkout That Never Stops Even Without Internet'}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                  {isAr
                    ? 'واصل البيع وإصدار الإيصالات الضريبية الحرارية برمز الاستجابة الضريبي فورياً، وتُرفع جميع العمليات تلقائياً فور عودة الشبكة دون أي تكرار.'
                    : 'Keep ringing up customers and printing compliant thermal tax receipts without interruption, with automatic deduplicated upload once back online.'}
                </p>
              </div>

              {/* Bento Card 4 — Purchasing & Suppliers Cycle (4 cols) */}
              <div className="rounded-3xl border border-edge-subtle bg-surface-card p-6 text-start shadow-xs transition-shadow hover:shadow-md lg:col-span-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/12 text-amber-600 dark:text-amber-400">
                  <Truck className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-extrabold text-ink-primary">
                  {isAr ? 'دورة مشتريات وموردين مكتملة' : 'End-to-End Purchasing & Supplier Ledger'}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                  {isAr
                    ? 'أنشئ أوامر الشراء، حوّلها إلى فواتير استلام مخزنية تحدّث متوسط التكلفة تلقائياً، أدر مرتجعات المشتريات، وتابع كشف حساب وأعمار ديون الموردين.'
                    : 'Issue purchase orders, receive supplier bills that update average cost automatically, process purchase returns, and review supplier aging statements.'}
                </p>
              </div>

              {/* Bento Card 5 — Print Studio & Tax Reports (4 cols) */}
              <div className="rounded-3xl border border-edge-subtle bg-surface-card p-6 text-start shadow-xs transition-shadow hover:shadow-md lg:col-span-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-500/12 text-violet-600 dark:text-violet-400">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-extrabold text-ink-primary">
                  {isAr ? 'استوديو قوالب الطباعة والتقارير الضريبية' : 'Custom Print Studio & Tax Reporting'}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                  {isAr
                    ? 'خصّص قوالب فواتيرك وإيصالاتك بشعار وألوان وختم منشأتك بالسحب والإفلات، واستخرج تقاريرك المالية والضريبية وجداول إكسل بضغطة زر.'
                    : 'Design branded invoices and receipts with drag-and-drop blocks, add your stamp and signature, and export financial statements and spreadsheets effortlessly.'}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Live Pricing Section */}
        <section id="pricing" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-primary-soft px-3.5 py-1 text-xs font-semibold text-brand-primary-soft-foreground">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{isAr ? 'باقات واضحة وشفافة بلا رسوم مخفية' : 'Transparent Plans Built to Scale'}</span>
            </span>
            <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-ink-primary sm:text-4xl">
              {isAr ? 'اختر الباقة المناسبة لحجم نشاطك' : 'Choose the Right Plan for Your Business'}
            </h2>
            <p className="mt-3 text-sm text-ink-secondary sm:text-base">
              {isAr
                ? 'ابدأ اشتراكك فوراً وادخل إلى نظامك خلال دقائق — مع إمكانية الترقية في أي وقت مع نمو فروعك.'
                : 'Subscribe and launch your live workspace in minutes — upgrade seamlessly anytime as your branches grow.'}
            </p>

            {/* Monthly / Yearly Toggle */}
            <div className="mt-7 inline-flex items-center rounded-2xl border border-edge-subtle bg-surface-card p-1.5 shadow-xs">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`rounded-xl px-5 py-2 text-sm font-semibold transition-all cursor-pointer ${
                  billingCycle === 'monthly'
                    ? 'bg-brand-primary text-brand-primary-foreground shadow-xs'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                {isAr ? 'شهري' : 'Monthly'}
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('yearly')}
                className={`inline-flex items-center gap-2 rounded-xl px-5 py-2 text-sm font-semibold transition-all cursor-pointer ${
                  billingCycle === 'yearly'
                    ? 'bg-brand-primary text-brand-primary-foreground shadow-xs'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                <span>{isAr ? 'سنوي' : 'Yearly'}</span>
                {maxYearlySavings > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                      billingCycle === 'yearly'
                        ? 'bg-white/20 text-white'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {isAr ? `وفّر ${maxYearlySavings}%` : `Save ${maxYearlySavings}%`}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Live Plans Grid */}
          <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {initialSite.plans.map((plan, idx) => {
              const popular = isPopularPlan(plan, idx);
              const price = billingCycle === 'yearly' ? plan.price_yearly : plan.price_monthly;
              const currency = asGccCurrency(plan.currency);
              const enabledFeatures = Object.entries(plan.features || {}).filter(([, on]) => Boolean(on));

              return (
                <div
                  key={plan.id}
                  data-testid={`plan-card-${plan.code}`}
                  className={`relative flex flex-col rounded-3xl border bg-surface-card p-7 text-start transition-all ${
                    popular
                      ? 'border-brand-primary shadow-xl shadow-brand-primary/10 ring-2 ring-brand-primary/20'
                      : 'border-edge-subtle shadow-xs hover:border-brand-primary/40 hover:shadow-md'
                  }`}
                >
                  {popular && (
                    <span className="absolute -top-3.5 start-6 inline-flex items-center gap-1 rounded-full bg-brand-primary px-3.5 py-1 text-xs font-bold text-brand-primary-foreground shadow-sm">
                      <Sparkles className="h-3 w-3" />
                      <span>{isAr ? 'الأكثر طلباً' : 'Most Popular'}</span>
                    </span>
                  )}

                  <div>
                    <h3 className="text-xl font-extrabold text-ink-primary">
                      {isAr ? plan.name_ar : plan.name_en}
                    </h3>
                    <p className="mt-2 min-h-[2.75rem] text-sm leading-relaxed text-ink-secondary">
                      {isAr ? plan.description_ar : plan.description_en}
                    </p>
                  </div>

                  <div className="mt-6 flex items-baseline gap-2 border-b border-edge-subtle pb-6">
                    <span
                      data-testid={`plan-price-${plan.code}`}
                      className="text-3xl font-extrabold tracking-tight text-ink-primary tabular-nums"
                    >
                      <PriceDisplay amount={price} currency={currency} locale={locale} />
                    </span>
                    <span className="text-xs font-medium text-ink-muted">
                      / {billingCycle === 'yearly' ? (isAr ? 'سنوياً' : 'year') : (isAr ? 'شهرياً' : 'month')}
                    </span>
                  </div>

                  {/* Quotas summary */}
                  <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl bg-surface-muted/70 p-3 text-center">
                    <div>
                      <p className="text-sm font-extrabold text-ink-primary tabular-nums">
                        {plan.quotas?.max_users ?? '—'}
                      </p>
                      <p className="text-[11px] text-ink-muted">{isAr ? 'مستخدمين' : 'Users'}</p>
                    </div>
                    <div>
                      <p className="text-sm font-extrabold text-ink-primary tabular-nums">
                        {plan.quotas?.max_branches ?? '—'}
                      </p>
                      <p className="text-[11px] text-ink-muted">{isAr ? 'فروع' : 'Branches'}</p>
                    </div>
                    <div>
                      <p className="text-sm font-extrabold text-ink-primary tabular-nums">
                        {plan.quotas?.max_registers ?? 0}
                      </p>
                      <p className="text-[11px] text-ink-muted">{isAr ? 'نقاط بيع' : 'Registers'}</p>
                    </div>
                  </div>

                  {/* Pure Business Feature List */}
                  <ul className="mt-5 flex-1 space-y-2.5 text-sm text-ink-secondary">
                    {enabledFeatures.map(([featureKey]) => {
                      const label = FEATURE_LABELS[featureKey];
                      if (!label) {
                        return null;
                      }
                      return (
                        <li key={featureKey} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          <span>{isAr ? label.ar : label.en}</span>
                        </li>
                      );
                    })}
                  </ul>

                  <div className="mt-7 space-y-2.5">
                    <Link
                      href={`/checkout?plan=${encodeURIComponent(plan.id)}&cycle=${billingCycle}`}
                      data-testid={`plan-subscribe-${plan.code}`}
                      className={`inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-bold transition-all ${
                        popular
                          ? 'bg-brand-primary text-brand-primary-foreground shadow-md shadow-brand-primary/20 hover:bg-brand-primary-hover'
                          : 'border border-edge-strong bg-surface-canvas text-ink-primary hover:border-brand-primary hover:bg-brand-primary-soft hover:text-brand-primary-soft-foreground'
                      }`}
                    >
                      <span>{isAr ? 'اشترك الآن' : 'Subscribe Now'}</span>
                      <ArrowIcon className="h-4 w-4" />
                    </Link>

                    <p className="text-center text-[11px] text-ink-muted">
                      {isAr
                        ? 'الأسعار قبل ضريبة القيمة المضافة (15%) · تفعيل فوري'
                        : 'Prices exclude 15% VAT · Instant workspace activation'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Enterprise Custom Plan Banner */}
          <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-3xl border border-edge-subtle bg-gradient-to-br from-brand-primary/8 via-surface-card to-brand-accent/8 p-6 sm:flex-row sm:items-center sm:p-8">
            <div className="text-start">
              <p className="text-xs font-bold text-brand-primary">
                {isAr ? 'للمجموعات التجارية وسلاسل الفروع الكبرى' : 'For Enterprise Chains & Commercial Groups'}
              </p>
              <h3 className="mt-1 text-xl font-extrabold text-ink-primary">
                {isAr
                  ? 'هل تدير أكثر من 10 فروع أو تحتاج تهيئة وتدريباً مخصصاً؟'
                  : 'Operating 10+ branches or need tailored onboarding and dedicated support?'}
              </h3>
              <p className="mt-1 text-sm text-ink-secondary">
                {isAr
                  ? 'نعدّ لك عرض سعر مخصصاً يشمل نقل البيانات، تدريب الموظفين، وباقة مرنة تناسب حجم عملياتك.'
                  : 'Get a tailored commercial quote including data migration, team training, and flexible branch capacity.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => jumpToQuoteRequest()}
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-ink-primary px-6 text-sm font-bold text-surface-card transition-opacity hover:opacity-90 cursor-pointer"
            >
              <span>{isAr ? 'اطلب عرض سعر مخصص' : 'Request Enterprise Quote'}</span>
              <ArrowIcon className="h-4 w-4" />
            </button>
          </div>
        </section>

        {/* 6. 3-Step Instant Launch */}
        <section className="border-y border-edge-subtle/80 bg-surface-muted/40 py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-2xl font-extrabold tracking-tight text-ink-primary sm:text-4xl">
                {isAr ? 'كيف تبدأ خلال 3 دقائق؟' : 'Launch Your Workspace in 3 Minutes'}
              </h2>
              <p className="mt-3 text-sm text-ink-secondary sm:text-base">
                {isAr
                  ? 'رحلة انضمام فورية بلا انتظار أو تعقيدات تقنية.'
                  : 'An instant, guided onboarding journey with zero waiting.'}
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
              {[
                {
                  step: '01',
                  titleAr: 'اختر باقتك وأتمم الدفع بأمان',
                  titleEn: 'Choose Your Plan & Pay Securely',
                  descAr:
                    'اختر الباقة المناسبة لعدد فروعك وموظفيك، وأكمل الدفع الإلكتروني الفوري أو عبر التحويل البنكي بكل شفافية.',
                  descEn:
                    'Pick the plan that matches your team and branches, then pay instantly online or via direct bank transfer.',
                },
                {
                  step: '02',
                  titleAr: 'أدخل اسم منشأتك ونشاطك التجاري',
                  titleEn: 'Enter Your Business Name & Sector',
                  descAr:
                    'حدّد اسم منشأتك ورابطها الخاص ونوع نشاطك ليجهّز النظام شجرة الحسابات والضرائب والفرع الرئيسي تلقائياً.',
                  descEn:
                    'Choose your business name, private address, and industry so accounts, tax settings, and your main branch are auto-configured.',
                },
                {
                  step: '03',
                  titleAr: 'ادخل فوراً لنظامك الجاهز بالكامل',
                  titleEn: 'Sign Straight Into Your Ready Workspace',
                  descAr:
                    'يُفتح نظامك مباشرة مع فاتورة اشتراكك الضريبية لتبدأ إصدار الفواتير واستقبال المبيعات من الدقيقة الأولى.',
                  descEn:
                    'Jump straight into your live dashboard with your paid subscription invoice ready and start selling immediately.',
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="relative rounded-3xl border border-edge-subtle bg-surface-card p-7 text-start shadow-xs"
                >
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-primary text-sm font-extrabold text-brand-primary-foreground tabular-nums shadow-sm">
                    {item.step}
                  </span>
                  <h3 className="mt-5 text-lg font-extrabold text-ink-primary">
                    {isAr ? item.titleAr : item.titleEn}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                    {isAr ? item.descAr : item.descEn}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 7. Dual-Tab Quote Request & Direct Contact Hub */}
        <section id="quote-request" className="mx-auto max-w-5xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="overflow-hidden rounded-3xl border border-edge-subtle bg-surface-card shadow-lg shadow-slate-900/5">
            <div className="border-b border-edge-subtle bg-gradient-to-br from-brand-primary/8 via-surface-card to-brand-accent/8 px-6 py-8 sm:px-10">
              <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
                <div className="text-start">
                  <h2 className="text-2xl font-extrabold text-ink-primary sm:text-3xl">
                    {isAr ? 'تواصل معنا أو اطلب عرض سعر مخصص' : 'Contact Our Team or Request a Quote'}
                  </h2>
                  <p className="mt-1.5 text-sm text-ink-secondary">
                    {isAr
                      ? 'فريقنا في الرياض جاهز لمساعدتك في اختيار الحل الأنسب وتجهيز منشأتك.'
                      : 'Our specialists in Riyadh are ready to help tailor the right package for your business.'}
                  </p>
                </div>

                {/* Tab Switcher */}
                <div
                  role="tablist"
                  className="inline-flex shrink-0 rounded-2xl border border-edge-subtle bg-surface-card p-1 shadow-xs"
                >
                  <button
                    type="button"
                    role="tab"
                    data-testid="tab-contact-form"
                    aria-selected={activeFormTab === 'contact'}
                    onClick={() => setActiveFormTab('contact')}
                    className={`rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer sm:text-sm ${
                      activeFormTab === 'contact'
                        ? 'bg-brand-primary text-brand-primary-foreground shadow-xs'
                        : 'text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    {isAr ? 'تواصل مع المبيعات والدعم' : 'Sales & Support'}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    data-testid="tab-quote-form"
                    aria-selected={activeFormTab === 'quote'}
                    onClick={() => setActiveFormTab('quote')}
                    className={`rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer sm:text-sm ${
                      activeFormTab === 'quote'
                        ? 'bg-brand-primary text-brand-primary-foreground shadow-xs'
                        : 'text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    {isAr ? 'اطلب عرض سعر مخصص' : 'Request Custom Quote'}
                  </button>
                </div>
              </div>
            </div>

            <div className="p-6 sm:p-10">
              {activeFormTab === 'contact' ? (
                createdTicket ? (
                  <div
                    data-testid="contact-ticket-confirmation"
                    className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-start"
                  >
                    <div className="flex items-start gap-3">
                      <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <div className="space-y-2">
                        <h3 className="text-lg font-extrabold text-ink-primary">
                          {isAr ? 'تم استلام طلبك بنجاح!' : 'Your request has been received!'}
                        </h3>
                        <p className="text-sm text-ink-secondary">
                          {isAr ? contactConfig.autoReplyAr : contactConfig.autoReplyEn}
                        </p>
                        <p className="text-sm text-ink-primary">
                          {isAr ? 'الرقم المرجعي للطلب:' : 'Reference Number:'}{' '}
                          <strong className="font-mono text-brand-primary tabular-nums">
                            {createdTicket.ticket_number}
                          </strong>
                        </p>
                        <button
                          type="button"
                          onClick={() => setCreatedTicket(null)}
                          className="mt-2 inline-flex h-9 items-center rounded-xl border border-edge-strong bg-surface-card px-4 text-xs font-bold text-ink-primary hover:bg-surface-muted cursor-pointer"
                        >
                          {isAr ? 'إرسال استفسار آخر' : 'Send Another Inquiry'}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleContactSubmit} className="grid grid-cols-1 gap-4 text-start md:grid-cols-2">
                    <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                      <span>{isAr ? 'الاسم الكامل *' : 'Full Name *'}</span>
                      <input
                        required
                        type="text"
                        value={contactForm.requester_name}
                        onChange={(e) => setContactForm((p) => ({ ...p, requester_name: e.target.value }))}
                        placeholder={isAr ? 'مثال: عبدالله العتيبي' : 'e.g. Abdullah Al-Otaibi'}
                        className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                      />
                    </label>

                    <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                      <span>{isAr ? 'البريد الإلكتروني *' : 'Work Email *'}</span>
                      <input
                        required
                        type="email"
                        value={contactForm.requester_email}
                        onChange={(e) => setContactForm((p) => ({ ...p, requester_email: e.target.value }))}
                        placeholder="name@company.sa"
                        className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                      />
                    </label>

                    {contactConfig.meta.show_phone_field && (
                      <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                        <span>{isAr ? 'رقم الجوال' : 'Phone Number'}</span>
                        <input
                          type="tel"
                          value={contactForm.requester_phone}
                          onChange={(e) => setContactForm((p) => ({ ...p, requester_phone: e.target.value }))}
                          placeholder="+966 5X XXX XXXX"
                          className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                        />
                      </label>
                    )}

                    {contactConfig.meta.show_company_field && (
                      <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                        <span>{isAr ? 'اسم المنشأة' : 'Company Name'}</span>
                        <input
                          type="text"
                          value={contactForm.requester_company}
                          onChange={(e) => setContactForm((p) => ({ ...p, requester_company: e.target.value }))}
                          placeholder={isAr ? 'مثال: شركة النخبة للتجارة' : 'e.g. Elite Retail Co.'}
                          className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                        />
                      </label>
                    )}

                    <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                      <span>{isAr ? 'القسم المختص' : 'Department'}</span>
                      <select
                        value={contactForm.department}
                        onChange={(e) =>
                          setContactForm((p) => ({
                            ...p,
                            department: e.target.value as typeof p.department,
                          }))
                        }
                        className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                      >
                        <option value="sales">{isAr ? 'المبيعات والباقات' : 'Sales & Plans'}</option>
                        <option value="accounting_support">{isAr ? 'الاستشارات المحاسبية والضريبية' : 'Accounting & Tax Advisory'}</option>
                        <option value="technical">{isAr ? 'المساعدة التقنية' : 'Technical Support'}</option>
                        <option value="billing">{isAr ? 'الاشتراكات والفواتير' : 'Billing & Subscriptions'}</option>
                        <option value="general">{isAr ? 'استفسار عام' : 'General Inquiry'}</option>
                      </select>
                    </label>

                    <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                      <span>{isAr ? 'الموضوع *' : 'Subject *'}</span>
                      <input
                        required
                        type="text"
                        value={contactForm.subject}
                        onChange={(e) => setContactForm((p) => ({ ...p, subject: e.target.value }))}
                        placeholder={isAr ? 'كيف يمكننا مساعدتك؟' : 'How can we help you?'}
                        className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                      />
                    </label>

                    <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary md:col-span-2">
                      <span>{isAr ? 'تفاصيل الطلب *' : 'Message Details *'}</span>
                      <textarea
                        required
                        rows={4}
                        value={contactForm.message}
                        onChange={(e) => setContactForm((p) => ({ ...p, message: e.target.value }))}
                        placeholder={
                          isAr
                            ? 'أخبرنا عن نشاطك التجاري، عدد الفروع، والخدمات التي تحتاجها...'
                            : 'Tell us about your business, branch count, and goals...'
                        }
                        className="rounded-xl border border-edge-strong bg-surface-canvas p-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                      />
                    </label>

                    <div className="flex justify-end pt-2 md:col-span-2">
                      <button
                        type="submit"
                        disabled={contactSubmitting}
                        className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand-primary px-6 text-sm font-bold text-brand-primary-foreground shadow-sm transition-colors hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
                      >
                        <Send className="h-4 w-4" />
                        <span>
                          {contactSubmitting
                            ? isAr
                              ? 'جارٍ الإرسال...'
                              : 'Submitting...'
                            : isAr
                              ? 'إرسال الطلب'
                              : 'Send Inquiry'}
                        </span>
                      </button>
                    </div>
                  </form>
                )
              ) : createdLead ? (
                <div
                  data-testid="quote-lead-confirmation"
                  className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-start"
                >
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <div className="space-y-2">
                      <h3 className="text-lg font-extrabold text-ink-primary">
                        {isAr ? 'تم استلام طلب عرض السعر بنجاح!' : 'Your quote request has been submitted!'}
                      </h3>
                      <p className="text-sm text-ink-secondary">
                        {isAr ? contactConfig.autoReplyAr : contactConfig.autoReplyEn}
                      </p>
                      <p className="text-sm text-ink-primary">
                        {isAr ? 'رقم طلب عرض السعر:' : 'Quote Reference:'}{' '}
                        <strong className="font-mono text-brand-primary tabular-nums">
                          {createdLead.lead_number}
                        </strong>
                      </p>
                      <button
                        type="button"
                        onClick={() => setCreatedLead(null)}
                        className="mt-2 inline-flex h-9 items-center rounded-xl border border-edge-strong bg-surface-card px-4 text-xs font-bold text-ink-primary hover:bg-surface-muted cursor-pointer"
                      >
                        {isAr ? 'تقديم طلب جديد' : 'Submit Another Quote'}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleQuoteSubmit} className="grid grid-cols-1 gap-4 text-start md:grid-cols-2">
                  <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                    <span>{isAr ? 'الاسم الكامل *' : 'Full Name *'}</span>
                    <input
                      required
                      type="text"
                      value={quoteForm.name}
                      onChange={(e) => setQuoteForm((p) => ({ ...p, name: e.target.value }))}
                      placeholder={isAr ? 'مثال: سلطان الدوسري' : 'e.g. Sultan Al-Dosari'}
                      className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                    <span>{isAr ? 'البريد الإلكتروني الرسمي *' : 'Business Email *'}</span>
                    <input
                      required
                      type="email"
                      value={quoteForm.email}
                      onChange={(e) => setQuoteForm((p) => ({ ...p, email: e.target.value }))}
                      placeholder="owner@business.sa"
                      className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                    />
                  </label>

                  {contactConfig.meta.show_phone_field && (
                    <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                      <span>{isAr ? 'رقم الجوال' : 'Phone Number'}</span>
                      <input
                        type="tel"
                        value={quoteForm.phone}
                        onChange={(e) => setQuoteForm((p) => ({ ...p, phone: e.target.value }))}
                        placeholder="+966 5X XXX XXXX"
                        className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                      />
                    </label>
                  )}

                  {contactConfig.meta.show_company_field && (
                    <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                      <span>{isAr ? 'اسم المنشأة أو العلامة التجارية' : 'Company or Brand Name'}</span>
                      <input
                        type="text"
                        value={quoteForm.company_name}
                        onChange={(e) => setQuoteForm((p) => ({ ...p, company_name: e.target.value }))}
                        placeholder={isAr ? 'مثال: مجموعة الرياض للضيافة' : 'e.g. Riyadh Hospitality Group'}
                        className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                      />
                    </label>
                  )}

                  {contactConfig.meta.show_branches_field && (
                    <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                      <span>{isAr ? 'عدد الفروع' : 'Number of Branches'}</span>
                      <input
                        type="number"
                        min={1}
                        max={5000}
                        value={quoteForm.branches_count}
                        onChange={(e) => setQuoteForm((p) => ({ ...p, branches_count: e.target.value }))}
                        className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary tabular-nums outline-none transition-colors focus:border-brand-primary"
                      />
                    </label>
                  )}

                  {contactConfig.meta.show_employees_field && (
                    <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                      <span>{isAr ? 'حجم الفريق' : 'Team Size'}</span>
                      <select
                        value={quoteForm.employees_count}
                        onChange={(e) => setQuoteForm((p) => ({ ...p, employees_count: e.target.value }))}
                        className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                      >
                        <option value="1-10">{isAr ? '1 إلى 10 موظفين' : '1–10 employees'}</option>
                        <option value="10-25">{isAr ? '10 إلى 25 موظفاً' : '10–25 employees'}</option>
                        <option value="25-50">{isAr ? '25 إلى 50 موظفاً' : '25–50 employees'}</option>
                        <option value="50+">{isAr ? 'أكثر من 50 موظفاً' : '50+ employees'}</option>
                      </select>
                    </label>
                  )}

                  {contactConfig.meta.show_plan_selector && (
                    <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary md:col-span-2">
                      <span>{isAr ? 'الباقة الأقرب لاحتياجك' : 'Preferred Plan'}</span>
                      <select
                        value={quoteForm.interested_plan_id}
                        onChange={(e) => setQuoteForm((p) => ({ ...p, interested_plan_id: e.target.value }))}
                        className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                      >
                        {initialSite.plans.map((plan) => (
                          <option key={plan.id} value={plan.id}>
                            {isAr ? plan.name_ar : plan.name_en}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary md:col-span-2">
                    <span>{isAr ? 'متطلبات منشأتك *' : 'Your Requirements *'}</span>
                    <textarea
                      required
                      rows={4}
                      value={quoteForm.message}
                      onChange={(e) => setQuoteForm((p) => ({ ...p, message: e.target.value }))}
                      placeholder={
                        isAr
                          ? 'اذكر عدد الفروع ونقاط البيع والمزايا المطلوبة لنعدّ لك عرض سعر دقيق...'
                          : 'Share your branch count, registers, and required workflows for an accurate quote...'
                      }
                      className="rounded-xl border border-edge-strong bg-surface-canvas p-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                    />
                  </label>

                  <div className="flex justify-end pt-2 md:col-span-2">
                    <button
                      type="submit"
                      disabled={quoteSubmitting}
                      data-testid="submit-quote-btn"
                      className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand-primary px-6 text-sm font-bold text-brand-primary-foreground shadow-sm transition-colors hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
                    >
                      <Send className="h-4 w-4" />
                      <span>
                        {quoteSubmitting
                          ? isAr
                            ? 'جارٍ إرسال الطلب...'
                            : 'Sending Request...'
                          : isAr
                            ? 'إرسال طلب عرض السعر'
                            : 'Submit Quote Request'}
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </section>

        {/* 8. FAQ Accordion */}
        <section id="faq" className="border-t border-edge-subtle/80 bg-surface-muted/40 py-20">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
            <div className="text-center">
              <h2 className="text-2xl font-extrabold tracking-tight text-ink-primary sm:text-4xl">
                {faq.title || (isAr ? 'الأسئلة الشائعة' : 'Frequently Asked Questions')}
              </h2>
            </div>

            <div className="mt-10 space-y-3">
              {(faq.items ?? []).map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div
                    key={item.question}
                    className="overflow-hidden rounded-2xl border border-edge-subtle bg-surface-card text-start shadow-xs"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-sm font-bold text-ink-primary transition-colors hover:bg-surface-muted/50 cursor-pointer sm:text-base"
                    >
                      <span>{item.question}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-ink-muted transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-brand-primary' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="border-t border-edge-subtle px-5 py-4 text-sm leading-relaxed text-ink-secondary">
                        {item.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Final CTA Banner */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl bg-brand-primary px-6 py-12 text-center text-brand-primary-foreground shadow-xl shadow-brand-primary/20 sm:px-12 sm:py-16">
            <h2 className="mx-auto max-w-2xl text-2xl font-extrabold tracking-tight sm:text-4xl">
              {isAr
                ? 'جاهز للانتقال بإدارة مبيعاتك ومخزونك ومحاسبتك إلى مستوى آخر؟'
                : 'Ready to Elevate Your Sales, Inventory & Financial Control?'}
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm opacity-90 sm:text-base">
              {isAr
                ? 'ابدأ اشتراكك المباشر الآن وادخل إلى مساحة عمل منشأتك المجهّزة بالكامل خلال دقائق معدودة.'
                : 'Complete checkout now and step straight into your configured business workspace in minutes.'}
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/checkout"
                className="inline-flex h-12 items-center gap-2 rounded-xl bg-white px-7 text-sm font-extrabold text-slate-900 shadow-md transition-transform hover:scale-[1.01]"
              >
                <span>{isAr ? 'ابدأ اشتراكك الآن' : 'Start Your Subscription'}</span>
                <ArrowIcon className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => jumpToQuoteRequest()}
                className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-6 text-sm font-bold text-white transition-colors hover:bg-white/20 cursor-pointer"
              >
                <span>{isAr ? 'اطلب عرض سعر' : 'Request a Quote'}</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-edge-subtle bg-surface-card py-12">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 text-start sm:px-6 md:grid-cols-3 lg:px-8">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-primary text-brand-primary-foreground">
                <Sparkles className="h-4 w-4" />
              </div>
              <span className="text-base font-extrabold text-ink-primary">{branding.platform_name}</span>
            </div>
            <p className="text-xs leading-relaxed text-ink-secondary">{branding.tagline}</p>
          </div>

          <div className="space-y-2 text-xs text-ink-secondary">
            <p className="text-sm font-bold text-ink-primary">{isAr ? 'روابط سريعة' : 'Quick Links'}</p>
            <div className="flex flex-col gap-1.5">
              <a href="#industries" className="hover:text-brand-primary">
                {isAr ? 'القطاعات التجارية' : 'Industries'}
              </a>
              <a href="#features" className="hover:text-brand-primary">
                {isAr ? 'المزايا والقدرات' : 'Capabilities'}
              </a>
              <a href="#pricing" className="hover:text-brand-primary">
                {isAr ? 'الباقات والأسعار' : 'Plans & Pricing'}
              </a>
              <Link href="/checkout" className="hover:text-brand-primary">
                {isAr ? 'الاشتراك المباشر' : 'Direct Subscription'}
              </Link>
            </div>
          </div>

          <div className="space-y-2 text-xs text-ink-secondary">
            <p className="text-sm font-bold text-ink-primary">{isAr ? 'معلومات التواصل' : 'Contact Details'}</p>
            <p className="flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 text-brand-primary" />
              <span>{footer.address || (isAr ? 'الرياض، المملكة العربية السعودية' : 'Riyadh, Saudi Arabia')}</span>
            </p>
            <p className="flex items-center gap-2">
              <Mail className="h-3.5 w-3.5 text-brand-primary" />
              <span>{footer.email || 'sales@accounting.local'}</span>
            </p>
            <p className="flex items-center gap-2 tabular-nums">
              <Phone className="h-3.5 w-3.5 text-brand-primary" />
              <span dir="ltr">{footer.phone || '+966 11 000 0000'}</span>
            </p>
          </div>
        </div>

        <div className="mx-auto mt-10 max-w-7xl border-t border-edge-subtle px-4 pt-6 text-center text-xs text-ink-muted sm:px-6 lg:px-8">
          {footer.copyright}
        </div>
      </footer>
    </div>
  );
}
