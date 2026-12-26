import * as React from 'react';
import { CheckoutPageClient } from '../../components/CheckoutPageClient';
import {
  fetchCheckoutOptions,
  fetchPublicSite,
  type BillingCycle,
} from '../../lib/public-site';

export const dynamic = 'force-dynamic';

interface CheckoutPageProps {
  searchParams: Promise<{ plan?: string; cycle?: string }>;
}

export default async function CheckoutPage({
  searchParams,
}: CheckoutPageProps): Promise<React.JSX.Element> {
  const [site, options, params] = await Promise.all([
    fetchPublicSite(),
    fetchCheckoutOptions(),
    searchParams,
  ]);

  const initialCycle: BillingCycle = params.cycle === 'yearly' ? 'yearly' : 'monthly';

  return (
    <CheckoutPageClient
      initialSite={site}
      initialOptions={options}
      initialPlanId={params.plan}
      initialCycle={initialCycle}
    />
  );
}
