import * as React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { encodeZatcaTlvQr, FORBIDDEN_ARABIC_TECHNICAL_TERMS } from '@accounting/shared';
import { AccountingUiProvider } from '@accounting/ui';
import { TenantLayout } from '../src/components/TenantLayout';
import { TenantAuthProvider } from '../src/context/TenantAuthContext';
import { tenantApi, type AccountingOverviewDto, type TenantBootstrap } from '../src/lib/api';
import { DashboardPage } from '../src/pages/DashboardPage';
import { AccountingDashboardPage } from '../src/pages/accounting/AccountingDashboardPage';
import { InvoicesPage } from '../src/pages/operations/InvoicesPage';

/**
 * Exact verbatim JSON payload captured from live GET /api/v1/tenant/bootstrap
 * for seeded demo tenant `ofoq-trading` (BootstrapController).
 */
const LIVE_OFOQ_BOOTSTRAP: TenantBootstrap = {
  tenant: {
    id: '01a2af15-2a0a-7f37-abb6-201c675f6a44',
    name: 'شركة أفق للتجارة | Ofoq Trading Co.',
    slug: 'ofoq-trading',
    status: 'active',
    locale: 'ar',
    currency: 'SAR',
    timezone: 'Asia/Riyadh',
    trial_ends_at: null,
    settings: {
      name_ar: 'شركة أفق للتجارة',
      name_en: 'Ofoq Trading Co.',
      vat_rate: '15.0000',
      cr_number: '1010554433',
      vat_number: '310123456700003',
      hijri_enabled: true,
    },
    features: {
      pos_fnb: false,
      excel_io: true,
      inventory: true,
      pos_retail: true,
      internal_chat: true,
      accounting_core: true,
      custom_print_templates: true,
    },
    branding: {
      accent_color: '#0284C7',
      primary_color: '#0F766E',
      logo_url: null,
    },
    plan: {
      id: '01a2af15-2986-7f9d-b318-e3adaf2ca954',
      code: 'business-pos',
      name_ar: 'باقة الأعمال وكاشير التجزئة',
      name_en: 'Business & Retail POS',
    },
  },
  quotas: {
    limits: { max_users: 15, max_branches: 3, max_registers: 6, max_storage_mb: 10240 },
    usage: { users: 2, branches: 1, registers: 1, storage_bytes: 0, storage_mb: '0.00' },
  },
  user: {
    id: '01a2af15-2ba9-7b89-8062-ceb1a2965d5e',
    name: 'أحمد المدير',
    email: 'owner@ofoq.local',
    phone: null,
    job_title: 'المدير العام',
    locale: 'ar',
    default_branch_id: '01a2af15-2bc6-759d-b747-987f4d0dea51',
    default_branch: {
      id: '01a2af15-2bc6-759d-b747-987f4d0dea51',
      code: 'MAIN',
      name_ar: 'الفرع الرئيسي',
      name_en: 'Main Branch',
    },
    roles: [
      {
        id: '01a2af15-2bd7-707a-96cb-482aeebf4b0f',
        code: 'owner',
        name_ar: 'مالك الشركة',
        name_en: 'Company Owner',
      },
    ],
    permissions: [
      'company.settings.view',
      'company.settings.manage',
      'branches.view',
      'branches.manage',
      'users.view',
      'users.manage',
      'roles.view',
      'roles.manage',
      'tickets.view',
      'tickets.manage',
      'chat.access',
      'files.upload',
      'files.delete',
      'accounting.view',
      'accounting.coa.manage',
      'accounting.journals.manage',
      'accounting.journals.post',
      'accounting.treasury.manage',
      'accounting.partners.manage',
      'accounting.periods.lock',
      'accounting.manage',
      'accounting.post',
      'operations.items.view',
      'operations.items.manage',
      'operations.contacts.view',
      'operations.contacts.manage',
      'operations.quotes.view',
      'operations.quotes.manage',
      'operations.invoices.view',
      'operations.invoices.manage',
      'operations.invoices.post',
      'operations.expenses.view',
      'operations.expenses.manage',
      'operations.expenses.post',
      'operations.payments.view',
      'operations.payments.manage',
      'pos.access',
      'pos.registers.manage',
      'pos.sessions.manage',
      'pos.override',
      'pos.kds.access',
      'pos.tables.manage',
      'pos.sell',
      'pos.supervise',
      'reports.view',
      'reports.export',
      'print_templates.view',
      'print_templates.manage',
      'excel.import',
      'excel.export',
    ],
  },
  unread_notifications_count: 0,
};

