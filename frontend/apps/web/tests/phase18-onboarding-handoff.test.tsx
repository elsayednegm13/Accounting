import * as React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OnboardingPageClient } from '../src/components/OnboardingPageClient';
import { DEFAULT_PUBLIC_SITE_PAYLOAD } from '../src/lib/public-site';

describe('Phase 18 (v2.5) — Production Onboarding Handoff URL & Sector Template Mapping', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prefers backend-returned production handoff_url over localhost fallback and sends canonical sector COA template', async () => {
    const user = userEvent.setup();
    const onRedirect = vi.fn();
    const capturedCompletePayloads: Array<Record<string, unknown>> = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);

      if (url.includes('/public/onboarding/check-slug')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { slug: 'al-rihab', available: true, reason: null },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.includes('/public/onboarding/complete')) {
        capturedCompletePayloads.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              tenant: {
                id: 'ten-prod-1',
                name: 'مطعم الرحاب',
                slug: 'al-rihab',
                status: 'active',
              },
              tenant_slug: 'al-rihab',
              portal_url: 'https://al-rihab.accounting.sa',
              handoff_url: 'https://al-rihab.accounting.sa/auth/handoff?token=hnd_prod_888&tenant=al-rihab',
              handoff_token: 'hnd_prod_888',
              invoice_number: 'PINV-2026-0888',
              invoice_id: 'pinv-888',
              subscription_id: 'sub-888',
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ success: false }), { status: 404 });
    });

    render(
      <OnboardingPageClient
        initialSite={DEFAULT_PUBLIC_SITE_PAYLOAD}
        onboardingToken="onb_prod_token_888"
        disableToaster
        onRedirect={onRedirect}
      />
    );

    const slugInput = screen.getByTestId('onboarding-slug-input');
    await user.type(slugInput, 'al-rihab');
    expect(await screen.findByTestId('slug-status-available')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/اسم المنشأة \(بالعربية\)/i), 'مطعم الرحاب');
    await user.click(screen.getByTestId('onboarding-industry-fnb'));
    await user.type(screen.getByLabelText(/الاسم الكامل للمالك/i), 'فهد القحطاني');
    await user.type(screen.getByLabelText(/البريد الإلكتروني للدخول/i), 'owner@al-rihab.sa');
    await user.type(screen.getByLabelText(/^كلمة المرور/i), 'StrongPass123!');
    await user.type(screen.getByLabelText(/تأكيد كلمة المرور/i), 'StrongPass123!');

    await user.click(screen.getByTestId('onboarding-submit-btn'));

    expect(await screen.findByTestId('onboarding-success-card')).toBeInTheDocument();
    expect(capturedCompletePayloads[0]?.industry_template).toBe('fnb_restaurant');

    const expectedProdUrl =
      'https://al-rihab.accounting.sa/auth/handoff?token=hnd_prod_888&tenant=al-rihab';
    expect(screen.getByTestId('onboarding-handoff-link')).toHaveAttribute('href', expectedProdUrl);
    await waitFor(() => {
      expect(onRedirect).toHaveBeenCalledWith(expectedProdUrl);
    });
  });
});
