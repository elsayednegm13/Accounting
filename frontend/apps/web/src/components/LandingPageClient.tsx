'use client';

import * as React from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Toaster } from 'sonner';
import {
  applySiteBrandingToDocument,
  resolveSiteMedia,
  resolveSiteVisibility,
  type BillingCycle,
  type PublicSitePayload,
  type WebLocale,
} from '../lib/public-site';
import { SiteHeader } from './SiteHeader';
import { BentoFeaturesSection } from './landing/BentoFeaturesSection';
import { ContactQuoteSection, type ContactTabKey } from './landing/ContactQuoteSection';
import { FaqSection } from './landing/FaqSection';
import { HeroSection } from './landing/HeroSection';
import { HowItWorksSection } from './landing/HowItWorksSection';
import { ModulesSection } from './landing/ModulesSection';
import { PricingSection } from './landing/PricingSection';
import { SectorShowcaseSection } from './landing/SectorShowcaseSection';
import { SiteFooter } from './landing/SiteFooter';

export interface LandingPageClientProps {
  initialSite: PublicSitePayload;
  disableToaster?: boolean;
}

export function LandingPageClient({
  initialSite,
  disableToaster = false,
}: LandingPageClientProps): React.JSX.Element {
  const reducedMotion = useReducedMotion();
  const [locale, setLocale] = React.useState<WebLocale>('ar');
  const [dark, setDark] = React.useState(false);
  const [billingCycle, setBillingCycle] = React.useState<BillingCycle>('monthly');
  const [activeFormTab, setActiveFormTab] = React.useState<ContactTabKey>('contact');
  const [selectedQuotePlanId, setSelectedQuotePlanId] = React.useState(
    initialSite.plans[1]?.id ?? initialSite.plans[0]?.id ?? ''
  );

  const isAr = locale === 'ar';
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  React.useEffect(() => {
    applySiteBrandingToDocument(initialSite, locale, dark);
  }, [initialSite, locale, dark]);

  const branding = initialSite.branding[locale];
  const hero = initialSite.cms.hero[locale];
  const features = initialSite.cms.features[locale];
  const modules = initialSite.cms.modules[locale];
  const faq = initialSite.cms.faq[locale];
  const visibility = React.useMemo(() => resolveSiteVisibility(initialSite), [initialSite]);
  const media = React.useMemo(() => resolveSiteMedia(initialSite), [initialSite]);

  const jumpToQuoteRequest = React.useCallback((planId?: string) => {
    setActiveFormTab('quote');
    if (planId) {
      setSelectedQuotePlanId(planId);
    }
    const target = document.getElementById('quote-request');
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  return (
    <div className="min-h-screen bg-surface-canvas text-ink-primary">
      {!disableToaster && (
        <Toaster
          position={isAr ? 'top-left' : 'top-right'}
          dir={isAr ? 'rtl' : 'ltr'}
          richColors
        />
      )}

      <SiteHeader
        site={initialSite}
        locale={locale}
        dark={dark}
        onToggleLocale={() => setLocale((prev) => (prev === 'ar' ? 'en' : 'ar'))}
        onToggleDark={() => setDark((prev) => !prev)}
      />

      <main>
        {(visibility.hero || visibility.trust_bar) && (
          <HeroSection
            locale={locale}
            branding={branding}
            hero={hero}
            heroImageUrl={media.hero_image}
            showHero={visibility.hero}
            showTrustBar={visibility.trust_bar}
            onJumpToQuote={() => jumpToQuoteRequest()}
          />
        )}

        {visibility.sectors && (
          <SectorShowcaseSection
            locale={locale}
            billingCycle={billingCycle}
            plans={initialSite.plans}
            media={media}
          />
        )}

        {visibility.features && <BentoFeaturesSection locale={locale} features={features} />}

        {visibility.modules && <ModulesSection locale={locale} modules={modules} />}

        {visibility.pricing && (
          <PricingSection
            locale={locale}
            plans={initialSite.plans}
            billingCycle={billingCycle}
            onChangeBillingCycle={setBillingCycle}
            onJumpToQuote={jumpToQuoteRequest}
          />
        )}

        {visibility.how_it_works && <HowItWorksSection locale={locale} />}

        {visibility.contact && (
          <ContactQuoteSection
            site={initialSite}
            locale={locale}
            activeTab={activeFormTab}
            onChangeTab={setActiveFormTab}
            selectedPlanId={selectedQuotePlanId}
            onChangeSelectedPlanId={setSelectedQuotePlanId}
            disableToaster={disableToaster}
          />
        )}

        {visibility.faq && <FaqSection locale={locale} faq={faq} />}

        {visibility.final_cta && (
          <motion.section
            data-testid="section-final_cta"
            initial={reducedMotion ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.35 }}
            className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8"
          >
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
                {visibility.contact && (
                  <button
                    type="button"
                    onClick={() => jumpToQuoteRequest()}
                    className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-6 text-sm font-bold text-white transition-colors hover:bg-white/20 cursor-pointer"
                  >
                    <span>{isAr ? 'اطلب عرض سعر' : 'Request a Quote'}</span>
                  </button>
                )}
              </div>
            </div>
          </motion.section>
        )}
      </main>

      <SiteFooter site={initialSite} locale={locale} dark={dark} />
    </div>
  );
}
