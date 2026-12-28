import * as React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountingUiProvider, useAccountingUi } from '@accounting/ui';
import { TenantAuthProvider } from '../src/context/TenantAuthContext';
import { tenantApi, type PrintTemplateDto, type TenantBootstrap } from '../src/lib/api';
import { PrintTemplatesPage } from '../src/pages/PrintTemplatesPage';
import { ReportsPage } from '../src/pages/ReportsPage';

function makePhase20Bootstrap(): TenantBootstrap {
  return {
    tenant: {
      id: '20202020-2020-2020-2020-202020202020',
      name: 'شركة الأداء المتقدم',
      slug: 'perf-company',
      status: 'active',
      locale: 'ar',
      currency: 'SAR',
      timezone: 'Asia/Riyadh',
      settings: { vat_number: '310123456700003' },
      features: {
        accounting_core: true,
        accounting_suite: true,
        pos_retail: true,
        custom_print_templates: true,
        excel_io: true,
      },
      branding: { primary_color: '#0F766E' },
      plan: { id: 'p20', code: 'enterprise', name_ar: 'باقة المؤسسات', name_en: 'Enterprise' },
    },
    quotas: {
      limits: { max_users: 25, max_branches: 5, max_registers: 5, max_storage_mb: 10240 },
      usage: { users: 2, branches: 1, storage_bytes: 0, storage_mb: '0.00' },
    },
    user: {
      id: 'u-perf',
      name: 'المشرف المالي',
      email: 'cfo@perf.local',
      locale: 'ar',
      roles: [{ id: 'r1', code: 'owner', name_ar: 'مالك', name_en: 'Owner' }],
      permissions: [
        'branches.view',
        'accounting.view',
        'reports.view',
        'reports.export',
        'print_templates.view',
        'print_templates.manage',
      ],
    },
    unread_notifications_count: 0,
  };
}

function DirectionToggleButton(): React.JSX.Element {
  const { direction, setDirection } = useAccountingUi();
  return (
    <button
      type="button"
      data-testid="toggle-dir-btn"
      onClick={() => setDirection(direction === 'rtl' ? 'ltr' : 'rtl')}
    >
      Toggle Direction ({direction})
    </button>
  );
}

