import * as React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountingUiProvider } from '@accounting/ui';
import { TenantAuthProvider } from '../src/context/TenantAuthContext';
import { getActiveTenantSlug, getTenantToken } from '../src/lib/tenant';
import { HandoffLoginPage } from '../src/pages/HandoffLoginPage';

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Tenant Portal Instant Onboarding Handoff (/auth/handoff)', () => {
  it('exchanges a one-time handoff token, stores Bearer session, and redirects straight to dashboard', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);

      if (url.includes('/api/v1/tenant/auth/handoff-exchange')) {
        return new Response(
          JSON.stringify({
            success: true,
            message: 'Instant login completed successfully.',
            data: {
              token_type: 'Bearer',
              token: 'tenant-instant-bearer-999',
              tenant: { id: 'ten-9', name: 'شركة نور للتجزئة', slug: 'noor-retail' },
              user: { id: 'usr-9', name: 'طارق العتيبي', email: 'tariq@noor-retail.test' },
            },
            errors: null,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.includes('/api/v1/tenant/bootstrap')) {
        return new Response(
          JSON.stringify({
            success: true,
            message: 'OK',
            data: {
              tenant: {
                id: 'ten-9',
                name: 'شركة نور للتجزئة',
                slug: 'noor-retail',
                status: 'active',
                locale: 'ar',
                currency: 'SAR',
                timezone: 'Asia/Riyadh',
                settings: {},
                features: { accounting_core: true },
                branding: {},
                plan: { id: 'p-1', code: 'retail', name_ar: 'التجزئة', name_en: 'Retail' },
              },
              quotas: {
                limits: { max_users: 10, max_branches: 2, max_registers: 2, max_storage_mb: 2048 },
                usage: { users: 1, branches: 1, registers: 0, storage_bytes: 0, storage_mb: '0.00' },
              },
              user: {
                id: 'usr-9',
                name: 'طارق العتيبي',
                email: 'tariq@noor-retail.test',
                locale: 'ar',
                roles: [{ id: 'r-1', code: 'owner', name_ar: 'المالك', name_en: 'Owner' }],
                permissions: ['company.settings.view'],
              },
              unread_notifications_count: 0,
            },
            errors: null,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(
        JSON.stringify({ success: true, message: 'OK', data: { notifications: [], unread_count: 0 }, errors: null }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider>
          <MemoryRouter initialEntries={['/auth/handoff?token=hnd_valid_abc&tenant=noor-retail']}>
            <Routes>
              <Route path="/auth/handoff" element={<HandoffLoginPage />} />
              <Route path="/" element={<div>لوحة التحكم الرئيسية</div>} />
              <Route path="/login" element={<div>تسجيل الدخول</div>} />
            </Routes>
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    expect(await screen.findByText('لوحة التحكم الرئيسية')).toBeInTheDocument();
    await waitFor(() => {
      expect(getTenantToken()).toBe('tenant-instant-bearer-999');
      expect(getActiveTenantSlug()).toBe('noor-retail');
    });
  });

  it('shows a clear Arabic recovery screen when the handoff token is missing or expired', async () => {
    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={null}>
          <MemoryRouter initialEntries={['/auth/handoff']}>
            <Routes>
              <Route path="/auth/handoff" element={<HandoffLoginPage />} />
              <Route path="/login" element={<div>تسجيل الدخول</div>} />
            </Routes>
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    expect(await screen.findByText('تعذر إتمام الدخول الفوري')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /الانتقال إلى تسجيل الدخول/i })).toBeInTheDocument();
  });
});
