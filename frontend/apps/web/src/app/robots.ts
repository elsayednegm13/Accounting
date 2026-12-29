import type { MetadataRoute } from 'next';
import {
  fetchPublicSite,
  resolveCanonicalBaseUrl,
  resolveSiteSeo,
} from '../lib/public-site';

export const dynamic = 'force-dynamic';

export default async function robots(): Promise<MetadataRoute.Robots> {
  const site = await fetchPublicSite();
  const seo = resolveSiteSeo(site);
  const canonicalBase = resolveCanonicalBaseUrl(site);

  if (!seo.robots_index) {
    return {
      rules: {
        userAgent: '*',
        disallow: '/',
      },
      sitemap: `${canonicalBase}/sitemap.xml`,
      host: canonicalBase,
    };
  }

  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/checkout', '/onboarding', '/api/'],
    },
    sitemap: `${canonicalBase}/sitemap.xml`,
    host: canonicalBase,
  };
}
