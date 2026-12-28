'use client';

import * as React from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Boxes,
  CheckCircle2,
  Clock,
  MessageSquare,
  Receipt,
  ShieldCheck,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import type { BrandingContent, HeroContent, WebLocale } from '../../lib/public-site';
import { PriceDisplay } from '../PriceDisplay';
import { ShowcaseVisual } from '../ShowcaseVisual';

export interface HeroSectionProps {
  locale: WebLocale;
  branding: BrandingContent;
  hero: HeroContent;
  heroImageUrl: string | null;
  showHero: boolean;
  showTrustBar: boolean;
  onJumpToQuote: () => void;
}

export function HeroSection({
  locale,
  branding,
  hero,
  heroImageUrl,
  showHero,
  showTrustBar,
  onJumpToQuote,
}: HeroSectionProps): React.JSX.Element | null {
  const reducedMotion = useReducedMotion();
  const isAr = locale === 'ar';
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  if (!showHero && !showTrustBar) {
    return null;
  }

  return (
    <section
      data-testid="section-hero"
      className="hero-mesh relative overflow-hidden border-b border-edge-subtle/70 pb-20 pt-12 lg:pb-28 lg:pt-16"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {showHero && (
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
            {/* Hero Narrative */}
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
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
                  onClick={onJumpToQuote}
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
                src={heroImageUrl || '/images/hero-ecosystem.jpg'}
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

              {/* Floating KPI Card 1 */}
              <motion.div
                initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.1 }}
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

              {/* Floating KPI Card 2 */}
              <motion.div
                initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.16 }}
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

              {/* Bottom VAT Compliance Ribbon */}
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
        )}

        {/* Trust & Milestone Strip */}
        {showTrustBar && (
          <motion.div
            data-testid="section-trust_bar"
            initial={reducedMotion ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.35 }}
            className={`${showHero ? 'mt-14' : ''} grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4`}
          >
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
          </motion.div>
        )}
      </div>
    </section>
  );
}
