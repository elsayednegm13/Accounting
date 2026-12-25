import * as React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LandingPageClient } from '../src/components/LandingPageClient';
import { DEFAULT_PUBLIC_SITE_PAYLOAD } from '../src/lib/public-site';

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.dir = '';
  document.documentElement.className = '';
  document.documentElement.removeAttribute('style');
});

describe('@accounting/web dynamic landing page', () => {
  it('injects dynamic platform branding CSS variables, toggles RTL/LTR, and switches monthly/yearly pricing', async () => {
    const user = userEvent.setup();
    const customSite = {
      ...DEFAULT_PUBLIC_SITE_PAYLOAD,
      branding: {
        ...DEFAULT_PUBLIC_SITE_PAYLOAD.branding,
        meta: {
          primary_color: '#1D4ED8',
          accent_color: '#0EA5E9',
          radius: '0.75rem',
        },
      },
    };

    render(<LandingPageClient initialSite={customSite} disableToaster />);

    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.style.getPropertyValue('--brand-primary')).toBe('#1D4ED8');

    // Monthly price displayed with tabular-nums
    const startupPrice = screen.getByTestId('plan-price-startup-services');
    expect(startupPrice).toHaveClass('tabular-nums');
    expect(startupPrice).toHaveTextContent('199.00 ر.س');

    // Switch to yearly pricing
    await user.click(screen.getByRole('button', { name: /سنوي/i }));
    expect(screen.getByTestId('plan-price-startup-services')).toHaveTextContent('1,990.00 ر.س');

    // Switch to English (LTR)
    await user.click(screen.getByRole('button', { name: 'EN' }));
    expect(document.documentElement.dir).toBe('ltr');
    expect(screen.getByTestId('plan-price-startup-services')).toHaveTextContent('1,990.00 SAR');
  });

  it('submits the public contact form to /api/v1/public/contact and displays the returned ticket number', async () => {
    const user = userEvent.setup();

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          message: 'Support request received successfully.',
          data: {
            ticket: {
              id: '01900000-0000-7000-8000-000000000001',
              ticket_number: 'TKT-2026-0042',
              source: 'website',
              department: 'sales',
              status: 'open',
              subject: 'Enterprise POS inquiry',
            },
          },
          errors: null,
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      )
    );

    render(<LandingPageClient initialSite={DEFAULT_PUBLIC_SITE_PAYLOAD} disableToaster />);

    await user.type(screen.getByLabelText(/الاسم الكامل/i), 'سالم الدوسري');
    await user.type(screen.getByLabelText(/البريد الإلكتروني/i), 'salem@example.sa');
    await user.type(screen.getByLabelText(/الموضوع/i), 'طلب عرض تجريبي للمطاعم');
    await user.type(screen.getByLabelText(/تفاصيل الطلب/i), 'نرغب في تجربة الكاشير Offline وشاشة المطبخ.');

    await user.click(screen.getByRole('button', { name: /إرسال الطلب/i }));

    await waitFor(() => {
      expect(screen.getByTestId('contact-ticket-confirmation')).toHaveTextContent('TKT-2026-0042');
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(String(url)).toContain('/public/contact');
    expect(init?.method).toBe('POST');
  });
});
