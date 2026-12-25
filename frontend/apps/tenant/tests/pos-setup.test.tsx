import * as React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountingUiProvider } from '@accounting/ui';
import { TenantLayout } from '../src/components/TenantLayout';
import { TenantAuthProvider } from '../src/context/TenantAuthContext';
import { tenantApi, type TenantBootstrap } from '../src/lib/api';
import { PosSetupPage } from '../src/pages/PosSetupPage';

function makePosBootstrap(posRetail: boolean, posFnb: boolean): TenantBootstrap {
  return {
    tenant: {
      id: '11111111-1111-1111-1111-111111111111',
      name: 'شركة أفق للتجارة',
      slug: 'ofoq-trading',
      status: 'active',
      locale: 'ar',
      currency: 'SAR',
      timezone: 'Asia/Riyadh',
      settings: {},
      features: { accounting_core: true, pos_retail: posRetail, pos_fnb: posFnb },
      branding: { primary_color: '#0F766E' },
      plan: { id: 'p1', code: 'business-pos', name_ar: 'باقة الأعمال', name_en: 'Business POS' },
    },
    quotas: {
      limits: { max_users: 15, max_branches: 3, max_registers: 6, max_storage_mb: 10240 },
      usage: { users: 2, branches: 1, storage_bytes: 0, storage_mb: '0.00' },
    },
    user: {
      id: 'u1',
      name: 'أحمد المدير',
      email: 'owner@ofoq.local',
      locale: 'ar',
      roles: [{ id: 'r1', code: 'owner', name_ar: 'مالك', name_en: 'Owner' }],
      permissions: ['accounting.view', 'pos.access', 'pos.registers.manage', 'pos.override', 'pos.tables.manage'],
    },
    unread_notifications_count: 0,
  };
}

describe('Tenant Portal POS Setup Screen (Phase 7)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('hides POS Setup nav item when both pos_retail and pos_fnb are disabled, and shows it when enabled', () => {
    const { unmount } = render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={makePosBootstrap(false, false)}>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route element={<TenantLayout />}>
                <Route path="/" element={<div>Home</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );
    expect(screen.queryByText('الكاشير ونقاط البيع')).not.toBeInTheDocument();
    unmount();

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={makePosBootstrap(true, false)}>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route element={<TenantLayout />}>
                <Route path="/" element={<div>Home</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );
    expect(screen.getByText('الكاشير ونقاط البيع')).toBeInTheDocument();
  });

  it('renders Launch POS/KDS actions, registers list, and updates Manager PIN', async () => {
    const user = userEvent.setup();
    vi.spyOn(tenantApi, 'listPosRegisters').mockResolvedValue({
      registers: [
        {
          id: 'reg-1',
          branch_id: 'br-1',
          code: 'POS-01',
          name_ar: 'كاشير الفرع الرئيسي',
          name_en: 'Main Register',
          mode: 'fnb',
          cash_treasury_account_id: 'tr-1',
          thermal_width_mm: 80,
          max_cashier_discount_percent: '5.00',
          is_active: true,
        },
      ],
      quotas: makePosBootstrap(true, true).quotas,
    });
    vi.spyOn(tenantApi, 'listPosSessions').mockResolvedValue({ sessions: [] });
    vi.spyOn(tenantApi, 'listBranches').mockResolvedValue({ branches: [] });
    vi.spyOn(tenantApi, 'listTreasuries').mockResolvedValue({ treasuries: [] });
    vi.spyOn(tenantApi, 'listPosDiningAreas').mockResolvedValue({ dining_areas: [] });
    const pinSpy = vi.spyOn(tenantApi, 'setPosPin').mockResolvedValue({ user_id: 'u1', has_pin: true });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={makePosBootstrap(true, true)}>
          <MemoryRouter initialEntries={['/pos/setup']}>
            <PosSetupPage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    expect(await screen.findByText('كاشير الفرع الرئيسي')).toBeInTheDocument();
    expect(screen.getByTestId('launch-pos-link')).toBeInTheDocument();
    expect(screen.getByTestId('launch-kds-link')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /الرقم السري للمشرف/ }));
    await user.type(screen.getByLabelText('الرقم السري للمشرف'), '5678');
    await user.click(screen.getByTestId('save-pin-btn'));

    await waitFor(() => {
      expect(pinSpy).toHaveBeenCalledWith('5678');
    });
  });
});