describe('Phase 20 — UI Polish, Lazy Report Tab Fetching, Locale Stability & Zero Arabic Leaks', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('fetches only the active report tab on mount, lazy-loads Balance Sheet on tab click, and triggers 0 refetches on locale toggle', async () => {
    const user = userEvent.setup();
    vi.spyOn(tenantApi, 'listBranches').mockResolvedValue({ branches: [] });
    vi.spyOn(tenantApi, 'listCostCenters').mockResolvedValue({ cost_centers: [] });

    const incomeSpy = vi.spyOn(tenantApi, 'getIncomeStatement').mockResolvedValue({
      report_type: 'income_statement',
      currency: 'SAR',
      from_date: '2026-01-01',
      to_date: '2026-12-31',
      branch_id: null,
      revenues: [
        {
          account_id: 'a1',
          code: '4101',
          name_ar: 'مبيعات التجزئة',
          name_en: 'Retail Sales',
          sub_type: 'sales_revenue',
          amount: '5000.0000',
        },
      ],
      total_revenue: '5000.0000',
      cogs_lines: [],
      total_cogs: '0.0000',
      gross_profit: '5000.0000',
      operating_expenses: [],
      total_operating_expenses: '0.0000',
      net_income: '5000.0000',
    });

    const balanceSpy = vi.spyOn(tenantApi, 'getBalanceSheet').mockResolvedValue({
      report_type: 'balance_sheet',
      currency: 'SAR',
      as_of_date: '2026-12-31',
      branch_id: null,
      assets: [],
      total_assets: '5000.0000',
      liabilities: [],
      total_liabilities: '0.0000',
      equity: [],
      total_equity: '0.0000',
      current_period_net_income: '5000.0000',
      total_equity_with_net_income: '5000.0000',
      total_liabilities_and_equity: '5000.0000',
      is_balanced: true,
      difference: '0.0000',
    });

    const cashFlowSpy = vi.spyOn(tenantApi, 'getCashFlow').mockResolvedValue({
      report_type: 'cash_flow',
      currency: 'SAR',
      from_date: '2026-01-01',
      to_date: '2026-12-31',
      branch_id: null,
      opening_cash_balance: '0.0000',
      operating: { inflows: '0.0000', outflows: '0.0000', net: '0.0000', items: [] },
      investing: { inflows: '0.0000', outflows: '0.0000', net: '0.0000', items: [] },
      financing: { inflows: '0.0000', outflows: '0.0000', net: '0.0000', items: [] },
      net_cash_change: '0.0000',
      closing_cash_balance: '0.0000',
      is_reconciled: true,
    });

    const vatSpy = vi.spyOn(tenantApi, 'getVatReturn').mockResolvedValue({
      report_type: 'vat_return',
      currency: 'SAR',
      from_date: '2026-01-01',
      to_date: '2026-12-31',
      branch_id: null,
      sales: {
        standard_rated: { taxable_amount: '0', vat_amount: '0', by_rate: [] },
        credit_notes_and_refunds: { taxable_amount: '0', vat_amount: '0' },
        zero_rated: { taxable_amount: '0', vat_amount: '0' },
        exempt: { taxable_amount: '0', vat_amount: '0' },
        total_taxable_amount: '0',
        total_output_vat: '0',
      },
      purchases: {
        standard_rated: { taxable_amount: '0', vat_amount: '0' },
        zero_rated: { taxable_amount: '0', vat_amount: '0' },
        exempt: { taxable_amount: '0', vat_amount: '0' },
        total_taxable_amount: '0',
        total_input_vat: '0',
      },
      summary: {
        total_output_vat: '0.0000',
        total_input_vat: '0.0000',
        net_vat_due: '0.0000',
        status: 'zero',
      },
    });

    const posSpy = vi.spyOn(tenantApi, 'getBranchesPosReport').mockResolvedValue({
      report_type: 'branches_pos',
      currency: 'SAR',
      from_date: '2026-01-01',
      to_date: '2026-12-31',
      branch_id: null,
      branches: [],
      pos_shifts: [],
      pos_totals: {
        gross_sales: '0.0000',
        total_refunds: '0.0000',
        net_sales: '0.0000',
        total_tax: '0.0000',
        cash_sales: '0.0000',
        mada_sales: '0.0000',
        card_sales: '0.0000',
        cash_difference: '0.0000',
        orders_count: 0,
        refunds_count: 0,
      },
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={makePhase20Bootstrap()}>
          <MemoryRouter>
            <DirectionToggleButton />
            <ReportsPage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    // Wait for initial active tab (Income Statement) only
    await waitFor(() => {
      expect(incomeSpy).toHaveBeenCalledTimes(1);
    });
    expect(balanceSpy).toHaveBeenCalledTimes(0);
    expect(cashFlowSpy).toHaveBeenCalledTimes(0);
    expect(vatSpy).toHaveBeenCalledTimes(0);
    expect(posSpy).toHaveBeenCalledTimes(0);

    // Toggle direction RTL -> LTR -> RTL: ZERO extra report requests
    await user.click(screen.getByTestId('toggle-dir-btn'));
    await user.click(screen.getByTestId('toggle-dir-btn'));
    expect(incomeSpy).toHaveBeenCalledTimes(1);
    expect(balanceSpy).toHaveBeenCalledTimes(0);

    // Switch to Balance Sheet tab -> lazy-loads getBalanceSheet once
    await user.click(screen.getByTestId('tab-balance-sheet'));
    await waitFor(() => {
      expect(balanceSpy).toHaveBeenCalledTimes(1);
    });
    expect(cashFlowSpy).toHaveBeenCalledTimes(0);
    expect(vatSpy).toHaveBeenCalledTimes(0);
    expect(posSpy).toHaveBeenCalledTimes(0);
  });

  it('renders PrintTemplatesPage in Arabic with localized tax QR label and zero ZATCA QR jargon leaks', async () => {
    const user = userEvent.setup();
    const sampleTemplate: PrintTemplateDto = {
      id: 'tpl-20',
      document_type: 'invoice_a4',
      code: 'default-inv',
      name_ar: 'القالب الضريبي المعتمد',
      name_en: 'Certified Tax Invoice',
      preset_key: 'classic_zatca',
      paper_size: 'A4',
      orientation: 'portrait',
      language_mode: 'bilingual',
      is_default: true,
      is_system: false,
      schema_json: {
        theme: {
          primary_color: '#0F766E',
          font_size_px: 12,
          header_align: 'start',
          show_borders: true,
        },
        blocks: [
          {
            id: 'b-1',
            type: 'company_header',
            visible: true,
            props: { show_logo: true, show_vat: true, show_cr: true, show_address: true },
          },
          {
            id: 'b-2',
            type: 'totals_and_qr',
            visible: true,
            props: { show_qr: true },
          },
        ],
      },
    };

    vi.spyOn(tenantApi, 'listPrintTemplates').mockResolvedValue({
      templates: [sampleTemplate],
      presets: [],
    });

    const { container } = render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={makePhase20Bootstrap()}>
          <MemoryRouter>
            <PrintTemplatesPage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    expect(await screen.findByTestId('studio-canvas')).toBeInTheDocument();
    await user.click(screen.getByTestId('canvas-block-totals_and_qr'));
    expect(await screen.findByText('إظهار رمز الاستجابة الضريبي')).toBeInTheDocument();
    expect(container.textContent ?? '').not.toMatch(/ZATCA\s*QR/i);
  });
});
