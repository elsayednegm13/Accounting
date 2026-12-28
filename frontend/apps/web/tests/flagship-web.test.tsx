import * as React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

const routerPushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: routerPushMock,
    replace: routerPushMock,
    prefetch: vi.fn(),
  }),
}));

import { CheckoutPageClient } from '../src/components/CheckoutPageClient';
import { LandingPageClient } from '../src/components/LandingPageClient';
import { OnboardingPageClient } from '../src/components/OnboardingPageClient';
import {
  DEFAULT_CHECKOUT_OPTIONS,
  DEFAULT_PUBLIC_SITE_PAYLOAD,
} from '../src/lib/public-site';

const FORBIDDEN_ARABIC_MARKETING_JARGON =
  /\b(SaaS|RLS|API|UUID|Slug|CMS|POS|KDS|Offline|Sync|ZATCA TLV|Webhook|Sandbox|PostgreSQL|Redis|Laravel|Next\.js|WAC|FEFO|SKU|B2B|B2C|PIN|PDF)\b/i;

afterEach(() => {
  vi.restoreAllMocks();
  routerPushMock.mockReset();
  document.documentElement.dir = '';
  document.documentElement.lang = '';
  document.documentElement.className = '';
  document.documentElement.removeAttribute('style');
});

describe('Phase 14 — Flagship Marketing Website, Self-Serve Checkout & Instant Onboarding', () => {
  it('renders flagship homepage with interactive 4-sector showcase, submits quote request, and enforces 100% pure Arabic marketing language', async () => {
    const user = userEvent.setup();

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          message: 'Quote request submitted successfully.',
          data: {
            lead: {
              id: '01900000-0000-7000-8000-000000000099',
              lead_number: 'LEAD-2026-0099',
              inquiry_type: 'quote_request',
              status: 'new',
              name: 'سلطان الدوسري',
              email: 'sultan@riyadh.sa',
            },
          },
          errors: null,
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const { container } = render(
      <LandingPageClient initialSite={DEFAULT_PUBLIC_SITE_PAYLOAD} disableToaster />
    );

    // 1. Strict anti-jargon check across the entire rendered Arabic homepage
    expect(container.textContent ?? '').not.toMatch(FORBIDDEN_ARABIC_MARKETING_JARGON);

    // 2. Interactive 4-industry tabs switch content cleanly
    await user.click(screen.getByTestId('industry-tab-pharmacy'));
    expect(await screen.findByTestId('industry-panel-pharmacy')).toHaveTextContent(
      /رادار الصلاحية/
    );
    expect(container.textContent ?? '').not.toMatch(FORBIDDEN_ARABIC_MARKETING_JARGON);

    await user.click(screen.getByTestId('industry-tab-fnb'));
    expect(await screen.findByTestId('industry-panel-fnb')).toHaveTextContent(/شاشة مطبخ فورية/);

    await user.click(screen.getByTestId('industry-tab-services'));
    expect(await screen.findByTestId('industry-panel-services')).toHaveTextContent(
      /مراكز التكلفة/
    );

    // 3. Switch to Quote Request tab and submit live payload
    await user.click(screen.getByTestId('tab-quote-form'));
    await user.type(screen.getByLabelText(/الاسم الكامل/i), 'سلطان الدوسري');
    await user.type(screen.getByLabelText(/البريد الإلكتروني الرسمي/i), 'sultan@riyadh.sa');
    await user.type(screen.getByLabelText(/اسم المنشأة/i), 'مجموعة الرياض للضيافة');
    await user.type(
      screen.getByLabelText(/متطلبات منشأتك/i),
      'نرغب في عرض سعر سنوي شامل لعدد 6 فروع في الرياض وجدة.'
    );

    await user.click(screen.getByTestId('submit-quote-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('quote-lead-confirmation')).toHaveTextContent('LEAD-2026-0099');
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(String(fetchSpy.mock.calls[0]?.[0])).toContain('/public/quote-requests');
  });

  it('calculates exact 15% VAT in /checkout using decimal.js and redirects to /onboarding?token=... after instant confirmation', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              session: {
                id: 'sess-1',
                session_token: 'chk_live_001',
                plan_id: 'fallback-business',
                billing_cycle: 'monthly',
                gateway_code: 'sandbox',
                status: 'pending',
                currency: 'SAR',
                subtotal: '449.0000',
                tax_rate: '15.0000',
                tax_amount: '67.3500',
                total: '516.3500',
              },
              payment_instructions: {},
              idempotent_replay: false,
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              session: {
                id: 'sess-1',
                session_token: 'chk_live_001',
                status: 'paid',
                subtotal: '449.0000',
                tax_rate: '15.0000',
                tax_amount: '67.3500',
                total: '516.3500',
                currency: 'SAR',
                plan_id: 'fallback-business',
                billing_cycle: 'monthly',
                gateway_code: 'sandbox',
              },
              onboarding_token: 'onb_live_123',
              onboarding_url: 'http://localhost:3000/onboarding?token=onb_live_123',
              paid: true,
              message: 'Payment confirmed.',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    const { container } = render(
      <CheckoutPageClient
        initialSite={DEFAULT_PUBLIC_SITE_PAYLOAD}
        initialOptions={DEFAULT_CHECKOUT_OPTIONS}
        initialPlanId="fallback-business"
        initialCycle="monthly"
        disableToaster
        onNavigate={onNavigate}
      />
    );

    // Anti-jargon audit on Arabic checkout page
    expect(container.textContent ?? '').not.toMatch(FORBIDDEN_ARABIC_MARKETING_JARGON);

    // Exact decimal.js 15% VAT check: 449.00 + 67.35 = 516.35
    expect(screen.getByTestId('checkout-subtotal')).toHaveTextContent('449.00 ر.س');
    expect(screen.getByTestId('checkout-vat')).toHaveTextContent('67.35 ر.س');
    expect(screen.getByTestId('checkout-total')).toHaveTextContent('516.35 ر.س');

    await user.type(screen.getByLabelText(/الاسم الكامل/i), 'طارق العتيبي');
    await user.type(screen.getByLabelText(/البريد الإلكتروني/i), 'tariq@noor.sa');
    await user.click(screen.getByTestId('checkout-submit-btn'));

    await waitFor(() => {
      expect(onNavigate).toHaveBeenCalledWith(
        '/onboarding?token=onb_live_123&session=chk_live_001'
      );
    });

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(String(fetchSpy.mock.calls[0]?.[0])).toContain('/public/checkout/sessions');
    expect(String(fetchSpy.mock.calls[1]?.[0])).toContain('/public/checkout/sessions/chk_live_001/confirm');
  });

  it('supports Direct Bank Transfer checkout with IBAN display and receipt upload', async () => {
    const user = userEvent.setup();

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              session: {
                id: 'sess-bank-1',
                session_token: 'chk_bank_001',
                plan_id: 'fallback-startup',
                billing_cycle: 'yearly',
                gateway_code: 'bank_transfer',
                status: 'pending',
                currency: 'SAR',
                subtotal: '1990.0000',
                tax_rate: '15.0000',
                tax_amount: '298.5000',
                total: '2288.5000',
              },
              payment_instructions: {},
              idempotent_replay: false,
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              session: {
                id: 'sess-bank-1',
                session_token: 'chk_bank_001',
                plan_id: 'fallback-startup',
                billing_cycle: 'yearly',
                gateway_code: 'bank_transfer',
                status: 'awaiting_bank_approval',
                currency: 'SAR',
                subtotal: '1990.0000',
                tax_rate: '15.0000',
                tax_amount: '298.5000',
                total: '2288.5000',
                payer_email: 'noura@qahwa.sa',
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    render(
      <CheckoutPageClient
        initialSite={DEFAULT_PUBLIC_SITE_PAYLOAD}
        initialOptions={DEFAULT_CHECKOUT_OPTIONS}
        initialPlanId="fallback-startup"
        initialCycle="yearly"
        disableToaster
      />
    );

    await user.click(screen.getByTestId('gateway-option-bank_transfer'));
    expect(screen.getByTestId('bank-transfer-panel')).toHaveTextContent(
      'SA0380000000608010167519'
    );

    await user.type(screen.getByLabelText(/الاسم الكامل/i), 'نورة القحطاني');
    await user.type(screen.getByLabelText(/البريد الإلكتروني/i), 'noura@qahwa.sa');

    const receiptFile = new File(['bank-transfer-bytes'], 'transfer-receipt.png', {
      type: 'image/png',
    });
    await user.upload(screen.getByTestId('bank-receipt-file-input'), receiptFile);
    await user.click(screen.getByTestId('checkout-submit-btn'));

    expect(await screen.findByTestId('bank-receipt-confirmation')).toHaveTextContent(
      /تم استلام إيصال التحويل بنجاح/
    );
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(String(fetchSpy.mock.calls[1]?.[0])).toContain(
      '/public/checkout/sessions/chk_bank_001/bank-receipt'
    );
  });

  it('validates live workspace handle availability in /onboarding, completes provisioning, displays invoice number, and redirects to /auth/handoff', async () => {
    const user = userEvent.setup();
    const onRedirect = vi.fn();

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/public/onboarding/check-slug')) {
        if (url.includes('slug=superadmin')) {
          return new Response(
            JSON.stringify({
              success: true,
              data: { slug: 'superadmin', available: false, reason: 'reserved' },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(
          JSON.stringify({
            success: true,
            data: { slug: 'al-noor', available: true, reason: null },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.includes('/public/onboarding/complete')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              tenant: {
                id: 'ten-99',
                name: 'شركة النور للتجارة',
                slug: 'al-noor',
                status: 'active',
              },
              tenant_slug: 'al-noor',
              portal_url: 'http://localhost:5175',
              handoff_url: 'http://localhost:5175/auth/handoff?token=hnd_secret_999&tenant=al-noor',
              handoff_token: 'hnd_secret_999',
              invoice_number: 'PINV-2026-0077',
              invoice_id: 'pinv-77',
              subscription_id: 'sub-77',
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ success: false }), { status: 404 });
    });

    const { container } = render(
      <OnboardingPageClient
        initialSite={DEFAULT_PUBLIC_SITE_PAYLOAD}
        onboardingToken="onb_live_123"
        disableToaster
        onRedirect={onRedirect}
      />
    );

    // Anti-jargon audit on Arabic onboarding page
    expect(container.textContent ?? '').not.toMatch(FORBIDDEN_ARABIC_MARKETING_JARGON);

    // 1. Check reserved handle first
    const slugInput = screen.getByTestId('onboarding-slug-input');
    await user.type(slugInput, 'superadmin');
    expect(await screen.findByTestId('slug-status-unavailable')).toBeInTheDocument();

    // 2. Replace with valid available handle
    await user.clear(slugInput);
    await user.type(slugInput, 'al-noor');
    expect(await screen.findByTestId('slug-status-available')).toBeInTheDocument();

    // 3. Fill business & owner fields
    await user.type(screen.getByLabelText(/اسم المنشأة \(بالعربية\)/i), 'شركة النور للتجارة');
    await user.click(screen.getByTestId('onboarding-industry-pharmacy'));
    await user.type(screen.getByLabelText(/الاسم الكامل للمالك/i), 'طارق العتيبي');
    await user.type(screen.getByLabelText(/البريد الإلكتروني للدخول/i), 'owner@al-noor.sa');
    await user.type(screen.getByLabelText(/^كلمة المرور/i), 'StrongPass123!');
    await user.type(screen.getByLabelText(/تأكيد كلمة المرور/i), 'StrongPass123!');

    await user.click(screen.getByTestId('onboarding-submit-btn'));

    // 4. Verify celebratory confirmation, invoice number & exact handoff URL
    expect(await screen.findByTestId('onboarding-success-card')).toBeInTheDocument();
    expect(screen.getByTestId('onboarding-invoice-number')).toHaveTextContent('PINV-2026-0077');
    expect(screen.getByTestId('onboarding-handoff-link')).toHaveAttribute(
      'href',
      'http://localhost:5175/auth/handoff?token=hnd_secret_999&tenant=al-noor'
    );
    expect(onRedirect).toHaveBeenCalledWith(
      'http://localhost:5175/auth/handoff?token=hnd_secret_999&tenant=al-noor'
    );

    const completeCall = fetchSpy.mock.calls.find(([url]) =>
      String(url).includes('/public/onboarding/complete')
    );
    expect(completeCall).toBeDefined();
    const sentBody = JSON.parse(String(completeCall?.[1]?.body ?? '{}')) as Record<string, unknown>;
    expect(sentBody.onboarding_token).toBe('onb_live_123');
    expect(sentBody.slug).toBe('al-noor');
    expect(sentBody.industry_template).toBe('retail_pos');
  });
});
