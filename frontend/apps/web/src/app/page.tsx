import { LandingPageClient } from '../components/LandingPageClient';
import { SeoJsonLd } from '../components/SeoJsonLd';
import { fetchPublicSite } from '../lib/public-site';

export const dynamic = 'force-dynamic';

export default async function HomePage(): Promise<React.JSX.Element> {
  const site = await fetchPublicSite();

  return (
    <>
      <SeoJsonLd site={site} />
      <LandingPageClient initialSite={site} />
    </>
  );
}
