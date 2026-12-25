import * as React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountingUiProvider } from '@accounting/ui';
import { TenantLayout } from '../src/components/TenantLayout';
import { TenantAuthProvider } from '../src/context/TenantAuthContext';
import { tenantApi, type TenantBootstrap } from '../src/lib/api';
import { JournalsPage } from '../src/pages/accounting/JournalsPage';
import { PartnersPage } from '../src/pages/accounting/PartnersPage';

function makeAccountingBootstrap(): TenantBootstrap {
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
      features: { accounting_core: true, internal_chat: true },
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
        'accounting.coa.manage',
        'accounting.journals.manage',
        'accounting.journals.post',
        'accounting.treasury.manage',
        'accounting.partners.manage',
        'accounting.periods.lock',
        'files.upload',
      ],
    },
    unread_notifications_count: 0,
  };
}

describe('Accounting Core Dual-Mode UI (Phase 5)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('switches between Founder Mode and Accountant Mode, updating sidebar navigation and persisting to localStorage', async () => {
    const user = userEvent.setup();
    const bootstrap = makeAccountingBootstrap();

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={bootstrap} initialWorkspaceMode="founder">
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route element={<TenantLayout />}>
                <Route path="/" element={<div>Dashboard</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    // Founder Mode shows simplified liquidity/treasury/partners and hides COA/Journals/Period Locks
    expect(screen.getByText('السيولة والمحاسبة')).toBeInTheDocument();
    expect(screen.getByText('الخزائن والبنوك')).toBeInTheDocument();
    expect(screen.getByText('جاري الشركاء')).toBeInTheDocument();
    expect(screen.queryByText('شجرة الحسابات')).not.toBeInTheDocument();
    expect(screen.queryByText('القيود وميزان المراجعة')).not.toBeInTheDocument();
    expect(screen.queryByText('الضرائب وإقفال الفترات')).not.toBeInTheDocument();

    // Switch to Accountant Mode
    await user.click(screen.getByTestId('mode-btn-accountant'));

    expect(screen.getByText('شجرة الحسابات')).toBeInTheDocument();
    expect(screen.getByText('القيود وميزان المراجعة')).toBeInTheDocument();
    expect(screen.getByText('الضرائب وإقفال الفترات')).toBeInTheDocument();
    expect(window.localStorage.getItem('tenant_workspace_mode')).toBe('accountant');

    // Switch back to Founder Mode
    await user.click(screen.getByTestId('mode-btn-founder'));
    expect(screen.queryByText('شجرة الحسابات')).not.toBeInTheDocument();
    expect(window.localStorage.getItem('tenant_workspace_mode')).toBe('founder');
  });

  it('calculates exact decimal.js debit/credit totals in Manual Journal Entry dialog and gates posting until balanced', async () => {
    const user = userEvent.setup();
    const bootstrap = makeAccountingBootstrap();

    vi.spyOn(tenantApi, 'listJournals').mockResolvedValue({ journals: [] });
    vi.spyOn(tenantApi, 'listAccounts').mockResolvedValue({
      accounts: [
        {
          id: 'acc-cash',
          code: '1111',
          name_ar: 'الصندوق الرئيسي',
          name_en: 'Main Cash Safe',
          type: 'asset',
          sub_type: 'cash',
          normal_balance: 'debit',
          is_group: false,
          is_system: true,
          is_active: true,
          currency: 'SAR',
        },
        {
          id: 'acc-rev',
          code: '4101',
          name_ar: 'إيرادات المبيعات',
          name_en: 'Sales Revenue',
          type: 'revenue',
          sub_type: 'sales_revenue',
          normal_balance: 'credit',
          is_group: false,
          is_system: true,
          is_active: true,
          currency: 'SAR',
        },
      ],
      templates: ['services_startup', 'retail_pos', 'fnb_restaurant'],
    });
    vi.spyOn(tenantApi, 'getTrialBalance').mockResolvedValue({
      is_balanced: true,
      totals: {
        total_debit: '0.0000',
        total_credit: '0.0000',
        debit_balance: '0.0000',
        credit_balance: '0.0000',
      },
      rows: [],
    });

    const createJournalSpy = vi.spyOn(tenantApi, 'createJournal').mockResolvedValue({
      journal: {
        id: 'je-1',
        entry_number: 'JE-2026-0001',
        entry_date: '2026-12-25',
        period_id: 'per-1',
        source_type: 'manual',
        status: 'posted',
        description: 'قيد مبيعات دقيق',
        currency: 'SAR',
        exchange_rate: '1.000000',
        total_debit: '100.3000',
        total_credit: '100.3000',
      },
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={bootstrap} initialWorkspaceMode="accountant">
          <MemoryRouter initialEntries={['/accounting/journals']}>
            <JournalsPage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    await user.click(await screen.findByTestId('new-journal-btn'));

    // Fill description inside dialog
    await user.type(screen.getByPlaceholderText('وصف العملية المحاسبية'), 'قيد مبيعات دقيق');

    // Select Line 1 Account (1111) and enter debit 100.30
    const line1Acc = screen.getByLabelText('Line 1 account');
    await user.click(line1Acc);
    await user.click(await screen.findByRole('option', { name: /1111/ }));
    await user.type(screen.getByLabelText('Line 1 debit'), '100.3');

    // Select Line 2 Account (4101) and enter unbalanced credit 90
    const line2Acc = screen.getByLabelText('Line 2 account');
    await user.click(line2Acc);
    await user.click(await screen.findByRole('option', { name: /4101/ }));
    await user.type(screen.getByLabelText('Line 2 credit'), '90');

    // Verify unbalanced status disables Save & Post buttons
    expect(screen.getByTestId('journal-total-debit')).toHaveTextContent('100.3000');
    expect(screen.getByTestId('journal-total-credit')).toHaveTextContent('90.0000');
    expect(screen.getByTestId('journal-diff')).toHaveTextContent('10.3000');
    expect(screen.getByTestId('post-journal-btn')).toBeDisabled();

    // Fix Line 2 credit to exact 100.3 -> balanced!
    const line2Credit = screen.getByLabelText('Line 2 credit');
    await user.clear(line2Credit);
    await user.type(line2Credit, '100.3');

    expect(screen.getByTestId('journal-diff')).toHaveTextContent('0.0000');
    expect(screen.getByTestId('post-journal-btn')).toBeEnabled();

    await user.click(screen.getByTestId('post-journal-btn'));

    await waitFor(() => {
      expect(createJournalSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          description: 'قيد مبيعات دقيق',
          post_immediately: true,
          lines: [
            expect.objectContaining({ account_id: 'acc-cash', debit: '100.3000', credit: '0.0000' }),
            expect.objectContaining({ account_id: 'acc-rev', debit: '0.0000', credit: '100.3000' }),
          ],
        })
      );
    });
  });

  it('displays Partner Current Accounts and posts a partner contribution movement cleanly', async () => {
    const user = userEvent.setup();
    const bootstrap = makeAccountingBootstrap();

    const listPartnersSpy = vi
      .spyOn(tenantApi, 'listPartners')
      .mockResolvedValueOnce({
        partners: [
          {
            id: 'partner-1',
            name_ar: 'فهد المؤسس',
            name_en: 'Fahad Founder',
            ownership_percentage: '60.0000',
            current_account_id: 'acc-p1',
            is_active: true,
            net_balance: '10000.0000',
            balance_position: 'owed_to_partner',
            current_account: { id: 'acc-p1', code: '213101', name_ar: 'جاري الشريك — فهد', name_en: 'Partner Current' },
          },
        ],
      })
      .mockResolvedValueOnce({
        partners: [
          {
            id: 'partner-1',
            name_ar: 'فهد المؤسس',
            name_en: 'Fahad Founder',
            ownership_percentage: '60.0000',
            current_account_id: 'acc-p1',
            is_active: true,
            net_balance: '35000.0000',
            balance_position: 'owed_to_partner',
            current_account: { id: 'acc-p1', code: '213101', name_ar: 'جاري الشريك — فهد', name_en: 'Partner Current' },
          },
        ],
      });

    vi.spyOn(tenantApi, 'listTreasuries').mockResolvedValue({
      treasuries: [
        {
          id: 'tr-bank',
          account_id: 'acc-bank',
          type: 'bank',
          name_ar: 'البنك الأهلي',
          name_en: 'SNB',
          currency: 'SAR',
          opening_balance: '0.0000',
          is_default: true,
          is_active: true,
          balance: '50000.0000',
        },
      ],
    });

    const movementSpy = vi.spyOn(tenantApi, 'recordPartnerMovement').mockResolvedValue({
      journal: {
        id: 'je-p1',
        entry_number: 'JE-2026-0005',
        entry_date: '2026-12-25',
        period_id: 'per-1',
        source_type: 'partner_contribution',
        status: 'posted',
        description: 'تمويل توسعة',
        currency: 'SAR',
        exchange_rate: '1.000000',
        total_debit: '25000.0000',
        total_credit: '25000.0000',
      },
      net_balance: '35000.0000',
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={bootstrap} initialWorkspaceMode="founder">
          <MemoryRouter initialEntries={['/accounting/partners']}>
            <PartnersPage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    expect(await screen.findByText('فهد المؤسس')).toBeInTheDocument();
    await user.click(screen.getByTestId('partner-contribute-partner-1'));

    await user.type(screen.getByLabelText(/المبلغ/), '25000');
    await user.type(screen.getByLabelText(/البيان/), 'تمويل توسعة');
    await user.click(screen.getByTestId('submit-partner-movement-btn'));

    await waitFor(() => {
      expect(movementSpy).toHaveBeenCalledWith(
        'partner-1',
        expect.objectContaining({
          direction: 'contribution',
          treasury_account_id: 'tr-bank',
          amount: '25000',
          description: 'تمويل توسعة',
        })
      );
    });

    await waitFor(() => {
      expect(listPartnersSpy).toHaveBeenCalledTimes(2);
    });
  });
});
