import * as React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FORBIDDEN_ARABIC_TECHNICAL_TERMS } from '@accounting/shared';
import { AccountingUiProvider } from '@accounting/ui';
import { ProtectedTenantRoutes } from '../src/App';
import { TenantAuthProvider } from '../src/context/TenantAuthContext';
import {
  tenantApi,
  type TenantBillingInvoiceDetailDto,
  type TenantBillingOverviewDto,
  type TenantBootstrap,
} from '../src/lib/api';
import { sanitizeInternalRedirect } from '../src/lib/safeRedirect';
import { InvoicePaymentPage } from '../src/pages/InvoicePaymentPage';
import { LoginPage } from '../src/pages/LoginPage';
import { SubscriptionBillingPage } from '../src/pages/SubscriptionBillingPage';

const MOCK_BOOTSTRAP: TenantBootstrap = {
  tenant: {
    id: 't-ofoq',
    name: 'شركة أفق للتجارة',
    slug: 'ofoq-trading',
    status: 'active',
    locale: 'ar',
    currency: 'SAR',
    timezone: 'Asia/Riyadh',
    subscription_ends_at: '2027-01-15T00:00:00Z',
    settings: { name_ar: 'شركة أفق للتجارة', name_en: 'Ofoq Trading Co.' },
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
    plan: {
      id: 'plan-business',
      code: 'business-pos',
      name_ar: 'باقة الأعمال وكاشير التجزئة',
      name_en: 'Business & Retail POS',
    },
  },
  quotas: {
    limits: { max_users: 15, max_branches: 3, max_registers: 6, max_storage_mb: 10240 },
    usage: { users: 4, branches: 2, registers: 2, storage_bytes: 0, storage_mb: '10.00' },
  },
  user: {
    id: 'u-owner',
    name: 'أحمد المدير',
    email: 'owner@ofoq.local',
    locale: 'ar',
    branch_access_mode: 'all',
    allowed_branches: [{ id: 'br-1', code: 'MAIN', name_ar: 'الفرع الرئيسي', name_en: 'Main Branch', is_main: true }],
    roles: [{ id: 'r-owner', code: 'owner', name_ar: 'مالك الشركة', name_en: 'Owner' }],
    permissions: ['company.settings.view', 'company.settings.manage'],
  },
  unread_notifications_count: 0,
};

const MOCK_INVOICE_DETAIL: TenantBillingInvoiceDetailDto = {
  invoice: {
    id: 'inv-pay-1',
    invoice_number: 'PINV-2026-0042',
    status: 'issued',
    invoice_purpose: 'plan_change',
    billing_cycle: 'monthly',
    issue_date: '2026-12-27',
    due_date: '2027-01-03',
    paid_at: null,
    currency: 'SAR',
    subtotal: '600.0000',
    tax_rate: '15.0000',
    tax_amount: '90.0000',
    total: '690.0000',
    recipient_email: 'owner@ofoq.local',
    line_items: [
      {
        description_ar: 'ترقية الاشتراك إلى باقة المؤسسات (شهري)',
        description_en: 'Upgrade to Enterprise Plan (Monthly)',
        quantity: '1.0000',
        unit_price: '600.0000',
        subtotal: '600.0000',
      },
    ],
  },
  payment_url: 'http://localhost:5175/billing/pay/inv-pay-1?tenant=ofoq-trading',
  payment_gateways: [
    {
      code: 'sandbox',
      name_ar: 'الدفع الفوري الإلكتروني',
      name_en: 'Instant Electronic Payment',
      description_ar: 'تفعيل فوري ومباشر للاشتراك فور تأكيد السداد.',
      description_en: 'Immediate activation upon confirmation.',
      is_default: true,
      mode: 'sandbox',
      supported_currencies: ['SAR'],
      public_config: {},
    },
    {
      code: 'bank_transfer',
      name_ar: 'التحويل البنكي المباشر',
      name_en: 'Direct Bank Transfer',
      description_ar: 'تحويل لحساب المنصة وإرفاق الإيصال للمراجعة.',
      description_en: 'Bank transfer with receipt review.',
      is_default: false,
      mode: 'live',
      supported_currencies: ['SAR'],
      public_config: {
        bank_name_ar: 'مصرف الراجحي',
        account_name_ar: 'منصة المحاسبة السحابية',
        iban: 'SA0380000000608010167519',
      },
    },
  ],
};

