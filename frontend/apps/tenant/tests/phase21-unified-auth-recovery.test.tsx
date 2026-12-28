import * as React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountingUiProvider } from '@accounting/ui';
import { ProtectedTenantRoutes } from '../src/App';
import { TenantAuthProvider } from '../src/context/TenantAuthContext';
import {
  clearTenantApiCache,
  tenantApi,
  type TenantBillingInvoiceDetailDto,
  type TenantBootstrap,
} from '../src/lib/api';
import { InvoicePaymentPage } from '../src/pages/InvoicePaymentPage';
import { LoginPage } from '../src/pages/LoginPage';

function makeBootstrap(overrides?: Partial<TenantBootstrap['tenant']>): TenantBootstrap {
  return {
    tenant: {
      id: 't-p21',
      name: 'شركة النور الحديثة',
      slug: 'al-noor',
      status: 'active',
      billing_only: false,
      is_readonly: false,
      unpaid_invoice_id: null,
      locale: 'ar',
      currency: 'SAR',
      timezone: 'Asia/Riyadh',
      settings: { name_ar: 'شركة النور الحديثة', name_en: 'Al-Noor Modern Co.' },
      features: {
        accounting_suite: true,
        invoicing_suite: true,
        purchasing_suite: true,
        inventory: true,
        pos_retail: true,
        internal_chat: true,
      },
      effective_features: {
        accounting_suite: true,
        invoicing_suite: true,
        purchasing_suite: true,
        inventory: true,
        pos_retail: true,
        internal_chat: true,
      },
      branding: { primary_color: '#0F766E', accent_color: '#0284C7', logo_url: null },
      plan: { id: 'p-1', code: 'business', name_ar: 'باقة الأعمال', name_en: 'Business' },
      ...overrides,
    },
    quotas: {
      limits: { max_users: 15, max_branches: 3, max_registers: 6, max_storage_mb: 10240 },
      usage: { users: 2, branches: 1, registers: 1, storage_bytes: 0, storage_mb: '0.00' },
    },
    user: {
      id: 'u-p21',
      name: 'سالم المؤسس',
      email: 'founder@alnoor.test',
      locale: 'ar',
      branch_access_mode: 'all',
      allowed_branches: [
        { id: 'br-1', code: 'MAIN', name_ar: 'الفرع الرئيسي', name_en: 'Main Branch', is_main: true },
      ],
      roles: [{ id: 'r-1', code: 'owner', name_ar: 'مالك', name_en: 'Owner' }],
      permissions: [
        'company.settings.view',
        'company.settings.manage',
        'operations.invoices.view',
        'accounting.view',
      ],
    },
    unread_notifications_count: 0,
  };
}

const SUSPENDED_INVOICE_DETAIL: TenantBillingInvoiceDetailDto = {
  invoice: {
    id: 'inv-susp-99',
    invoice_number: 'PINV-2026-0099',
    status: 'overdue',
    invoice_purpose: 'renewal',
    billing_cycle: 'monthly',
    issue_date: '2026-12-10',
    due_date: '2026-12-20',
    paid_at: null,
    currency: 'SAR',
    subtotal: '299.0000',
    tax_rate: '15.0000',
    tax_amount: '44.8500',
    total: '343.8500',
    recipient_email: 'founder@alnoor.test',
    line_items: [
      {
        description_ar: 'تجديد اشتراك باقة الأعمال (شهري)',
        description_en: 'Business Plan Renewal (Monthly)',
        quantity: '1.0000',
        unit_price: '299.0000',
        subtotal: '299.0000',
      },
    ],
  },
  payment_url: 'http://localhost:5175/billing/pay/inv-susp-99?tenant=al-noor',
  payment_gateways: [
    {
      code: 'sandbox',
      name_ar: 'الدفع الفوري الإلكتروني',
      name_en: 'Instant Electronic Payment',
      description_ar: 'تفعيل فوري بعد تأكيد الدفع.',
      description_en: 'Instant activation.',
      is_default: true,
      mode: 'sandbox',
      supported_currencies: ['SAR'],
      public_config: {},
    },
  ],
};

