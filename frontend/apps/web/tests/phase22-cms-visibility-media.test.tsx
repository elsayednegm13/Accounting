import * as React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LandingPageClient } from '../src/components/LandingPageClient';
import { DEFAULT_PUBLIC_SITE_PAYLOAD, type PublicSitePayload } from '../src/lib/public-site';

const FORBIDDEN_ARABIC_MARKETING_JARGON =
  /\b(SaaS|RLS|API|UUID|Slug|CMS|POS|KDS|Offline|Sync|ZATCA TLV|Webhook|Sandbox|PostgreSQL|Redis|Laravel|Next\.js|WAC|FEFO|SKU|B2B|B2C|PIN|PDF)\b/i;

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.dir = '';
  document.documentElement.lang = '';
  document.documentElement.className = '';
  document.documentElement.removeAttribute('style');
  document.head.querySelectorAll('link[data-cms-favicon="true"]').forEach((n) => n.remove());
});

describe('Phase 22 — Live CMS Media, Dynamic Section Visibility & Adaptive Logos', () => {
  it('hides disabled sections and removes their header nav links while rendering custom hero image, adaptive dark/light logos, favicon, and pure Arabic copy', async () => {
    const user = userEvent.setup();

    const customSite: PublicSitePayload = {
      ...DEFAULT_PUBLIC_SITE_PAYLOAD,
      branding: {
        ...DEFAULT_PUBLIC_SITE_PAYLOAD.branding,
        logo_light_url: 'http://127.0.0.1:8000/api/v1/public/cms-media/logo_light-01.png',
        logo_dark_url: 'http://127.0.0.1:8000/api/v1/public/cms-media/logo_dark-02.png',
        favicon_url: 'http://127.0.0.1:8000/api/v1/public/cms-media/favicon-03.png',
        meta: {
          ...DEFAULT_PUBLIC_SITE_PAYLOAD.branding.meta,
          logo_light_url: 'http://127.0.0.1:8000/api/v1/public/cms-media/logo_light-01.png',
          logo_dark_url: 'http://127.0.0.1:8000/api/v1/public/cms-media/logo_dark-02.png',
          favicon_url: 'http://127.0.0.1:8000/api/v1/public/cms-media/favicon-03.png',
        },
      },
      cms: {
        ...DEFAULT_PUBLIC_SITE_PAYLOAD.cms,
        visibility: {
          hero: true,
          trust_bar: true,
          sectors: true,
          features: true,
          modules: true,
          pricing: false,
          how_it_works: true,
          faq: false,
          contact: true,
          final_cta: true,
        },
        media: {
          hero_image: 'http://127.0.0.1:8000/api/v1/public/cms-media/hero_image-04.png',
          sector_retail: 'http://127.0.0.1:8000/api/v1/public/cms-media/sector_retail-05.png',
          sector_pharmacy: null,
          sector_fnb: null,
          sector_services: null,
        },
      },
    };

    const { container } = render(<LandingPageClient initialSite={customSite} disableToaster />);

    // 1. Strict 100% Arabic purity check
    expect(container.textContent ?? '').not.toMatch(FORBIDDEN_ARABIC_MARKETING_JARGON);

    // 2. Hidden sections (pricing & faq) are NOT rendered, and pricing nav link is removed from header
    expect(screen.queryByTestId('section-pricing')).not.toBeInTheDocument();
    expect(screen.queryByTestId('section-faq')).not.toBeInTheDocument();
    expect(screen.queryByTestId('header-nav-pricing')).not.toBeInTheDocument();

    // 3. Enabled sections including dynamic Modules section ARE rendered
    expect(screen.getByTestId('section-hero')).toBeInTheDocument();
    expect(screen.getByTestId('section-modules')).toBeInTheDocument();
    expect(screen.getByTestId('header-nav-modules')).toBeInTheDocument();

    // 4. Custom Hero image & Sector image are wired live
    const heroImg = screen.getByAltText('منظومة المبيعات والمخزون والمحاسبة السحابية');
    expect(heroImg).toHaveAttribute(
      'src',
      'http://127.0.0.1:8000/api/v1/public/cms-media/hero_image-04.png'
    );

    // 5. Dynamic favicon link injected into document.head
    const faviconLink = document.head.querySelector<HTMLLinkElement>('link[data-cms-favicon="true"]');
    expect(faviconLink?.href).toBe('http://127.0.0.1:8000/api/v1/public/cms-media/favicon-03.png');

    // 6. Adaptive logo switches automatically from light logo to dark logo when dark mode is toggled
    const headerLogoImg = screen.getByTestId('site-header-logo').querySelector('img');
    expect(headerLogoImg).toHaveAttribute(
      'src',
      'http://127.0.0.1:8000/api/v1/public/cms-media/logo_light-01.png'
    );

    await user.click(screen.getByLabelText('تبديل المظهر النهاري والليلي'));
    expect(screen.getByTestId('site-header-logo').querySelector('img')).toHaveAttribute(
      'src',
      'http://127.0.0.1:8000/api/v1/public/cms-media/logo_dark-02.png'
    );
  });
});
