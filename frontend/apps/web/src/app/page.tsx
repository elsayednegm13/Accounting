import { LandingPageClient } from '../components/LandingPageClient';
import { fetchPublicSite } from '../lib/public-site';

export const dynamic = 'force-dynamic';

export default async function HomePage(): Promise<React.JSX.Element> {
  const site = await fetchPublicSite();

  return <LandingPageClient initialSite={site} />;
}