const MOCK_OVERVIEW: TenantBillingOverviewDto = {
  tenant_status: 'active',
  current_plan: { id: 'plan-business', code: 'business-pos', name_ar: 'باقة الأعمال', name_en: 'Business' },
  subscription: {
    id: 'sub-1',
    billing_cycle: 'monthly',
    status: 'active',
    price_amount: '449.0000',
    currency: 'SAR',
    starts_at: '2026-12-01T00:00:00Z',
    ends_at: '2027-01-15T00:00:00Z',
    auto_renew: true,
  },
  expiry_date: '2027-01-15T00:00:00Z',
  days_remaining: 19,
  quotas: MOCK_BOOTSTRAP.quotas,
  allow_self_serve_upgrades: true,
  available_plans: [
    {
      id: 'plan-starter',
      code: 'starter-basic',
      name_ar: 'الباقة الأساسية',
      name_en: 'Starter Plan',
      price_monthly: '199.0000',
      price_yearly: '1990.0000',
      currency: 'SAR',
      quotas: { max_users: 5, max_branches: 1, max_registers: 1, max_storage_mb: 1024 },
      features: {},
      is_current: false,
      evaluation_monthly: {
        change_type: 'downgrade',
        approval_mode: 'admin_review',
        current_price: '449.0000',
        target_price: '199.0000',
        price_delta: '-250.0000',
        currency: 'SAR',
        quota_conflicts: [{ metric: 'branches', current: 2, target_limit: 1 }],
        allow_self_serve_upgrades: true,
        has_custom_overrides: false,
        preset_differs: false,
      },
      evaluation_yearly: {
        change_type: 'downgrade',
        approval_mode: 'admin_review',
        current_price: '4490.0000',
        target_price: '1990.0000',
        price_delta: '-2500.0000',
        currency: 'SAR',
        quota_conflicts: [{ metric: 'branches', current: 2, target_limit: 1 }],
        allow_self_serve_upgrades: true,
        has_custom_overrides: false,
        preset_differs: false,
      },
    },
    {
      id: 'plan-enterprise',
      code: 'enterprise-full',
      name_ar: 'باقة الشركات المتكاملة',
      name_en: 'Enterprise Suite',
      price_monthly: '699.0000',
      price_yearly: '6990.0000',
      currency: 'SAR',
      quotas: { max_users: 50, max_branches: 10, max_registers: 20, max_storage_mb: 51200 },
      features: {},
      is_current: false,
      evaluation_monthly: {
        change_type: 'upgrade',
        approval_mode: 'auto_self_serve',
        current_price: '449.0000',
        target_price: '699.0000',
        price_delta: '250.0000',
        currency: 'SAR',
        quota_conflicts: [],
        allow_self_serve_upgrades: true,
        has_custom_overrides: false,
        preset_differs: false,
      },
      evaluation_yearly: {
        change_type: 'upgrade',
        approval_mode: 'auto_self_serve',
        current_price: '4490.0000',
        target_price: '6990.0000',
        price_delta: '2500.0000',
        currency: 'SAR',
        quota_conflicts: [],
        allow_self_serve_upgrades: true,
        has_custom_overrides: false,
        preset_differs: false,
      },
    },
  ],
  plan_change_requests: [],
  open_invoices: [MOCK_INVOICE_DETAIL.invoice],
};