/**
 * Exact verbatim JSON payload captured from live GET /api/v1/tenant/bootstrap
 * for seeded demo tenant `najd-cafe` (BootstrapController).
 */
const LIVE_NAJD_BOOTSTRAP: TenantBootstrap = {
  tenant: {
    id: '01a2af15-30e9-7f53-9904-a33a97fb7b09',
    name: 'مقهى نجد | Najd Cafe',
    slug: 'najd-cafe',
    status: 'trial',
    locale: 'ar',
    currency: 'SAR',
    timezone: 'Asia/Riyadh',
    trial_ends_at: '2027-01-08T21:22:09+00:00',
    settings: {
      name_ar: 'مقهى نجد للضيافة',
      name_en: 'Najd Cafe Hospitality',
      vat_rate: '15.0000',
      hijri_enabled: true,
    },
    features: {
      pos_fnb: true,
      excel_io: true,
      inventory: true,
      pos_retail: true,
      internal_chat: true,
      accounting_core: true,
      custom_print_templates: true,
    },
    branding: {
      accent_color: '#D97706',
      primary_color: '#B45309',
      logo_url: null,
    },
    plan: {
      id: '01a2af15-2993-7656-a0a0-cbd2d8742714',
      code: 'fnb-enterprise',
      name_ar: 'باقة المطاعم والفروع المتكاملة',
      name_en: 'F&B & Multi-Branch Enterprise',
    },
  },
  quotas: {
    limits: { max_users: 50, max_branches: 10, max_registers: 25, max_storage_mb: 51200 },
    usage: { users: 1, branches: 1, registers: 1, storage_bytes: 0, storage_mb: '0.00' },
  },
  user: {
    id: '01a2af15-3287-798d-8ede-8d6afc4f803f',
    name: 'سارة المؤسسة',
    email: 'owner@najdcafe.local',
    phone: null,
    job_title: 'المؤسس والمدير',
    locale: 'ar',
    default_branch_id: '01a2af15-329a-7c41-b6a3-670fab6c2592',
    default_branch: {
      id: '01a2af15-329a-7c41-b6a3-670fab6c2592',
      code: 'MAIN',
      name_ar: 'الفرع الرئيسي',
      name_en: 'Main Branch',
    },
    roles: [
      {
        id: '01a2af15-32a5-7b7c-b13d-84f6dc70b560',
        code: 'owner',
        name_ar: 'مالك الشركة',
        name_en: 'Company Owner',
      },
    ],
    permissions: LIVE_OFOQ_BOOTSTRAP.user.permissions,
  },
  unread_notifications_count: 0,
};

const LIVE_ACCOUNTING_OVERVIEW: AccountingOverviewDto = {
  currency: 'SAR',
  total_liquidity: '132500.0000',
  month_revenue: '4900.0000',
  month_expense: '14800.0000',
  burn_rate: '14800.0000',
  runway_months: '8.95',
  partners_net_balance: '25000.0000',
  ledger_balanced: true,
  ledger_total_debit: '180555.0000',
  ledger_total_credit: '180555.0000',
  periods: { open: 12, locked: 0 },
  treasuries: [
    {
      id: '01a2af15-2e90-712b-8da9-a2c68f5b26e3',
      account_id: '01a2af15-2d03-769b-bdab-84d4228620b9',
      account_code: '1111',
      type: 'cash',
      name_ar: 'الصندوق الرئيسي',
      name_en: 'Main Cash Safe',
      bank_name: null,
      currency: 'SAR',
      is_default: true,
      balance: '15000.0000',
    },
  ],
  partners: [
    {
      id: '01a2af15-3acd-7106-affd-e266e91ca84f',
      name_ar: 'أحمد بن عبدالعزيز',
      name_en: 'Ahmed Al-Abdulaziz',
      ownership_percentage: '60.0000',
      current_account_id: '01a2af15-3ac7-7d4f-8364-f0aaf61d8a99',
      account_code: '213101',
      net_balance: '25000.0000',
    },
  ],
};

