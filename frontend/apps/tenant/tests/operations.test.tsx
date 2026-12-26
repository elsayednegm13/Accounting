import * as React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { encodeZatcaTlvQr } from '@accounting/shared';
import { AccountingUiProvider } from '@accounting/ui';
import { TenantAuthProvider } from '../src/context/TenantAuthContext';
import { tenantApi, type TenantBootstrap } from '../src/lib/api';
import { ContactsPage } from '../src/pages/operations/ContactsPage';
import { ExpensesPage } from '../src/pages/operations/ExpensesPage';
import { InvoicesPage } from '../src/pages/operations/InvoicesPage';

function makeOperationsBootstrap(): TenantBootstrap {
  return {
    tenant: {
      id: '11111111-1111-1111-1111-111111111111',
      name: 'شركة أفق للتجارة',
      slug: 'ofoq-trading',
      status: 'active',
      locale: 'ar',
      currency: 'SAR',
      timezone: 'Asia/Riyadh',
      settings: { name_ar: 'شركة أفق للتجارة', vat_number: '310123456700003' },
      features: { accounting_core: true, inventory: true, internal_chat: true },
      branding: { primary_color: '#0F766E' },
      plan: { id: 'p1', code: 'business-pos', name_ar: 'باقة الأعمال', name_en: 'Business POS' },
    },
    quotas: {
      limits: { max_users: 15, max_branches: 3, max_registers: 6, max_storage_mb: 10240 },
      usage: { users: 2, branches: 1, storage_bytes: 0, storage_mb: '0.00' },
    },
    user: {
      id: 'user-1',
      name: 'أحمد المدير',
      email: 'owner@ofoq.local',
      locale: 'ar',
      roles: [{ id: 'r1', code: 'owner', name_ar: 'مالك', name_en: 'Owner' }],
      permissions: [
        'accounting.view',
        'files.upload',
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
      ],
    },
    unread_notifications_count: 0,
  };
}

