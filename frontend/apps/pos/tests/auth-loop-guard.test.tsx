import * as React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountingUiProvider } from '@accounting/ui';
import { PosAuthProvider, usePosAuth } from '../src/context/PosAuthContext';
import { posApi } from '../src/lib/api';
import {
  extractSubdomainSlug,
  getActivePosTenantSlug,
  setPosTenantSlug,
  setPosToken,
} from '../src/lib/tenant';
import { getPosDb } from '../src/offline/posDb';
import { LoginPage } from '../src/pages/LoginPage';

const TEST_SLUG = 'pos-loop-guard-test';

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function PosProbe(): React.JSX.Element {
  const { authStatus, bootstrap, registers } = usePosAuth();
  return (
    <div>
      <span data-testid="pos-auth-status">{authStatus}</span>
      <span data-testid="pos-tenant-name">{bootstrap?.tenant.name ?? 'none'}</span>
      <span data-testid="pos-registers-count">{registers.length}</span>
    </div>
  );
}

describe('Phase 18 (v2.5) — POS Auth Hydrate Loop Guard & Per-Tab Tenant Isolation', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState({}, '', '/');
    const db = getPosDb(TEST_SLUG);
    await Promise.all([
      db.kvState.clear(),
      db.items.clear(),
      db.contacts.clear(),
      db.pendingSyncOrders.clear(),
    ]);
  });

  it('hydrates POS bootstrap and snapshot exactly once without entering an infinite refresh loop', async () => {
    setPosTenantSlug(TEST_SLUG);
    setPosToken('valid-pos-token-123', TEST_SLUG);

    let bootstrapCalls = 0;
    let snapshotCalls = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/api/v1/tenant/bootstrap') && !url.includes('bootstrap-snapshot')) {
        bootstrapCalls += 1;
        return Promise.resolve(
          jsonResponse({
            success: true,
            message: 'OK',
            data: {
              tenant: {
                id: 'ten-pos-1',
                name: 'كافيه الاختبار',
                slug: TEST_SLUG,
                status: 'active',
                locale: 'ar',
                currency: 'SAR',
                settings: { name_ar: 'كافيه الاختبار', name_en: 'Test Cafe' },
                features: { pos_retail: true, pos_fnb: true },
                branding: { primary_color: '#0F766E' },
              },
              user: {
                id: 'usr-pos-1',
                name: 'كاشير 1',
                email: 'cashier@test.local',
                branch_access_mode: 'all',
                permissions: ['pos.access', 'pos.sessions.manage'],
              },
            },
          })
        );
      }

      if (url.includes('/api/v1/tenant/pos/bootstrap-snapshot')) {
        snapshotCalls += 1;
        return Promise.resolve(
          jsonResponse({
            success: true,
            message: 'OK',
            data: {
              snapshot_generated_at: '2026-12-28T10:00:00Z',
              registers: [
                {
                  id: 'reg-loop-1',
                  branch_id: 'br-1',
                  code: 'POS-01',
                  name_ar: 'كاشير 1',
                  name_en: 'Register 1',
                  mode: 'retail',
                  thermal_width_mm: 80,
                  max_cashier_discount_percent: '5.00',
                  is_active: true,
                },
              ],
              active_register: {
                id: 'reg-loop-1',
                branch_id: 'br-1',
                code: 'POS-01',
                name_ar: 'كاشير 1',
                name_en: 'Register 1',
                mode: 'retail',
                thermal_width_mm: 80,
                max_cashier_discount_percent: '5.00',
                is_active: true,
              },
              open_session: null,
              items: [],
              categories: [],
              modifier_groups: [],
              tax_rates: [],
              contacts: [],
              dining_areas: [],
              tables: [],
              tenant: {
                name_ar: 'كافيه الاختبار',
                name_en: 'Test Cafe',
                vat_number: '310123456700003',
                cr_number: '1010123456',
                currency: 'SAR',
                features: { pos_retail: true, pos_fnb: true },
                branding: { primary_color: '#0F766E' },
              },
              thermal_template: null,
            },
          })
        );
      }

      return Promise.resolve(jsonResponse({ success: false, message: 'Not Found' }, 404));
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" disableToaster>
        <PosAuthProvider>
          <PosProbe />
        </PosAuthProvider>
      </AccountingUiProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('pos-auth-status')).toHaveTextContent('authenticated');
      expect(screen.getByTestId('pos-tenant-name')).toHaveTextContent('كافيه الاختبار');
      expect(screen.getByTestId('pos-registers-count')).toHaveTextContent('1');
    });

    // Give React time to settle and prove no repeated effect loop occurs
    await new Promise((resolve) => setTimeout(resolve, 120));

    expect(bootstrapCalls).toBe(1);
    expect(snapshotCalls).toBe(1);
  });

  it('isolates per-tab POS tenant slug in sessionStorage without mutating shared localStorage on ?tenant= query', () => {
    window.localStorage.setItem('pos_tenant_slug', 'ofoq-trading');
    window.history.replaceState({}, '', '/?tenant=najd-cafe');

    expect(getActivePosTenantSlug()).toBe('najd-cafe');
    expect(window.sessionStorage.getItem('pos_tenant_slug')).toBe('najd-cafe');
    // Another open tab's shared localStorage default remains untouched
    expect(window.localStorage.getItem('pos_tenant_slug')).toBe('ofoq-trading');

    expect(extractSubdomainSlug('ofoq-trading.erp.sa', 'erp.sa')).toBe('ofoq-trading');
    expect(extractSubdomainSlug('superadmin.erp.sa', 'erp.sa')).toBeNull();
  });

  it('renders POS unified login without a company slug input and supports multi-workspace selection (Phase 21)', async () => {
    const user = userEvent.setup();

    const unifiedSpy = vi.spyOn(posApi, 'unifiedLogin').mockResolvedValue({
      mode: 'select_workspace',
      selection_token: 'pos-sel-tok-1234567890123456789012345678',
      expires_in_seconds: 300,
      workspaces: [
        {
          id: 't-cafe',
          slug: 'najd-cafe',
          name: 'مقهى نجد',
          name_ar: 'مقهى نجد المختص',
          name_en: 'Najd Specialty Cafe',
          status: 'active',
          billing_only: false,
          is_readonly: false,
        },
        {
          id: 't-mart',
          slug: 'ofoq-mart',
          name: 'متجر أفق',
          name_ar: 'متجر أفق للتجزئة',
          name_en: 'Ofoq Retail Mart',
          status: 'active',
          billing_only: false,
          is_readonly: false,
        },
      ],
    });

    const selectSpy = vi.spyOn(posApi, 'selectWorkspace').mockResolvedValue({
      mode: 'authenticated',
      token: 'pos-tok-cafe-01',
      tenant: { id: 't-cafe', slug: 'najd-cafe', name: 'مقهى نجد المختص', status: 'active' },
      user: { id: 'u-cashier', name: 'كاشير نجد', email: 'cashier@multi.test' },
    });

    vi.spyOn(posApi, 'getBootstrap').mockResolvedValue({
      tenant: {
        id: 't-cafe',
        name: 'مقهى نجد المختص',
        slug: 'najd-cafe',
        status: 'active',
        locale: 'ar',
        currency: 'SAR',
        settings: { name_ar: 'مقهى نجد المختص', name_en: 'Najd Cafe' },
        features: { pos_fnb: true },
        branding: { primary_color: '#0F766E' },
      },
      user: {
        id: 'u-cashier',
        name: 'كاشير نجد',
        email: 'cashier@multi.test',
        branch_access_mode: 'all',
        permissions: ['pos.access'],
      },
    });

    vi.spyOn(posApi, 'getBootstrapSnapshot').mockResolvedValue({
      snapshot_at: '2026-12-28T10:00:00Z',
      tenant_tax_profile: {
        name_ar: 'مقهى نجد المختص',
        name_en: 'Najd Cafe',
        vat_number: '310123456700003',
        cr_number: '1010123456',
        currency: 'SAR',
        features: { pos_fnb: true },
        branding: { primary_color: '#0F766E' },
      },
      registers: [],
      active_register: null,
      open_session: null,
      categories: [],
      items: [],
      modifier_groups: [],
      tax_rates: [],
      contacts: [],
      dining_areas: [],
      tables: [],
      held_orders: [],
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <PosAuthProvider>
          <MemoryRouter initialEntries={['/login']}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/shift" element={<div data-testid="pos-shift-landed">شاشة الوردية</div>} />
            </Routes>
          </MemoryRouter>
        </PosAuthProvider>
      </AccountingUiProvider>
    );

    // Company slug input is NOT rendered in POS unified login
    expect(screen.queryByLabelText(/معرّف المنشأة|Company Identifier/i)).toBeNull();

    await user.type(screen.getByLabelText(/^البريد الإلكتروني/), 'cashier@multi.test');
    await user.type(screen.getByLabelText(/^كلمة المرور/), 'Cashier123!');
    await user.click(screen.getByRole('button', { name: 'دخول ومزامنة نقطة البيع' }));

    await waitFor(() => {
      expect(unifiedSpy).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'cashier@multi.test', password: 'Cashier123!' })
      );
    });

    expect(await screen.findByTestId('pos-workspace-picker-step')).toBeInTheDocument();
    await user.click(screen.getByTestId('pos-workspace-card-najd-cafe'));

    await waitFor(() => {
      expect(selectSpy).toHaveBeenCalledWith({
        selection_token: 'pos-sel-tok-1234567890123456789012345678',
        tenant_slug: 'najd-cafe',
      });
    });

    expect(await screen.findByTestId('pos-shift-landed')).toBeInTheDocument();
  });
});
