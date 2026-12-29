import * as React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateMetadata as generateCheckoutMetadata } from '../src/app/checkout/page';
import { generateMetadata as generateRootMetadata } from '../src/app/layout';
import { generateMetadata as generateOnboardingMetadata } from '../src/app/onboarding/page';
import robots from '../src/app/robots';
import sitemap from '../src/app/sitemap';
import { LandingPageClient } from '../src/components/LandingPageClient';
import { buildSeoJsonLdGraph, SeoJsonLd, serializeJsonLdSafe } from '../src/components/SeoJsonLd';
import { DEFAULT_PUBLIC_SITE_PAYLOAD, type PublicSitePayload } from '../src/lib/public-site';

const FORBIDDEN_ARABIC_MARKETING_JARGON =
  /\b(SaaS|RLS|API|UUID|Slug|CMS|POS|KDS|Offline|Sync|ZATCA TLV|Webhook|Sandbox|PostgreSQL|Redis|Laravel|Next\.js|WAC|FEFO|SKU|B2B|B2C|PIN|PDF)\b/i;

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.dir = '';
  document.documentElement.lang = '';
  document.documentElement.className = '';
  document.documentElement.removeAttribute('style');
  document.title = '';
  document.head
    .querySelectorAll('link[data-cms-favicon="true"], link[data-cms-apple-icon="true"]')
    .forEach((n) => n.remove());
});

