import * as React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetPlatformBrandingCache } from '@accounting/shared';
import { AccountingUiProvider } from '@accounting/ui';
import { PosAuthProvider } from '../src/context/PosAuthContext';
import { LoginPage } from '../src/pages/LoginPage';

beforeEach(() => {
  window.localStorage.clear();
  resetPlatformBrandingCache();
  document.title = '';
  document.head
    .querySelectorAll('link[data-platform-favicon="true"], link[data-platform-apple-icon="true"]')
    .forEach((n) => n.remove());
});

afterEach(() => {
  vi.restoreAllMocks();
  resetPlatformBrandingCache();
});

describe('Phase 23 — POS App Dynamic Platform Branding Propagation', () => {
  it('fetches /api/v1/public/branding on POS LoginPage and dynamically updates brand name, document.title, and favicon', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/public/branding')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              name_ar: 'متجر النخبة',
              name_en: 'Elite Store',
              tagline_ar: 'منظومة الأعمال السحابية المتكاملة',
              tagline_en: 'Unified Cloud Commerce Platform',
              primary_color: '#0F766E',
              secondary_color: '#0284C7',
              accent_color: '#0284C7',
              radius: '0.75rem',
              logo_light_url: 'https://store-accura.com/api/v1/public/cms-media/logo_light-pos.png',
              logo_dark_url: null,
              favicon_url: 'https://store-accura.com/api/v1/public/cms-media/favicon-pos.png',
              og_image_url: null,
              website_url: 'https://store-accura.com',
              support_email: 'support@store-accura.com',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ success: false }), { status: 404 });
    });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
          <PosAuthProvider>
            <LoginPage />
          </PosAuthProvider>
        </AccountingUiProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('متجر النخبة').length).toBeGreaterThan(0);
    });

    expect(document.title).toBe('متجر النخبة — نقطة البيع');

    const iconLink = document.head.querySelector<HTMLLinkElement>('link[data-platform-favicon="true"]');
    expect(iconLink?.href).toBe('https://store-accura.com/api/v1/public/cms-media/favicon-pos.png');
  });
});