describe('Daily Operations Engine UI (Phase 6)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('creates and posts a B2B tax invoice with live 15% VAT math and renders visual ZATCA QR with decoded TLV tags', async () => {
    const user = userEvent.setup();
    const bootstrap = makeOperationsBootstrap();

    const validTlv = encodeZatcaTlvQr({
      sellerName: 'شركة أفق للتجارة',
      vatNumber: '310123456700003',
      timestampIso: '2026-12-25T10:30:00Z',
      totalWithVat: '1150.00',
      vatTotal: '150.00',
    });

    vi.spyOn(tenantApi, 'listInvoices').mockResolvedValue({ invoices: [] });
    vi.spyOn(tenantApi, 'listContacts').mockResolvedValue({
      contacts: [
        {
          id: 'cust-1',
          type: 'customer',
          code: 'CUST-0001',
          name_ar: 'شركة النخبة',
          name_en: 'Al-Nokhbah',
          vat_number: '310999888700003',
          payment_terms_days: 30,
          is_walk_in: false,
          is_active: true,
        },
      ],
    });
    vi.spyOn(tenantApi, 'listItems').mockResolvedValue({ items: [] });
    vi.spyOn(tenantApi, 'listTreasuries').mockResolvedValue({ treasuries: [] });
    vi.spyOn(tenantApi, 'listChatter').mockResolvedValue({ entries: [] });

    const createInvSpy = vi.spyOn(tenantApi, 'createInvoice').mockResolvedValue({
      invoice: {
        id: 'inv-100',
        contact_id: 'cust-1',
        document_type: 'invoice',
        invoice_type: 'b2b',
        invoice_number: 'INV-2026-0001',
        issue_date: '2026-12-25',
        status: 'posted',
        currency: 'SAR',
        exchange_rate: '1.000000',
        subtotal: '1000.0000',
        discount_total: '0.0000',
        taxable_amount: '1000.0000',
        tax_total: '150.0000',
        total: '1150.0000',
        paid_amount: '0.0000',
        balance_due: '1150.0000',
        zatca_uuid: '550e8400-e29b-41d4-a716-446655440000',
        zatca_icv: 1,
        zatca_qr_tlv: validTlv,
        contact: {
          id: 'cust-1',
          type: 'customer',
          code: 'CUST-0001',
          name_ar: 'شركة النخبة',
          name_en: 'Al-Nokhbah',
          vat_number: '310999888700003',
          payment_terms_days: 30,
          is_walk_in: false,
          is_active: true,
        },
        journal_entry: { id: 'je-1', entry_number: 'JE-2026-0010', status: 'posted' },
        payments: [],
        credit_notes: [],
        chatter_count: 1,
      },
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={bootstrap}>
          <MemoryRouter>
            <InvoicesPage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    await user.click(await screen.findByTestId('new-invoice-btn'));

    // Pick customer via SmartSelect
    const customerInput = screen.getByLabelText('اختيار العميل');
    await user.click(customerInput);
    await user.click(await screen.findByRole('option', { name: /شركة النخبة/ }));

    // Fill line 1 description, qty=2, unitPrice=500 -> live 15% VAT = 150, grand total = 1,150
    await user.type(screen.getByLabelText('الصنف / الوصف 1'), 'استشارة ZATCA');
    const qtyInput = screen.getByLabelText('الكمية 1');
    await user.clear(qtyInput);
    await user.type(qtyInput, '2');
    const priceInput = screen.getByLabelText('السعر 1');
    await user.clear(priceInput);
    await user.type(priceInput, '500');

    expect(screen.getByTestId('summary-tax')).toHaveTextContent('150');
    expect(screen.getByTestId('summary-total')).toHaveTextContent('1,150');

    // Submit & Post ZATCA
    await user.click(screen.getByTestId('save-post-invoice-btn'));

    await waitFor(() => {
      expect(createInvSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          contact_id: 'cust-1',
          invoice_type: 'b2b',
          post_immediately: true,
          lines: [
            expect.objectContaining({
              description: 'استشارة ZATCA',
              quantity: '2',
              unit_price: '500',
              tax_rate: '15.0000',
            }),
          ],
        })
      );
    });

    // Detail Sheet opens automatically with ZATCA QR Card + decoded TLV tags 1–5
    expect(await screen.findByTestId('zatca-qr-card')).toBeInTheDocument();
    expect(screen.getByTestId('zatca-tag-seller')).toHaveTextContent('شركة أفق للتجارة');
    expect(screen.getByTestId('zatca-tag-vat')).toHaveTextContent('310123456700003');
    expect(screen.getByTestId('zatca-tag-totals')).toHaveTextContent('1150.00 / 150.00');
    expect(await screen.findByTestId('zatca-qr-svg')).toBeInTheDocument();
  });

  it('records and posts a partner-pocket expense routing payment_source="partner" to Partner Current Account', async () => {
    const user = userEvent.setup();
    const bootstrap = makeOperationsBootstrap();

    vi.spyOn(tenantApi, 'listExpenses').mockResolvedValue({ expenses: [] });
    vi.spyOn(tenantApi, 'listContacts').mockResolvedValue({ contacts: [] });
    vi.spyOn(tenantApi, 'listAccounts').mockResolvedValue({
      accounts: [
        {
          id: 'acc-exp-1',
          code: '5203',
          name_ar: 'مصروفات اتصالات وإنترنت',
          name_en: 'Telecom Expense',
          type: 'expense',
          sub_type: 'general',
          normal_balance: 'debit',
          is_group: false,
          is_system: false,
          is_active: true,
          currency: 'SAR',
        },
      ],
      templates: ['services_startup', 'retail_pos', 'fnb_restaurant'],
    });
    vi.spyOn(tenantApi, 'listTreasuries').mockResolvedValue({ treasuries: [] });
    vi.spyOn(tenantApi, 'listPartners').mockResolvedValue({
      partners: [
        {
          id: 'partner-99',
          name_ar: 'فهد المؤسس',
          name_en: 'Fahad Founder',
          ownership_percentage: '60.0000',
          current_account_id: 'acc-p-99',
          is_active: true,
          net_balance: '0.0000',
          balance_position: 'settled',
        },
      ],
    });

    const createExpSpy = vi.spyOn(tenantApi, 'createExpense').mockResolvedValue({
      expense: {
        id: 'exp-1',
        expense_number: 'EXP-2026-0001',
        expense_type: 'direct_expense',
        expense_date: '2026-12-25',
        status: 'paid',
        payment_source: 'partner',
        company_partner_id: 'partner-99',
        currency: 'SAR',
        subtotal: '400.0000',
        tax_total: '60.0000',
        total: '460.0000',
        paid_amount: '460.0000',
        balance_due: '0.0000',
      },
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={bootstrap}>
          <MemoryRouter>
            <ExpensesPage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    await user.click(await screen.findByTestId('new-expense-btn'));
    await user.click(screen.getByTestId('source-btn-partner'));

    await waitFor(() => {
      expect(screen.getByTestId('expense-partner-select')).toHaveValue('partner-99');
    });

    await user.type(screen.getByLabelText('وصف المصروف'), 'رسوم سجل تجاري من جيب الشريك');
    const amtInput = screen.getByLabelText('مبلغ المصروف');
    await user.clear(amtInput);
    await user.type(amtInput, '400');

    await user.click(screen.getByTestId('save-post-expense-btn'));

    await waitFor(() => {
      expect(createExpSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          payment_source: 'partner',
          company_partner_id: 'partner-99',
          post_immediately: true,
          lines: [
            expect.objectContaining({
              account_id: 'acc-exp-1',
              description: 'رسوم سجل تجاري من جيب الشريك',
              unit_price: '400',
              tax_rate: '15',
            }),
          ],
        })
      );
    });
  });

  it('displays the 4-bucket Aging Report with customer rows and tabular totals', async () => {
    const user = userEvent.setup();
    const bootstrap = makeOperationsBootstrap();

    vi.spyOn(tenantApi, 'listContacts').mockResolvedValue({ contacts: [] });
    vi.spyOn(tenantApi, 'getAgingReport').mockResolvedValue({
      type: 'customer',
      as_of_date: '2026-12-25',
      rows: [
        {
          contact_id: 'c1',
          code: 'CUST-0001',
          name_ar: 'شركة الرواد التقنية',
          name_en: 'Al-Ruwad Tech',
          bucket_0_30: '1000.0000',
          bucket_31_60: '500.0000',
          bucket_61_90: '250.0000',
          bucket_90_plus: '750.0000',
          total_due: '2500.0000',
        },
      ],
      totals: {
        bucket_0_30: '1000.0000',
        bucket_31_60: '500.0000',
        bucket_61_90: '250.0000',
        bucket_90_plus: '750.0000',
        total_due: '2500.0000',
      },
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={bootstrap}>
          <MemoryRouter>
            <ContactsPage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    await user.click(await screen.findByTestId('tab-aging-report'));

    expect(await screen.findByText('شركة الرواد التقنية')).toBeInTheDocument();
    expect(screen.getByTestId('aging-grand-total')).toHaveTextContent('2,500');
  });
});
