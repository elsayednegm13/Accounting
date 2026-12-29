import * as React from 'react';
import { toDecimal } from '@accounting/shared';
import {
  resolveBrandLogo,
  resolveCanonicalBaseUrl,
  resolveOgImageUrl,
  resolveSiteSeo,
  resolveSiteVisibility,
  toAbsoluteSiteUrl,
  type PublicSitePayload,
} from '../lib/public-site';

export interface SeoJsonLdProps {
  site: PublicSitePayload;
}

/**
 * Safely serializes JSON-LD to avoid breaking out of <script> tags
 * even if CMS text includes raw HTML characters (XSS-hardened).
 */
export function serializeJsonLdSafe(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/**
 * Builds the Schema.org @graph (Organization, SoftwareApplication, optional FAQPage)
 * from the live PublicSitePayload using decimal.js for exact SAR price bounds.
 */
export function buildSeoJsonLdGraph(site: PublicSitePayload): Record<string, unknown> {
  const canonicalBase = resolveCanonicalBaseUrl(site);
  const seo = resolveSiteSeo(site);
  const visibility = resolveSiteVisibility(site);
  const brandNameEn = site.branding.en.platform_name || 'Accura Store';
  const brandNameAr = site.branding.ar.platform_name || 'أكيورا ستور';
  const supportEmail =
    (typeof site.branding.meta?.support_email === 'string' && site.branding.meta.support_email.trim()) ||
    site.cms.footer.en.email ||
    site.cms.footer.ar.email ||
    'support@store-accura.com';

  const logoPath = resolveBrandLogo(site, false) || '/images/accura-logo.png';
  const logoUrl = toAbsoluteSiteUrl(logoPath, canonicalBase);
  const ogImageUrl = toAbsoluteSiteUrl(resolveOgImageUrl(site), canonicalBase);

  const planPrices = site.plans
    .map((plan) => {
      try {
        const value = toDecimal(plan.price_monthly || '0');
        return value.gt(0) ? value : null;
      } catch {
        return null;
      }
    })
    .filter((d): d is NonNullable<typeof d> => d !== null);

  let lowPrice = '199.00';
  let highPrice = '799.00';
  if (planPrices.length > 0) {
    let minVal = planPrices[0]!;
    let maxVal = planPrices[0]!;
    for (const price of planPrices.slice(1)) {
      if (price.lt(minVal)) minVal = price;
      if (price.gt(maxVal)) maxVal = price;
    }
    lowPrice = minVal.toFixed(2);
    highPrice = maxVal.toFixed(2);
  }

  const primaryCurrency = site.plans[0]?.currency || 'SAR';

  const organizationNode: Record<string, unknown> = {
    '@type': 'Organization',
    '@id': `${canonicalBase}/#organization`,
    name: brandNameEn,
    alternateName: brandNameAr,
    url: canonicalBase,
    logo: {
      '@type': 'ImageObject',
      url: logoUrl,
    },
    contactPoint: [
      {
        '@type': 'ContactPoint',
        contactType: 'customer support',
        email: supportEmail,
        availableLanguage: ['Arabic', 'English'],
      },
    ],
  };

  const softwareAppNode: Record<string, unknown> = {
    '@type': 'SoftwareApplication',
    '@id': `${canonicalBase}/#software`,
    name: brandNameEn,
    alternateName: brandNameAr,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web, iOS, Android',
    url: canonicalBase,
    image: ogImageUrl,
    description: seo.meta_description_ar,
    inLanguage: ['ar', 'en'],
    publisher: {
      '@id': `${canonicalBase}/#organization`,
    },
    offers: {
      '@type': 'AggregateOffer',
      priceCurrency: primaryCurrency,
      lowPrice,
      highPrice,
      offerCount: site.plans.length,
    },
  };

  const graph: Array<Record<string, unknown>> = [organizationNode, softwareAppNode];

  const faqItems = site.cms.faq.ar.items ?? [];
  if (visibility.faq && faqItems.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${canonicalBase}/#faq`,
      mainEntity: faqItems
        .filter((item) => item.question && item.answer)
        .map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answer,
          },
        })),
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

export function SeoJsonLd({ site }: SeoJsonLdProps): React.JSX.Element {
  const graph = buildSeoJsonLdGraph(site);
  const safeJson = serializeJsonLdSafe(graph);

  return (
    <script
      type="application/ld+json"
      data-testid="seo-json-ld"
      dangerouslySetInnerHTML={{ __html: safeJson }}
    />
  );
}