describe('Phase 17 (v2.4) — Safe Login Redirect, Direct Invoice Payment & Hybrid Plan Changes', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('prevents Open Redirect attacks and accepts only safe internal paths', () => {
    expect(sanitizeInternalRedirect('/billing/pay/inv-1')).toBe('/billing/pay/inv-1');
    expect(sanitizeInternalRedirect('//evil.com/phish')).toBe('/');
    expect(sanitizeInternalRedirect('https://evil.com/phish')).toBe('/');
    expect(sanitizeInternalRedirect('/\\evil.com')).toBe('/');
    expect(sanitizeInternalRedirect('/login')).toBe('/');
    expect(sanitizeInternalRedirect(null)).toBe('/');
  });

  it('redirects unauthenticated visitors of /billing/pay/{id} to /login with guidance banner and returns to payment page after login', async () => {
    const user = userEvent.setup();

    vi.spyOn(tenantApi, 'login').mockResolvedValue({
      token: 'tok-live-ofoq',
      user: { id: 'u-owner', name: 'أحمد المدير', email: 'owner@ofoq.local' },
    });
    vi.spyOn(tenantApi, 'getBootstrap').mockResolvedValue(MOCK_BOOTSTRAP);
    vi.spyOn(tenantApi, 'listNotifications').mockResolvedValue({ notifications: [], unread_count: 0 });
    vi.spyOn(tenantApi, 'getBillingInvoice').mockResolvedValue(MOCK_INVOICE_DETAIL);

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider>
          <MemoryRouter initialEntries={['/billing/pay/inv-pay-1?tenant=ofoq-trading']}>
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

    // Redirected to login with clear Arabic billing guidance banner
    expect(await screen.findByTestId('login-billing-redirect-notice')).toBeInTheDocument();
    expect(screen.getByText(/سجّل دخولك أولاً للمتابعة وإتمام سداد فاتورة اشتراكك/)).toBeInTheDocument();

    // Submit login -> automatically lands back on /billing/pay/inv-pay-1
    await user.click(screen.getByRole('button', { name: 'دخول مساحة الشركة' }));

    expect(await screen.findByText(/سداد فاتورة الاشتراك PINV-2026-0042/)).toBeInTheDocument();
  });

  it('completes instant payment on InvoicePaymentPage, shows paid confirmation, and renders hybrid plan routing in SubscriptionBillingPage without forbidden Arabic jargon', async () => {
    const user = userEvent.setup();

    vi.spyOn(tenantApi, 'getBillingInvoice').mockResolvedValue(MOCK_INVOICE_DETAIL);
    const paySpy = vi.spyOn(tenantApi, 'payBillingInvoice').mockResolvedValue({
      invoice: {
        ...MOCK_INVOICE_DETAIL.invoice,
        status: 'paid',
        paid_at: '2026-12-27T21:00:00Z',
        payment_reference: 'sbx_pay_001',
      },
      paid: true,
      idempotent_replay: false,
      message: 'Paid',
    });

    const { unmount } = render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={MOCK_BOOTSTRAP}>
          <MemoryRouter initialEntries={['/billing/pay/inv-pay-1']}>
            <Routes>
              <Route path="/billing/pay/:invoiceId" element={<InvoicePaymentPage />} />
            </Routes>
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    const payBtn = await screen.findByTestId('confirm-instant-pay-btn');
    await user.click(payBtn);

    await waitFor(() => {
      expect(paySpy).toHaveBeenCalledTimes(1);
    });

    expect(await screen.findByTestId('invoice-paid-confirmation')).toBeInTheDocument();

    const payBodyText = document.body.textContent ?? '';
    for (const term of FORBIDDEN_ARABIC_TECHNICAL_TERMS) {
      expect(payBodyText).not.toMatch(new RegExp(`\\b${term}\\b`, 'i'));
    }

    unmount();

    // Now verify SubscriptionBillingPage hybrid routing UI (instant upgrade vs downgrade quota conflict)
    vi.spyOn(tenantApi, 'listBillingInvoices').mockResolvedValue({
      invoices: [MOCK_INVOICE_DETAIL.invoice],
      subscription: MOCK_OVERVIEW.subscription,
    });
    vi.spyOn(tenantApi, 'getBillingOverview').mockResolvedValue(MOCK_OVERVIEW);

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={MOCK_BOOTSTRAP}>
          <MemoryRouter initialEntries={['/billing']}>
            <Routes>
              <Route path="/billing" element={<SubscriptionBillingPage />} />
              <Route path="/billing/pay/:invoiceId" element={<div>Pay Route</div>} />
            </Routes>
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    expect(await screen.findByTestId('unpaid-invoices-banner')).toBeInTheDocument();

    await user.click(await screen.findByTestId('open-plan-change-dialog'));

    // Select downgrade plan -> shows quota conflicts warning & review submit button
    await user.click(await screen.findByTestId('select-plan-card-starter-basic'));
    expect(await screen.findByTestId('plan-quota-conflicts-alert')).toBeInTheDocument();
    expect(screen.getByTestId('submit-plan-change-btn')).toHaveTextContent('إرسال طلب تغيير الباقة للمراجعة');

    // Select higher plan -> shows direct instant payment upgrade CTA
    await user.click(screen.getByTestId('select-plan-card-enterprise-full'));
    expect(screen.getByTestId('submit-plan-change-btn')).toHaveTextContent('الانتقال مباشرة للدفع والترقية');
  });
});
