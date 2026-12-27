import * as React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountingUiProvider } from '@accounting/ui';
import { AuthProvider } from '../src/context/AuthContext';
import { setSuperAdminToken, superAdminApi } from '../src/lib/api';
import { CampaignsPage } from '../src/pages/CampaignsPage';
import { CmsPage } from '../src/pages/CmsPage';
import { DashboardPage } from '../src/pages/DashboardPage';
import { IntegrationsPage } from '../src/pages/IntegrationsPage';
import { LoginPage } from '../src/pages/LoginPage';
import { PlansPage } from '../src/pages/PlansPage';
import { ProfilePage } from '../src/pages/ProfilePage';
import { TenantsPage } from '../src/pages/TenantsPage';
import { TicketsPage } from '../src/pages/TicketsPage';

const BANNED_SUPER_ADMIN_ARABIC_JARGON = /\b(MRR|CMS|Slug|Webhook|Sandbox|RLS|UUID)\b/i;

beforeEach(() => {
  window.localStorage.clear();
  setSuperAdminToken('sa-profile-test-token');
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Phase 13 — Super Admin Profile, Active Sessions & Strict 100% Arabic Audit', () => {
  it('updates profile info, lists active sessions, and revokes another device session', async () => {
    const user = userEvent.setup();

    vi.spyOn(superAdminApi, 'me').mockResolvedValue({
      super_admin: {
        id: 'sa-1',
        name: 'المشرف العام',
        email: 'superadmin@accounting.local',
        phone: '+966501112233',
        job_title: 'مدير المنصة',
        locale: 'ar',
        theme_preference: 'light',
        avatar_url: null,
        is_active: true,
        last_login_at: null,
      },
    });

    vi.spyOn(superAdminApi, 'getProfile').mockResolvedValue({
      profile: {
        id: 'sa-1',
        name: 'المشرف العام',
        email: 'superadmin@accounting.local',
        phone: '+966501112233',
        job_title: 'مدير المنصة',
        locale: 'ar',
        theme_preference: 'light',
        avatar_url: null,
        is_active: true,
        last_login_at: null,
        active_sessions_count: 2,
      },
    });

    vi.spyOn(superAdminApi, 'listSessions').mockResolvedValue({
      sessions: [
        {
          id: '101',
          name: 'super-admin-web',
          device_label: 'Google Chrome · Windows',
          device_type: 'desktop',
          ip_address: '127.0.0.1',
          last_used_at: '2026-12-26T20:00:00Z',
          created_at: '2026-12-26T18:00:00Z',
          is_current: true,
        },
        {
          id: '102',
          name: 'iphone-safari',
          device_label: 'Safari · iOS',
          device_type: 'mobile',
          ip_address: '10.0.0.5',
          last_used_at: '2026-12-26T19:30:00Z',
          created_at: '2026-12-26T17:00:00Z',
          is_current: false,
        },
      ],
    });

    const updateSpy = vi.spyOn(superAdminApi, 'updateProfile').mockResolvedValue({
      profile: {
        id: 'sa-1',
        name: 'خالد مدير المنصة',
        email: 'superadmin@accounting.local',
        phone: '+966501112233',
        job_title: 'مدير المنصة',
        locale: 'ar',
        theme_preference: 'light',
        avatar_url: null,
        is_active: true,
        last_login_at: null,
        active_sessions_count: 2,
      },
    });

    const revokeSpy = vi.spyOn(superAdminApi, 'revokeSession').mockResolvedValue(null);

    const { container } = render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <AuthProvider>
          <MemoryRouter>
            <ProfilePage />
          </MemoryRouter>
        </AuthProvider>
      </AccountingUiProvider>
    );

    const nameInput = await screen.findByLabelText(/الاسم الكامل/);
    await user.clear(nameInput);
    await user.type(nameInput, 'خالد مدير المنصة');
    await user.click(screen.getByTestId('sa-profile-save-btn'));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'خالد مدير المنصة' })
      );
    });

    // Switch to Sessions tab and revoke session 102
    await user.click(screen.getByTestId('sa-profile-tab-sessions'));
    expect(await screen.findByTestId('sa-session-card-101')).toBeInTheDocument();
    expect(screen.getByTestId('sa-session-card-102')).toBeInTheDocument();

    await user.click(screen.getByTestId('sa-revoke-session-102'));
    await waitFor(() => {
      expect(revokeSpy).toHaveBeenCalledWith('102');
      expect(screen.queryByTestId('sa-session-card-102')).not.toBeInTheDocument();
    });

    expect(container.textContent ?? '').not.toMatch(BANNED_SUPER_ADMIN_ARABIC_JARGON);
  });

  it('keeps all Super Admin screens 100% free of banned technical jargon in Arabic mode', async () => {
    vi.spyOn(superAdminApi, 'dashboard').mockResolvedValue({
      metrics: {
        total_tenants: 3,
        active_tenants: 2,
        trial_tenants: 1,
        suspended_tenants: 0,
        open_tickets: 1,
        mrr: '1500.0000',
        mrr_currency: 'SAR',
        collected_revenue: '3450.0000',
        pending_bank_transfers: 0,
        new_leads_count: 2,
        plans_total: 3,
        plans_active: 3,
      },
      tenants_by_status: { active: 2, trial: 1 },
      open_tickets_by_department: { sales: 1 },
      tickets_by_source: { website: 1 },
      monthly_revenue_trend: [
        { month: '2026-12', label_ar: 'ديسمبر 2026', label_en: 'Dec 2026', revenue: '3450.0000', invoices_count: 3, new_tenants: 2 },
      ],
      recent_tenants: [],
      recent_tickets: [],
    });
    vi.spyOn(superAdminApi, 'listTenants').mockResolvedValue({ tenants: [] });
    vi.spyOn(superAdminApi, 'listPlans').mockResolvedValue({ plans: [] });
    vi.spyOn(superAdminApi, 'getCms').mockResolvedValue({ settings: {}, public_preview: {} });
    vi.spyOn(superAdminApi, 'listTickets').mockResolvedValue({ tickets: [] });
    vi.spyOn(superAdminApi, 'listCampaigns').mockResolvedValue({ campaigns: [] });
    vi.spyOn(superAdminApi, 'listPaymentGateways').mockResolvedValue({ gateways: [] });
    vi.spyOn(superAdminApi, 'getMailConfig').mockResolvedValue({
      config: {
        id: 'mc-1',
        driver: 'resend',
        is_active: true,
        from_name: 'منصة المحاسبة',
        from_email: 'no-reply@accounting.local',
        reply_to_email: null,
        domain_name: 'accounting.local',
        domain_verified: true,
        has_api_key: true,
        api_key_preview: 're_****1234',
        smtp_host: null,
        smtp_port: null,
        smtp_username: null,
        has_smtp_password: false,
        last_tested_at: null,
        last_test_status: null,
        last_test_message: null,
        updated_at: null,
      },
    });
    vi.spyOn(superAdminApi, 'listMailLogs').mockResolvedValue({ logs: [] });

    const pages: Array<[string, React.ReactElement]> = [
      ['DashboardPage', <DashboardPage />],
      ['TenantsPage', <TenantsPage />],
      ['PlansPage', <PlansPage />],
      ['CmsPage', <CmsPage />],
      ['TicketsPage', <TicketsPage />],
      ['CampaignsPage', <CampaignsPage />],
      ['IntegrationsPage', <IntegrationsPage />],
    ];

    for (const [pageName, element] of pages) {
      const view = render(
        <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
          <MemoryRouter>{element}</MemoryRouter>
        </AccountingUiProvider>
      );
      await waitFor(() => expect(view.container.textContent?.length ?? 0).toBeGreaterThan(20));
      expect(view.container.textContent ?? '', `${pageName} leaked banned jargon`).not.toMatch(
        BANNED_SUPER_ADMIN_ARABIC_JARGON
      );
      view.unmount();
    }
  });

  it('renders Split-Screen LoginPage with noValidate and displays custom Arabic inline validation instead of English browser popups', async () => {
    const user = userEvent.setup();
    setSuperAdminToken(null);

    const { container } = render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <AuthProvider>
          <MemoryRouter>
            <LoginPage />
          </MemoryRouter>
        </AuthProvider>
      </AccountingUiProvider>
    );

    const form = container.querySelector('form');
    expect(form).not.toBeNull();
    expect(form).toHaveAttribute('novalidate');

    // Submit with empty password -> custom Arabic inline error renders
    await user.click(screen.getByRole('button', { name: 'دخول آمن' }));
    expect(await screen.findByText('يرجى إدخال كلمة المرور للمتابعة')).toBeInTheDocument();
    expect(screen.getAllByTestId('brand-mark-emblem').length).toBeGreaterThanOrEqual(2);
  });
});
