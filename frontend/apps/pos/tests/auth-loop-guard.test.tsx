import * as React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountingUiProvider } from '@accounting/ui';
import { PosAuthProvider, usePosAuth } from '../src/context/PosAuthContext';
import {
  extractSubdomainSlug,
  getActivePosTenantSlug,
  setPosTenantSlug,
  setPosToken,
} from '../src/lib/tenant';
import { getPosDb } from '../src/offline/posDb';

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
});
