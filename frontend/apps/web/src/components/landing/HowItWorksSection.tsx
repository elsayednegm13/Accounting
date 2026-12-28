'use client';

import * as React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { WebLocale } from '../../lib/public-site';

export interface HowItWorksSectionProps {
  locale: WebLocale;
}

export function HowItWorksSection({ locale }: HowItWorksSectionProps): React.JSX.Element {
  const reducedMotion = useReducedMotion();
  const isAr = locale === 'ar';

  return (
    <motion.section
      data-testid="section-how_it_works"
      initial={reducedMotion ? false : { opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.35 }}
      className="border-y border-edge-subtle/80 bg-surface-muted/40 py-20"
    >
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
    </motion.section>
  );
}
