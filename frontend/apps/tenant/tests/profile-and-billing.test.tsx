import * as React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountingUiProvider } from '@accounting/ui';
import { TenantAuthProvider } from '../src/context/TenantAuthContext';
import { tenantApi, type TenantBootstrap } from '../src/lib/api';
import { ProfilePage } from '../src/pages/ProfilePage';
import { SubscriptionBillingPage } from '../src/pages/SubscriptionBillingPage';

function makeProfileBootstrap(): TenantBootstrap {
  return {
    tenant: {
      id: '11111111-1111-1111-1111-111111111111',
      name: 'شركة أفق للتجارة',
      slug: 'ofoq-trading',
      status: 'active',
      locale: 'ar',
      currency: 'SAR',
      timezone: 'Asia/Riyadh',
      subscription_ends_at: '2027-12-26T00:00:00Z',
      settings: { name_ar: 'شركة أفق للتجارة', vat_number: '310123456700003' },
      features: { accounting_core: true, pos_retail: true },
      branding: { primary_color: '#0F766E' },
      plan: { id: 'p1', code: 'business-pos', name_ar: 'باقة الأعمال المتقدمة', name_en: 'Business POS' },
    },
    quotas: {
      limits: { max_users: 15, max_branches: 5, max_registers: 6, max_storage_mb: 10240 },
      usage: { users: 4, branches: 2, registers: 2, storage_bytes: 104857600, storage_mb: '100.00' },
    },
    user: {
      id: 'user-1',
      name: 'أحمد المدير',
      email: 'owner@ofoq.local',
      locale: 'ar',
      theme_preference: 'light',
      has_pos_pin: true,
      roles: [{ id: 'r1', code: 'owner', name_ar: 'مالك المنشأة', name_en: 'Owner' }],
      permissions: ['company.settings.view', 'pos.override'],
    },
    unread_notifications_count: 0,
  };
}

describe('Phase 13 — Tenant User Profile, Active Sessions & Company Subscription Billing UI', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('renders Tenant ProfilePage, exposes POS supervisor code card, and revokes another active device session', async () => {
    const user = userEvent.setup();
    const bootstrap = makeProfileBootstrap();

    vi.spyOn(tenantApi, 'getProfile').mockResolvedValue({
      profile: {
        id: 'user-1',
        name: 'أحمد المدير',
        email: 'owner@ofoq.local',
        phone: '+966550001122',
        job_title: 'المدير العام',
        locale: 'ar',
        theme_preference: 'light',
        avatar_file_id: null,
        avatar_url: null,
        default_branch_id: 'br-1',
        default_branch: { id: 'br-1', code: 'MAIN', name_ar: 'الفرع الرئيسي', name_en: 'Main Branch' },
        roles: [{ id: 'r1', code: 'owner', name_ar: 'مالك المنشأة', name_en: 'Owner' }],
        can_override_pos: true,
        has_pos_pin: true,
        active_sessions_count: 2,
      },
    });

    vi.spyOn(tenantApi, 'listProfileSessions').mockResolvedValue({
      sessions: [
        {
          id: '201',
          name: 'tenant-web',
          device_label: 'Google Chrome · Windows',
          device_type: 'desktop',
          ip_address: '127.0.0.1',
          last_used_at: '2026-12-26T20:00:00Z',
          created_at: '2026-12-26T18:00:00Z',
          is_current: true,
        },
        {
          id: '202',
          name: 'pos-pwa',
          device_label: 'تطبيق نقاط البيع',
          device_type: 'tablet',
          ip_address: '192.168.1.44',
          last_used_at: '2026-12-26T19:00:00Z',
          created_at: '2026-12-26T15:00:00Z',
          is_current: false,
        },
      ],
    });

    const revokeSpy = vi.spyOn(tenantApi, 'revokeProfileSession').mockResolvedValue(null);

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={bootstrap}>
          <MemoryRouter>
            <ProfilePage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    expect(await screen.findByText('أحمد المدير')).toBeInTheDocument();

    // Security tab shows Supervisor POS Code card for users with pos.override
    await user.click(screen.getByTestId('tenant-profile-tab-security'));
    expect(await screen.findByText('رمز المشرف لنقاط البيع')).toBeInTheDocument();

    // Sessions tab lists both devices & revokes session 202 cleanly
    await user.click(screen.getByTestId('tenant-profile-tab-sessions'));
    expect(await screen.findByTestId('tenant-session-card-202')).toBeInTheDocument();

    await user.click(screen.getByTestId('tenant-revoke-session-202'));
    await waitFor(() => {
      expect(revokeSpy).toHaveBeenCalledWith('202');
      expect(screen.queryByTestId('tenant-session-card-202')).not.toBeInTheDocument();
    });
  });

  it('renders SubscriptionBillingPage with active plan quotas, invoice preview sheet, and printable download', async () => {
    const user = userEvent.setup();
    const bootstrap = makeProfileBootstrap();

    vi.spyOn(tenantApi, 'listBillingInvoices').mockResolvedValue({
      subscription: {
        id: 'sub-1',
        billing_cycle: 'yearly',
        status: 'active',
        price_amount: '4490.0000',
        currency: 'SAR',
        starts_at: '2026-12-26T00:00:00Z',
        ends_at: '2027-12-26T00:00:00Z',
        auto_renew: true,
      },
      invoices: [
        {
          id: 'pinv-1',
          invoice_number: 'PINV-2026-0010',
          status: 'paid',
          issue_date: '2026-12-26',
          due_date: '2027-01-09',
          paid_at: '2026-12-26T12:00:00Z',
          currency: 'SAR',
          subtotal: '4490.0000',
          tax_rate: '15.0000',
          tax_amount: '673.5000',
          total: '5163.5000',
          recipient_email: 'owner@ofoq.local',
          line_items: [
            {
              description_ar: 'اشتراك باقة الأعمال المتقدمة (سنوي)',
              description_en: 'Business POS Plan (Yearly)',
              quantity: '1.0000',
              unit_price: '4490.0000',
              subtotal: '4490.0000',
            },
          ],
        },
      ],
    });

    const downloadSpy = vi.spyOn(tenantApi, 'downloadBillingInvoicePdf').mockResolvedValue(undefined);

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={bootstrap}>
          <MemoryRouter>
            <SubscriptionBillingPage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    expect(await screen.findByText('باقة الأعمال المتقدمة')).toBeInTheDocument();
    expect(screen.getByText('4 / 15')).toBeInTheDocument();
    expect(screen.getByText('PINV-2026-0010')).toBeInTheDocument();

    // Open invoice preview Sheet and click printable download
    await user.click(screen.getByRole('button', { name: 'PINV-2026-0010' }));
    expect(await screen.findByText('اشتراك باقة الأعمال المتقدمة (سنوي)')).toBeInTheDocument();

    await user.click(screen.getByTestId('billing-sheet-download-btn'));
    await waitFor(() => {
      expect(downloadSpy).toHaveBeenCalledWith('pinv-1', 'PINV-2026-0010');
    });
  });
});
