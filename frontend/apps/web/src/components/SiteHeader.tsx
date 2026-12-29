'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Globe, Menu, Moon, Sun, X } from 'lucide-react';
import {
  getTenantPortalBaseUrl,
  resolveBrandLogo,
  resolveSiteVisibility,
  type PublicSitePayload,
  type WebLocale,
} from '../lib/public-site';

export interface SiteHeaderProps {
  site: PublicSitePayload;
  locale: WebLocale;
  dark: boolean;
  onToggleLocale: () => void;
  onToggleDark: () => void;
  showSectionLinks?: boolean;
}

export function SiteHeader({
  site,
  locale,
  dark,
  onToggleLocale,
  onToggleDark,
  showSectionLinks = true,
}: SiteHeaderProps): React.JSX.Element {
  const isAr = locale === 'ar';
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [logoFailed, setLogoFailed] = React.useState(false);
  const branding = site.branding[locale];
  const logoUrl = resolveBrandLogo(site, dark) || '/images/accura-logo.png';
  const visibility = resolveSiteVisibility(site);
  const portalUrl = getTenantPortalBaseUrl();
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  React.useEffect(() => {
    setLogoFailed(false);
  }, [logoUrl]);

  const prefix = showSectionLinks ? '' : '/';
  const navItems = [
    visibility.sectors
      ? { key: 'sectors', href: `${prefix}#industries`, label: isAr ? 'القطاعات' : 'Industries' }
      : null,
    visibility.features
      ? { key: 'features', href: `${prefix}#features`, label: isAr ? 'المزايا' : 'Capabilities' }
      : null,
    visibility.modules
      ? { key: 'modules', href: `${prefix}#modules`, label: isAr ? 'الوحدات' : 'Modules' }
      : null,
    visibility.pricing
      ? { key: 'pricing', href: `${prefix}#pricing`, label: isAr ? 'الباقات والأسعار' : 'Pricing' }
      : null,
    visibility.contact
      ? { key: 'contact', href: `${prefix}#quote-request`, label: isAr ? 'تواصل معنا' : 'Contact' }
      : null,
  ].filter(Boolean) as Array<{ key: string; href: string; label: string }>;

  return (
    <header className="glass-surface sticky top-0 z-40 border-b border-edge-subtle/80">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex min-w-0 items-center gap-2.5">
          {logoUrl && !logoFailed ? (
            <div
              data-testid="site-header-logo"
              className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200/90 bg-white p-1 shadow-xs dark:border-white/15 dark:bg-slate-900"
            >
              <img
                src={logoUrl}
                alt={branding.platform_name}
                onError={() => setLogoFailed(true)}
                className="h-full w-full object-contain"
              />
            </div>
          ) : (
            <div
              data-testid="site-header-emblem"
              style={{
                background:
                  'linear-gradient(135deg, var(--brand-primary, #0F766E), var(--brand-secondary, #0284C7))',
              }}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-sm ring-1 ring-white/25"
            >
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-5 w-5">
                <path
                  d="M12 3L20 7.5V16.5L12 21L4 16.5V7.5L12 3Z"
                  stroke="#FFFFFF"
                  strokeWidth="1.9"
                  strokeLinejoin="round"
                />
                <path
                  d="M4 7.5L12 12L20 7.5M12 12V21"
                  stroke="#FFFFFF"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="12" cy="12" r="2.2" fill="#FFFFFF" />
              </svg>
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-base font-bold tracking-tight text-ink-primary">
              {branding.platform_name}
            </p>
            <p className="hidden truncate text-[11px] text-ink-muted sm:block">
              {isAr ? 'المبيعات والمخزون والمحاسبة السحابية' : 'Sales, Inventory & Cloud Accounting'}
            </p>
          </div>
        </Link>

        <nav
          aria-label={isAr ? 'التنقل الرئيسي' : 'Main Navigation'}
          className="hidden items-center gap-7 text-sm font-medium text-ink-secondary lg:flex"
        >
          {navItems.map((item) => (
            <a
              key={item.key}
              href={item.href}
              data-testid={`header-nav-${item.key}`}
              className="transition-colors hover:text-brand-primary"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleLocale}
            title={isAr ? 'التبديل إلى الإنجليزية' : 'Switch to Arabic'}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-edge-subtle bg-surface-card px-3 text-xs font-semibold text-ink-primary transition-colors hover:bg-surface-muted cursor-pointer"
          >
            <Globe className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
            <span>{isAr ? 'EN' : 'العربية'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleDark}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-edge-subtle bg-surface-card text-ink-primary transition-colors hover:bg-surface-muted cursor-pointer"
            aria-label={isAr ? 'تبديل المظهر النهاري والليلي' : 'Toggle light and dark appearance'}
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <a
            href={portalUrl}
            className="hidden h-9 items-center rounded-xl px-3 text-sm font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink-primary md:inline-flex"
          >
            {isAr ? 'تسجيل الدخول' : 'Sign In'}
          </a>

          <Link
            href="/checkout"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand-primary px-4 text-sm font-semibold text-brand-primary-foreground shadow-sm transition-all hover:bg-brand-primary-hover"
          >
            <span>{isAr ? 'ابدأ اشتراكك الآن' : 'Start Now'}</span>
            <ArrowIcon className="h-4 w-4" />
          </Link>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-edge-subtle bg-surface-card text-ink-primary lg:hidden cursor-pointer"
            aria-label={isAr ? 'القائمة' : 'Menu'}
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-edge-subtle bg-surface-card px-4 py-4 lg:hidden">
          <div className="flex flex-col gap-2">
            {navItems.map((item) => (
              <a
                key={item.key}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2 text-sm font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink-primary"
              >
                {item.label}
              </a>
            ))}
            <a
              href={portalUrl}
              className="rounded-xl px-3 py-2 text-sm font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink-primary"
            >
              {isAr ? 'تسجيل الدخول' : 'Sign In'}
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
