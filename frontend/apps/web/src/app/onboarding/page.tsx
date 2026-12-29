import * as React from 'react';
import type { Metadata } from 'next';
import { OnboardingPageClient } from '../../components/OnboardingPageClient';
import { fetchPublicSite } from '../../lib/public-site';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const site = await fetchPublicSite();
  const brandNameAr = site.branding.ar.platform_name || 'أكيورا ستور';
  return {
    title: `تأسيس مساحة عمل منشأتك`,
    description: `أكمل إعداد منشأتك وادخل مباشرة إلى لوحة التحكم في ${brandNameAr}.`,
    robots: {
      index: false,
      follow: false,
    },
  };
}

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
