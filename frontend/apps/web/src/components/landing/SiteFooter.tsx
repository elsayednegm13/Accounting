'use client';

import * as React from 'react';
import Link from 'next/link';
import { Mail, MapPin, Phone, Sparkles } from 'lucide-react';
import {
  resolveBrandLogo,
  resolveSiteVisibility,
  type PublicSitePayload,
  type WebLocale,
} from '../../lib/public-site';

export interface SiteFooterProps {
  site: PublicSitePayload;
  locale: WebLocale;
  dark: boolean;
}

export function SiteFooter({ site, locale, dark }: SiteFooterProps): React.JSX.Element {
  const isAr = locale === 'ar';
  const [logoFailed, setLogoFailed] = React.useState(false);
  const branding = site.branding[locale];
  const footer = site.cms.footer[locale];
  const logoUrl = resolveBrandLogo(site, dark) || '/images/accura-logo.png';
  const visibility = resolveSiteVisibility(site);

  React.useEffect(() => {
    setLogoFailed(false);
  }, [logoUrl]);

  return (
    <footer className="border-t border-edge-subtle bg-surface-card py-12">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 text-start sm:px-6 md:grid-cols-3 lg:px-8">
        <div className="space-y-2.5">
          <div className="flex items-center gap-2.5">
            {logoUrl && !logoFailed ? (
              <div
                data-testid="site-footer-logo"
                className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200/90 bg-white p-1 dark:border-white/15 dark:bg-slate-900"
              >
                <img
                  src={logoUrl}
                  alt={branding.platform_name}
                  onError={() => setLogoFailed(true)}
                  className="h-full w-full object-contain"
                />
              </div>
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-primary text-brand-primary-foreground">
                <Sparkles className="h-4 w-4" />
              </div>
            )}
            <span className="text-base font-extrabold text-ink-primary">{branding.platform_name}</span>
          </div>
          <p className="text-xs leading-relaxed text-ink-secondary">{branding.tagline}</p>
        </div>

        <div className="space-y-2 text-xs text-ink-secondary">
          <p className="text-sm font-bold text-ink-primary">{isAr ? 'روابط سريعة' : 'Quick Links'}</p>
          <div className="flex flex-col gap-1.5">
            {visibility.sectors && (
              <a href="#industries" className="hover:text-brand-primary">
                {isAr ? 'القطاعات التجارية' : 'Industries'}
              </a>
            )}
            {visibility.features && (
              <a href="#features" className="hover:text-brand-primary">
                {isAr ? 'المزايا والقدرات' : 'Capabilities'}
              </a>
            )}
            {visibility.modules && (
              <a href="#modules" className="hover:text-brand-primary">
                {isAr ? 'الوحدات المتكاملة' : 'Modules'}
              </a>
            )}
            {visibility.pricing && (
              <a href="#pricing" className="hover:text-brand-primary">
                {isAr ? 'الباقات والأسعار' : 'Plans & Pricing'}
              </a>
            )}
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
            <span>{footer.email || site.branding.meta?.support_email || 'support@store-accura.com'}</span>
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
  );
}