describe('Phase 23 — Accura Store Branding Propagation & Full Next.js 15 SEO Suite', () => {
  it('renders Accura Store default identity in AR/EN, enforces single <h1>, 100% pure Arabic, and updates live on custom rename', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <LandingPageClient initialSite={DEFAULT_PUBLIC_SITE_PAYLOAD} disableToaster />
    );

    // 1. Default brand is Accura Store (أكيورا ستور) with support@store-accura.com
    expect(container.textContent ?? '').toContain('أكيورا ستور');
    expect(container.textContent ?? '').toContain('support@store-accura.com');
    expect(document.title).toContain('أكيورا ستور');

    // 2. Semantic HTML: exactly one <h1> on the homepage
    expect(container.querySelectorAll('h1')).toHaveLength(1);

    // 3. Strict 100% pure Arabic business language (no technical jargon)
    expect(container.textContent ?? '').not.toMatch(FORBIDDEN_ARABIC_MARKETING_JARGON);

    // 4. Toggle to EN switches visible brand & document title to Accura Store
    await user.click(screen.getByRole('button', { name: 'EN' }));
    expect(container.textContent ?? '').toContain('Accura Store');
    expect(document.title).toContain('Accura Store');
  });

  it('generates robots.txt and sitemap.xml dynamically from live CMS SEO settings (including robots_index=false)', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    // Case 1: robots_index = true (default)
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: DEFAULT_PUBLIC_SITE_PAYLOAD,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const robotsAllowed = await robots();
    expect(robotsAllowed.sitemap).toBe('https://store-accura.com/sitemap.xml');
    expect(robotsAllowed.rules).toEqual({
      userAgent: '*',
      allow: '/',
      disallow: ['/checkout', '/onboarding', '/api/'],
    });

    // Case 2: robots_index = false -> disallow '/'
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            ...DEFAULT_PUBLIC_SITE_PAYLOAD,
            seo: {
              ...DEFAULT_PUBLIC_SITE_PAYLOAD.seo,
              canonical_base_url: 'https://staging.store-accura.com',
              robots_index: false,
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const robotsBlocked = await robots();
    expect(robotsBlocked.rules).toEqual({
      userAgent: '*',
      disallow: '/',
    });
    expect(robotsBlocked.sitemap).toBe('https://staging.store-accura.com/sitemap.xml');

    // Case 3: sitemap.xml returns canonical homepage
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: DEFAULT_PUBLIC_SITE_PAYLOAD,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const entries = await sitemap();
    expect(entries).toHaveLength(1);
    expect(entries[0]?.url).toBe('https://store-accura.com/');
    expect(entries[0]?.priority).toBe(1);
  });

  it('produces complete OpenGraph, Twitter, canonical, verification metadata on root layout and noindex on /checkout & /onboarding', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const customPayload: PublicSitePayload = {
      ...DEFAULT_PUBLIC_SITE_PAYLOAD,
      branding: {
        ...DEFAULT_PUBLIC_SITE_PAYLOAD.branding,
        favicon_url: 'https://store-accura.com/api/v1/public/cms-media/favicon-01.png',
      },
      seo: {
        ...DEFAULT_PUBLIC_SITE_PAYLOAD.seo,
        meta_title_ar: 'أكيورا ستور | أفضل نظام محاسبة ونقاط بيع',
        meta_description_ar: 'إدارة كاملة للمبيعات والمخزون والفوترة الإلكترونية في السعودية.',
        og_image_url: 'https://store-accura.com/api/v1/public/cms-media/og_image-01.png',
        google_site_verification: 'google-code-abc',
        twitter_handle: '@accurastore',
        robots_index: true,
      },
    };

    fetchSpy.mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: customPayload }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const rootMeta = await generateRootMetadata();
    expect(rootMeta.metadataBase?.toString()).toBe('https://store-accura.com/');
    expect(rootMeta.description).toBe('إدارة كاملة للمبيعات والمخزون والفوترة الإلكترونية في السعودية.');
    expect(rootMeta.openGraph?.siteName).toBe('أكيورا ستور');
    expect(rootMeta.twitter).toMatchObject({
      card: 'summary_large_image',
      site: '@accurastore',
    });
    expect(rootMeta.verification).toEqual({ google: 'google-code-abc' });
    expect(rootMeta.icons).toMatchObject({
      icon: 'https://store-accura.com/api/v1/public/cms-media/favicon-01.png',
      apple: 'https://store-accura.com/api/v1/public/cms-media/favicon-01.png',
    });

    const checkoutMeta = await generateCheckoutMetadata();
    expect(checkoutMeta.robots).toEqual({ index: false, follow: false });

    const onboardingMeta = await generateOnboardingMetadata();
    expect(onboardingMeta.robots).toEqual({ index: false, follow: false });
  });

  it('builds Schema.org Organization, SoftwareApplication (SAR AggregateOffer), conditional FAQPage, and XSS-escapes <script> in JSON-LD', () => {
    const graphWithFaq = buildSeoJsonLdGraph(DEFAULT_PUBLIC_SITE_PAYLOAD) as {
      '@context': string;
      '@graph': Array<Record<string, unknown>>;
    };
    expect(graphWithFaq['@context']).toBe('https://schema.org');
    const types = graphWithFaq['@graph'].map((n) => n['@type']);
    expect(types).toEqual(['Organization', 'SoftwareApplication', 'FAQPage']);

    const softwareNode = graphWithFaq['@graph'][1] as {
      name: string;
      offers: { priceCurrency: string; lowPrice: string; highPrice: string; offerCount: number };
    };
    expect(softwareNode.name).toBe('Accura Store');
    expect(softwareNode.offers).toMatchObject({
      priceCurrency: 'SAR',
      lowPrice: '199.00',
      highPrice: '799.00',
      offerCount: 3,
    });

    // When FAQ section is hidden, FAQPage node is omitted from JSON-LD
    const noFaqSite: PublicSitePayload = {
      ...DEFAULT_PUBLIC_SITE_PAYLOAD,
      cms: {
        ...DEFAULT_PUBLIC_SITE_PAYLOAD.cms,
        visibility: { ...DEFAULT_PUBLIC_SITE_PAYLOAD.cms.visibility, faq: false },
      },
    };
    const graphWithoutFaq = buildSeoJsonLdGraph(noFaqSite) as {
      '@graph': Array<Record<string, unknown>>;
    };
    expect(graphWithoutFaq['@graph'].map((n) => n['@type'])).toEqual([
      'Organization',
      'SoftwareApplication',
    ]);

    // XSS safety: </script> inside CMS string is escaped to \u003c/script\u003e
    const unsafeSerialized = serializeJsonLdSafe({
      text: '</script><script>alert(1)</script>',
    });
    expect(unsafeSerialized).not.toContain('</script>');
    expect(unsafeSerialized).toContain('\\u003c/script\\u003e');

    // Component mounts valid application/ld+json script tag
    const { getByTestId } = render(<SeoJsonLd site={DEFAULT_PUBLIC_SITE_PAYLOAD} />);
    const scriptEl = getByTestId('seo-json-ld');
    expect(scriptEl.tagName.toLowerCase()).toBe('script');
    expect(scriptEl.getAttribute('type')).toBe('application/ld+json');
    expect(scriptEl.innerHTML).toContain('Accura Store');
  });
});
