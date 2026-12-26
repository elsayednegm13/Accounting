import * as React from 'react';
import { OnboardingPageClient } from '../../components/OnboardingPageClient';
import { fetchPublicSite } from '../../lib/public-site';

export const dynamic = 'force-dynamic';

interface OnboardingPageProps {
  searchParams: Promise<{ token?: string; session?: string }>;
}

export default async function OnboardingPage({
  searchParams,
}: OnboardingPageProps): Promise<React.JSX.Element> {
  const [site, params] = await Promise.all([fetchPublicSite(), searchParams]);

  return (
    <OnboardingPageClient
      initialSite={site}
      onboardingToken={(params.token ?? '').trim()}
      sessionToken={(params.session ?? '').trim() || undefined}
    />
  );
}
