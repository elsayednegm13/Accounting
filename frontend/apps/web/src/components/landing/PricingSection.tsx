'use client';

import * as React from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, Sparkles } from 'lucide-react';
import {
  asGccCurrency,
  calculateYearlySavingsPercent,
  type BillingCycle,
  type PublicPlan,
  type WebLocale,
} from '../../lib/public-site';
import { PriceDisplay } from '../PriceDisplay';

const FEATURE_LABELS: Record<string, { ar: string; en: string }> = {
  accounting_core: { ar: 'المحاسبة والفوترة الإلكترونية المعتمدة', en: 'Automated Accounting & E-Invoicing' },
  pos_retail: { ar: 'نقاط البيع السريعة لمتاجر التجزئة', en: 'High-Speed Retail Point of Sale' },
  pos_fnb: { ar: 'إدارة المطاعم والطاولات وشاشة المطبخ', en: 'Restaurants, Tables & Kitchen Screen' },
  inventory: { ar: 'إدارة المخزون متعدد الفروع والصلاحية', en: 'Multi-Branch Inventory & Expiry Radar' },
  internal_chat: { ar: 'المحادثات الداخلية ومتابعة الفريق', en: 'Team Messaging & Activity Notes' },
  custom_print_templates: { ar: 'استوديو تصميم قوالب الفواتير والإيصالات', en: 'Custom Invoice & Receipt Print Studio' },
  excel_io: { ar: 'استيراد وتصدير جداول إكسل الذكي', en: 'Smart Spreadsheet Import & Export' },
};

export interface PricingSectionProps {
  locale: WebLocale;
  plans: PublicPlan[];
  billingCycle: BillingCycle;
  onChangeBillingCycle: (cycle: BillingCycle) => void;
  onJumpToQuote: (planId?: string) => void;
}

export function PricingSection({
  locale,
  plans,
  billingCycle,
  onChangeBillingCycle,
  onJumpToQuote,
}: PricingSectionProps): React.JSX.Element {
  const reducedMotion = useReducedMotion();
  const isAr = locale === 'ar';
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  const maxYearlySavings = React.useMemo(() => {
    return plans.reduce((best, plan) => {
      const pct = calculateYearlySavingsPercent(plan.price_monthly, plan.price_yearly);
      return pct > best ? pct : best;
    }, 0);
  }, [plans]);

  const isPopularPlan = (plan: PublicPlan, idx: number): boolean =>
    plan.code === 'business-pos' || (plans.length === 3 && idx === 1);

  return (
    <motion.section
      id="pricing"
      data-testid="section-pricing"
      initial={reducedMotion ? false : { opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.35 }}
      className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8"
    >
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
            onClick={() => onChangeBillingCycle('monthly')}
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
            onClick={() => onChangeBillingCycle('yearly')}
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
        {plans.map((plan, idx) => {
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
          onClick={() => onJumpToQuote()}
          className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-ink-primary px-6 text-sm font-bold text-surface-card transition-opacity hover:opacity-90 cursor-pointer"
        >
          <span>{isAr ? 'اطلب عرض سعر مخصص' : 'Request Enterprise Quote'}</span>
          <ArrowIcon className="h-4 w-4" />
        </button>
      </div>
    </motion.section>
  );
}