describe('Live BootstrapController Post-Login Smoke Regression', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('renders TenantLayout + DashboardPage cleanly with verbatim live ofoq-trading bootstrap payload', async () => {
    window.localStorage.setItem('tenant_auth_token', 'live-token-ofoq');
    vi.spyOn(tenantApi, 'getBootstrap').mockResolvedValue(LIVE_OFOQ_BOOTSTRAP);
    vi.spyOn(tenantApi, 'listNotifications').mockResolvedValue({
      notifications: [],
      unread_count: 0,
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route element={<TenantLayout />}>
                <Route path="/" element={<DashboardPage />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    expect(await screen.findByText('مرحباً، أحمد المدير')).toBeInTheDocument();
    expect(screen.getByText('2 / 15')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'عرض الشات' })).toHaveAttribute('href', '/chat');
    expect(screen.getByTestId('financial-area-chart')).toBeInTheDocument();
    expect(screen.getByTestId('financial-donut-chart')).toBeInTheDocument();
    expect(document.title).toBe('شركة أفق للتجارة | Ofoq Trading Co. — أكيورا ستور');
  });

  it('renders TenantLayout + DashboardPage cleanly with verbatim live najd-cafe trial bootstrap payload', async () => {
    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={LIVE_NAJD_BOOTSTRAP}>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route element={<TenantLayout />}>
                <Route path="/" element={<DashboardPage />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    expect(await screen.findByText('مرحباً، سارة المؤسسة')).toBeInTheDocument();
    expect(screen.getAllByText('فترة تجريبية').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('link', { name: 'عرض الشات' })).toHaveAttribute('href', '/chat');
  });

  it('renders AccountingDashboardPage cleanly with asChild Button Links and live overview payload', async () => {
    vi.spyOn(tenantApi, 'getAccountingOverview').mockResolvedValue(LIVE_ACCOUNTING_OVERVIEW);

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={LIVE_OFOQ_BOOTSTRAP}>
          <MemoryRouter initialEntries={['/accounting']}>
            <Routes>
              <Route element={<TenantLayout />}>
                <Route path="/accounting" element={<AccountingDashboardPage />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    expect(await screen.findByText('لوحة السيولة والمحاسبة الذكية')).toBeInTheDocument();
    expect((await screen.findAllByText('الصندوق الرئيسي')).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId('financial-bar-chart')).toBeInTheDocument();
    expect(screen.getByTestId('financial-donut-chart')).toBeInTheDocument();
    expect(screen.getByText('معدل المصروف الشهري')).toBeInTheDocument();
    expect(screen.getByText('عمر السيولة المتوقع')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /إدارة وتحويل/ })).toHaveAttribute(
      'href',
      '/accounting/treasury'
    );
  });

  it('renders Invoice 2XL preview in pure Arabic business language with zero forbidden technical jargon', async () => {
    const user = userEvent.setup();
    const tlv = encodeZatcaTlvQr({
      sellerName: 'شركة أفق للتجارة',
      vatNumber: '310123456700003',
      timestampIso: '2026-12-25T21:22:14Z',
      totalWithVat: '1150.00',
      vatTotal: '150.00',
    });

    const sampleInvoice = {
      id: 'inv-2026-audit',
      contact_id: 'cust-1',
      document_type: 'invoice' as const,
      invoice_type: 'b2b' as const,
      invoice_number: 'INV-2026-0009',
      issue_date: '2026-12-25',
      due_date: '2027-01-24',
      status: 'posted' as const,
      currency: 'SAR',
      exchange_rate: '1.000000',
      subtotal: '1000.0000',
      discount_total: '0.0000',
      taxable_amount: '1000.0000',
      tax_total: '150.0000',
      total: '1150.0000',
      paid_amount: '500.0000',
      balance_due: '650.0000',
      zatca_uuid: '550e8400-e29b-41d4-a716-446655440099',
      zatca_icv: 9,
      zatca_qr_tlv: tlv,
      contact: {
        id: 'cust-1',
        type: 'customer' as const,
        code: 'CUST-0001',
        name_ar: 'مؤسسة الريادة التجارية',
        name_en: 'Al-Riyadah Trading',
        vat_number: '310999888700003',
        payment_terms_days: 30,
        is_walk_in: false,
        is_active: true,
      },
      lines: [
        {
          id: 'ln-1',
          line_number: 1,
          description: 'اشتراك سنوي لخدمات الحوسبة',
          quantity: '1.0000',
          unit_price: '1000.0000',
          discount_type: 'none' as const,
          discount_value: '0.0000',
          tax_rate: '15.0000',
          tax_inclusive: false,
          subtotal: '1000.0000',
          discount_amount: '0.0000',
          taxable_amount: '1000.0000',
          tax_amount: '150.0000',
          total: '1150.0000',
        },
      ],
      journal_entry: { id: 'je-9', entry_number: 'JE-2026-0099', status: 'posted' },
      payments: [],
      credit_notes: [],
      chatter_count: 1,
    };

    vi.spyOn(tenantApi, 'listInvoices').mockResolvedValue({ invoices: [sampleInvoice] });
    vi.spyOn(tenantApi, 'getInvoice').mockResolvedValue({ invoice: sampleInvoice });
    vi.spyOn(tenantApi, 'listContacts').mockResolvedValue({ contacts: [] });
    vi.spyOn(tenantApi, 'listItems').mockResolvedValue({ items: [] });
    vi.spyOn(tenantApi, 'listTreasuries').mockResolvedValue({ treasuries: [] });
    vi.spyOn(tenantApi, 'listChatter').mockResolvedValue({
      entries: [
        {
          id: 'ch-1',
          entity_type: 'invoice',
          entity_id: sampleInvoice.id,
          entry_type: 'system_log',
          body: 'تم اعتماد وترحيل الفاتورة بنجاح',
          author: { id: 'u1', name: 'أحمد المدير', email: 'owner@ofoq.local' },
          meta: {},
          created_at: '2026-12-25T21:22:14Z',
        },
      ],
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={LIVE_OFOQ_BOOTSTRAP}>
          <MemoryRouter initialEntries={['/operations/invoices']}>
            <InvoicesPage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    await user.click(await screen.findByTestId(`inspect-invoice-${sampleInvoice.id}`));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveAttribute('data-sheet-size', '2xl');
    expect(screen.getByTestId('document-preview-card')).toBeInTheDocument();
    expect(screen.getByTestId('zatca-qr-card')).toBeInTheDocument();
    expect(screen.getByText('الفوترة الإلكترونية المعتمدة')).toBeInTheDocument();
    expect(screen.getByText('رمز الاستجابة الضريبي')).toBeInTheDocument();
    expect(screen.getByText('سجل المتابعة والملاحظات')).toBeInTheDocument();
    expect(screen.getByTestId('zatca-issued-at')).toHaveTextContent('25 ديسمبر 2026');

    // Enforce strict anti-jargon rule across the entire opened Arabic invoice viewer
    const viewerText = dialog.textContent ?? '';
    for (const forbidden of FORBIDDEN_ARABIC_TECHNICAL_TERMS) {
      expect(viewerText, `Arabic invoice viewer leaked technical jargon "${forbidden}"`).not.toContain(
        forbidden
      );
    }
  });
});
