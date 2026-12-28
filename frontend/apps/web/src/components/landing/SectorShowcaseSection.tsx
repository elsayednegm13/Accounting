'use client';

import * as React from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Building2,
  Check,
  HeartPulse,
  Store,
  UtensilsCrossed,
} from 'lucide-react';
import type { BillingCycle, CmsMediaMap, PublicPlan, WebLocale } from '../../lib/public-site';
import { ShowcaseVisual } from '../ShowcaseVisual';

type IndustryKey = 'retail' | 'pharmacy' | 'fnb' | 'services';

interface IndustryItem {
  key: IndustryKey;
  mediaSlot: keyof Pick<CmsMediaMap, 'sector_retail' | 'sector_pharmacy' | 'sector_fnb' | 'sector_services'>;
  defaultImage: string;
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
    mediaSlot: 'sector_retail',
    defaultImage: '/images/retail-pos-scene.jpg',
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
    mediaSlot: 'sector_pharmacy',
    defaultImage: '/images/pharmacy-inventory-scene.jpg',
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
    mediaSlot: 'sector_fnb',
    defaultImage: '/images/retail-pos-scene.jpg',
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
    mediaSlot: 'sector_services',
    defaultImage: '/images/hero-ecosystem.jpg',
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

export interface SectorShowcaseSectionProps {
  locale: WebLocale;
  billingCycle: BillingCycle;
  plans: PublicPlan[];
  media: CmsMediaMap;
}

export function SectorShowcaseSection({
  locale,
  billingCycle,
  plans,
  media,
}: SectorShowcaseSectionProps): React.JSX.Element {
  const reducedMotion = useReducedMotion();
  const isAr = locale === 'ar';
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;
  const [activeIndustry, setActiveIndustry] = React.useState<IndustryKey>('retail');

  const selectedIndustry = INDUSTRIES.find((item) => item.key === activeIndustry) ?? INDUSTRIES[0]!;
  const resolvedImage = media[selectedIndustry.mediaSlot] || selectedIndustry.defaultImage;

  const getRecommendedPlanId = (code: string): string | undefined =>
    plans.find((p) => p.code === code)?.id ?? plans[0]?.id;

  return (
    <motion.section
      id="industries"
      data-testid="section-sectors"
      initial={reducedMotion ? false : { opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.35 }}
      className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8"
    >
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
            transition={{ duration: 0.25 }}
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
                src={resolvedImage}
                alt={isAr ? selectedIndustry.titleAr : selectedIndustry.titleEn}
                fallbackTitle={isAr ? selectedIndustry.tabAr : selectedIndustry.tabEn}
                fallbackSubtitle={isAr ? selectedIndustry.badgeAr : selectedIndustry.badgeEn}
                aspectClassName="aspect-[16/10]"
              />
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.section>
  );
}
