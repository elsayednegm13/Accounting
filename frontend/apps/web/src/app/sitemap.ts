import type { MetadataRoute } from 'next';
import { fetchPublicSite, resolveCanonicalBaseUrl } from '../lib/public-site';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = await fetchPublicSite();
  const canonicalBase = resolveCanonicalBaseUrl(site);

  return [
    {
      url: `${canonicalBase}/`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1.0,
    },
  ];
}