describe('Phase 21 (v2.8) — Unified Email-Only Login, Workspace Picker & Suspended Billing Recovery UI', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState({}, '', '/');
    clearTenantApiCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState({}, '', '/');
    clearTenantApiCache();
  });

  it('hides workspace slug input on default /login and supports multi-workspace selection step', async () => {
    const user = userEvent.setup();

    const unifiedSpy = vi.spyOn(tenantApi, 'unifiedLogin').mockResolvedValue({
      mode: 'select_workspace',
      selection_token: 'sel-tok-12345678901234567890123456789012',
      expires_in_seconds: 300,
      workspaces: [
        {
          id: 't-alpha',
          slug: 'alpha-co',
          name: 'شركة ألفا',
          name_ar: 'شركة ألفا للتجارة',
          name_en: 'Alpha Trading',
          status: 'active',
          billing_only: false,
          is_readonly: false,
        },
        {
          id: 't-beta',
          slug: 'beta-co',
          name: 'شركة بيتا',
          name_ar: 'شركة بيتا المعلقة',
          name_en: 'Beta Suspended',
          status: 'suspended',
          billing_only: true,
          is_readonly: false,
        },
      ],
    });

    const selectSpy = vi.spyOn(tenantApi, 'selectWorkspace').mockResolvedValue({
      mode: 'authenticated',
      token_type: 'Bearer',
      token: 'tok-alpha-live',
      billing_only: false,
      is_readonly: false,
      unpaid_invoice_id: null,
      tenant: { id: 't-alpha', name: 'شركة ألفا للتجارة', slug: 'alpha-co', status: 'active' },
      user: { id: 'u-1', name: 'سالم المؤسس', email: 'founder@multi.test' },
    });

    vi.spyOn(tenantApi, 'getBootstrap').mockResolvedValue(
      makeBootstrap({ id: 't-alpha', name: 'شركة ألفا للتجارة', slug: 'alpha-co' })
    );
    vi.spyOn(tenantApi, 'listNotifications').mockResolvedValue({ notifications: [], unread_count: 0 });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider>
          <MemoryRouter initialEntries={['/login']}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/" element={<div data-testid="dashboard-landed">لوحة التحكم الرئيسية</div>} />
            </Routes>
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    // Zero workspace slug field on unified login
    expect(screen.queryByLabelText(/معرّف مساحة المنشأة|Workspace Identifier/i)).toBeNull();

    const emailInput = screen.getByLabelText(/^البريد الإلكتروني/);
    const passInput = screen.getByLabelText(/^كلمة المرور/);
    await user.clear(emailInput);
    await user.type(emailInput, 'founder@multi.test');
    await user.clear(passInput);
    await user.type(passInput, 'Password123!');
    await user.click(screen.getByRole('button', { name: 'دخول مساحة الشركة' }));

    await waitFor(() => {
      expect(unifiedSpy).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'founder@multi.test', password: 'Password123!' })
      );
    });

    // Workspace picker appears with both companies & status badges
    expect(await screen.findByTestId('workspace-picker-step')).toBeInTheDocument();
    expect(screen.getByText('اختر المنشأة')).toBeInTheDocument();
    expect(screen.getByTestId('workspace-card-alpha-co')).toHaveTextContent('نشط');
    expect(screen.getByTestId('workspace-card-beta-co')).toHaveTextContent('بانتظار السداد');

    await user.click(screen.getByTestId('workspace-card-alpha-co'));

    await waitFor(() => {
      expect(selectSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          selection_token: 'sel-tok-12345678901234567890123456789012',
          tenant_slug: 'alpha-co',
        })
      );
    });

    expect(await screen.findByTestId('dashboard-landed')).toBeInTheDocument();
  });

  it('recovers a suspended tenant visiting /billing/pay/{id} via email+password unified login and returns directly to payment page', async () => {
    const user = userEvent.setup();

    const suspendedBootstrap = makeBootstrap({
      status: 'suspended',
      billing_only: true,
      unpaid_invoice_id: 'inv-susp-99',
    });

    vi.spyOn(tenantApi, 'unifiedLogin').mockResolvedValue({
      mode: 'authenticated',
      token_type: 'Bearer',
      token: 'tok-suspended-recovery',
      billing_only: true,
      is_readonly: false,
      unpaid_invoice_id: 'inv-susp-99',
      tenant: {
        id: 't-p21',
        name: 'شركة النور الحديثة',
        slug: 'al-noor',
        status: 'suspended',
        billing_only: true,
        unpaid_invoice_id: 'inv-susp-99',
      },
      user: { id: 'u-p21', name: 'سالم المؤسس', email: 'founder@alnoor.test' },
    });
    vi.spyOn(tenantApi, 'getBootstrap').mockResolvedValue(suspendedBootstrap);
    vi.spyOn(tenantApi, 'getBillingInvoice').mockResolvedValue(SUSPENDED_INVOICE_DETAIL);

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider>
          <MemoryRouter initialEntries={['/billing/pay/inv-susp-99']}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route element={<ProtectedTenantRoutes />}>
                <Route path="/billing/pay/:invoiceId" element={<InvoicePaymentPage />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    // Unauthenticated visitor redirected to /login with billing notice & NO slug input
    expect(await screen.findByTestId('login-billing-redirect-notice')).toBeInTheDocument();
    expect(screen.queryByLabelText(/معرّف مساحة المنشأة|Workspace Identifier/i)).toBeNull();

    await user.click(screen.getByRole('button', { name: 'دخول مساحة الشركة' }));

    // Lands straight back on /billing/pay/inv-susp-99 with suspended recovery banner
    expect(await screen.findByText(/سداد فاتورة الاشتراك PINV-2026-0099/)).toBeInTheDocument();
    expect(screen.getByTestId('suspended-billing-banner')).toBeInTheDocument();
  });

  it('locks navigation in billing_only mode, hides operational sidebar links, and redirects operational routes to billing', async () => {
    const suspendedBootstrap = makeBootstrap({
      status: 'suspended',
      billing_only: true,
      unpaid_invoice_id: 'inv-susp-99',
    });

    vi.spyOn(tenantApi, 'getBillingInvoice').mockResolvedValue(SUSPENDED_INVOICE_DETAIL);

    const { unmount } = render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={suspendedBootstrap}>
          <MemoryRouter initialEntries={['/operations/invoices']}>
            <Routes>
              <Route element={<ProtectedTenantRoutes />}>
                <Route path="/operations/invoices" element={<div data-testid="ops-invoices">فواتير تشغيلية</div>} />
                <Route path="/billing" element={<div data-testid="billing-page">الاشتراك</div>} />
                <Route path="/billing/pay/:invoiceId" element={<InvoicePaymentPage />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    // Operational route automatically redirected to /billing/pay/inv-susp-99
    expect(await screen.findByText(/سداد فاتورة الاشتراك PINV-2026-0099/)).toBeInTheDocument();
    expect(screen.queryByTestId('ops-invoices')).toBeNull();
    expect(screen.getByTestId('suspended-billing-banner')).toBeInTheDocument();

    // Operational nav items are completely hidden; only Subscription & Billing + Sign Out remain
    expect(screen.getByRole('link', { name: 'الاشتراك والفواتير', current: 'page' })).toBeInTheDocument();
    expect(screen.getByText('تسجيل الخروج')).toBeInTheDocument();
    expect(screen.queryByText('الفواتير الضريبية')).toBeNull();
    expect(screen.queryByText('شجرة الحسابات')).toBeNull();
    unmount();

    // Readonly tenant shows renewal banner with direct renewal CTA
    const readonlyBootstrap = makeBootstrap({
      status: 'readonly',
      billing_only: false,
      is_readonly: true,
      unpaid_invoice_id: 'inv-susp-99',
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={readonlyBootstrap}>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route element={<ProtectedTenantRoutes />}>
                <Route path="/" element={<div>الرئيسية</div>} />
                <Route path="/billing" element={<div>صفحة التجديد</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    expect(screen.getByTestId('readonly-renewal-banner')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /تجديد الاشتراك الآن/ })).toBeInTheDocument();
  });
});
