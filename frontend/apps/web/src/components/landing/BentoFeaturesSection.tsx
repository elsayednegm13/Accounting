'use client';

import * as React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Boxes,
  Calculator,
  CheckCircle2,
  FileSpreadsheet,
  Layers,
  ShieldCheck,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import type { FeatureListContent, WebLocale } from '../../lib/public-site';
import { PriceDisplay } from '../PriceDisplay';

export interface BentoFeaturesSectionProps {
  locale: WebLocale;
  features: FeatureListContent;
}

const FEATURE_ICONS = [Calculator, ShieldCheck, Boxes, ShoppingBag, Truck, FileSpreadsheet];

export function BentoFeaturesSection({
  locale,
  features,
}: BentoFeaturesSectionProps): React.JSX.Element {
  const reducedMotion = useReducedMotion();
  const isAr = locale === 'ar';
  const items = features.items ?? [];

  const first = items[0];
  const second = items[1];
  const rest = items.slice(2);

  return (
    <motion.section
      id="features"
      data-testid="section-features"
      initial={reducedMotion ? false : { opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.35 }}
      className="border-y border-edge-subtle/80 bg-surface-muted/40 py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-primary-soft px-3.5 py-1 text-xs font-semibold text-brand-primary-soft-foreground">
            <Layers className="h-3.5 w-3.5" />
            <span>{isAr ? 'قدرات متكاملة في قلب واحد' : 'Core Platform Capabilities'}</span>
          </span>
          <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-ink-primary sm:text-4xl">
            {features.title ||
              (isAr
                ? 'كل ما تحتاجه لإدارة مبيعاتك ومخزونك ومحاسبتك بثقة'
                : 'Everything You Need to Run Sales, Stock & Finance with Confidence')}
          </h2>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Primary Wide Bento Card (7 cols) — driven by CMS feature[0] */}
          <div className="flex flex-col justify-between rounded-3xl border border-edge-subtle bg-surface-card p-6 shadow-xs transition-shadow hover:shadow-md lg:col-span-7">
            <div className="text-start">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-primary-soft text-brand-primary">
                <Calculator className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-xl font-extrabold text-ink-primary">
                {first?.title ||
                  (isAr ? 'محاسبة تعمل تلقائياً في الخلفية' : 'Accounting That Runs Automatically Behind the Scenes')}
              </h3>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-secondary">
                {first?.description ||
                  (isAr
                    ? 'كل فاتورة مبيعات، مشتريات، مصروف، أو إغلاق وردية كاشير يُنشئ قيداً محاسبياً متوازناً ويُحدّث الأرصدة والضريبة والتقارير المالية فوراً بلا أي جهد يدوي.'
                    : 'Every sale, supplier bill, expense, or cashier shift close automatically produces balanced accounting entries and updates live statements with zero manual rework.')}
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

          {/* Secondary Bento Card (5 cols) — driven by CMS feature[1] */}
          <div className="flex flex-col justify-between rounded-3xl border border-edge-subtle bg-surface-card p-6 shadow-xs transition-shadow hover:shadow-md lg:col-span-5">
            <div className="text-start">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                <Boxes className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-xl font-extrabold text-ink-primary">
                {second?.title ||
                  (isAr ? 'مخزون متعدد الفروع وتحويلات ذكية' : 'Multi-Branch Stock & Smart Transfers')}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                {second?.description ||
                  (isAr
                    ? 'اعرف رصيد كل فرع لحظياً، نفّذ التحويلات بخطوتين مع متابعة البضاعة في الطريق أو تحويل فوري، وأنجز الجرد بالباركود مع تسوية تلقائية.'
                    : 'Monitor real-time stock by branch, move goods via two-step in-transit or instant transfers, and finish barcode counts with automatic adjustments.')}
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

          {/* Remaining Dynamic CMS Feature Cards */}
          {rest.map((item, idx) => {
            const Icon = FEATURE_ICONS[(idx + 2) % FEATURE_ICONS.length] ?? ShoppingBag;
            const colClass = rest.length === 2 ? 'lg:col-span-6' : 'lg:col-span-4';
            return (
              <div
                key={`${item.title}-${idx}`}
                className={`rounded-3xl border border-edge-subtle bg-surface-card p-6 text-start shadow-xs transition-shadow hover:shadow-md ${colClass}`}
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-400">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-extrabold text-ink-primary">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-secondary">{item.description}</p>
              </div>
            );
          })}
        </div>
      </div>
    </motion.section>
  );
}
