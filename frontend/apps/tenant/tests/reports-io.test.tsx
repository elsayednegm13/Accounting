import * as React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountingUiProvider } from '@accounting/ui';
import { TenantLayout } from '../src/components/TenantLayout';
import { TenantAuthProvider } from '../src/context/TenantAuthContext';
import {
  tenantApi,
  type PrintTemplateDto,
  type TenantBootstrap,
} from '../src/lib/api';
import { ExcelHubPage } from '../src/pages/ExcelHubPage';
import { PrintTemplatesPage } from '../src/pages/PrintTemplatesPage';
import { ReportsPage } from '../src/pages/ReportsPage';

function makePhase8Bootstrap(options?: {
  customPrint?: boolean;
  excelIo?: boolean;
}): TenantBootstrap {
  return {
    tenant: {
      id: '88888888-8888-8888-8888-888888888888',
      name: 'شركة النخبة للتقارير',
      slug: 'elite-reports',
      status: 'active',
      locale: 'ar',
      currency: 'SAR',
      timezone: 'Asia/Riyadh',
      settings: { vat_number: '310123456700003' },
      features: {
        accounting_core: true,
        pos_retail: true,
        custom_print_templates: options?.customPrint ?? true,
        excel_io: options?.excelIo ?? true,
      },
      branding: { primary_color: '#0F766E' },
      plan: { id: 'p8', code: 'enterprise', name_ar: 'باقة المؤسسات', name_en: 'Enterprise' },
    },
    quotas: {
      limits: { max_users: 25, max_branches: 5, max_registers: 5, max_storage_mb: 10240 },
      usage: { users: 2, branches: 1, storage_bytes: 0, storage_mb: '0.00' },
    },
    user: {
      id: 'u-cfo',
      name: 'المدير المالي',
      email: 'cfo@elite-reports.local',
      locale: 'ar',
      roles: [{ id: 'r1', code: 'owner', name_ar: 'مالك', name_en: 'Owner' }],
      permissions: [
        'branches.view',
        'reports.view',
        'reports.export',
        'print_templates.view',
        'print_templates.manage',
        'excel.import',
        'excel.export',
        'files.upload',
      ],
    },
    unread_notifications_count: 0,
  };
}

describe('Phase 8 — Financial Reports, Print Templates Studio & Smart Excel Hub', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('gates Print Studio and Excel Hub nav links by feature flags', () => {
    const { unmount } = render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={makePhase8Bootstrap({ customPrint: false, excelIo: false })}>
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

    expect(screen.getByText('التقارير والإقرار الضريبي')).toBeInTheDocument();
    expect(screen.queryByText('استوديو قوالب الطباعة')).not.toBeInTheDocument();
    expect(screen.queryByText('الاستيراد والتصدير (Excel)')).not.toBeInTheDocument();
    unmount();

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={makePhase8Bootstrap({ customPrint: true, excelIo: true })}>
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

    expect(screen.getByText('استوديو قوالب الطباعة')).toBeInTheDocument();
    expect(screen.getByText('الاستيراد والتصدير (Excel)')).toBeInTheDocument();
  });

  it('renders balanced Balance Sheet badge and Saudi ZATCA VAT Return figures in ReportsPage', async () => {
    const user = userEvent.setup();
    vi.spyOn(tenantApi, 'listBranches').mockResolvedValue({ branches: [] });
    vi.spyOn(tenantApi, 'getIncomeStatement').mockResolvedValue({
      report_type: 'income_statement',
      currency: 'SAR',
      from_date: '2026-01-01',
      to_date: '2026-03-31',
      branch_id: null,
      revenues: [{ account_id: 'a1', code: '4101', name_ar: 'إيرادات المبيعات', name_en: 'Sales', sub_type: 'sales_revenue', amount: '1100.0000' }],
      total_revenue: '1100.0000',
      cogs_lines: [],
      total_cogs: '0.0000',
      gross_profit: '1100.0000',
      operating_expenses: [{ account_id: 'a2', code: '5101', name_ar: 'استضافة سحابية', name_en: 'Hosting', sub_type: 'general', amount: '400.0000' }],
      total_operating_expenses: '400.0000',
      net_income: '700.0000',
    });
    vi.spyOn(tenantApi, 'getBalanceSheet').mockResolvedValue({
      report_type: 'balance_sheet',
      currency: 'SAR',
      as_of_date: '2026-03-31',
      branch_id: null,
      assets: [{ account_id: 'a3', code: '1101', name_ar: 'الصندوق الرئيسي', name_en: 'Main Cash', sub_type: 'cash', balance: '10700.0000' }],
      total_assets: '10700.0000',
      liabilities: [],
      total_liabilities: '0.0000',
      equity: [{ account_id: 'a4', code: '3101', name_ar: 'رأس المال', name_en: 'Capital', sub_type: 'capital', balance: '10000.0000' }],
      total_equity: '10000.0000',
      current_period_net_income: '700.0000',
      total_equity_with_net_income: '10700.0000',
      total_liabilities_and_equity: '10700.0000',
      difference: '0.0000',
      is_balanced: true,
    });
    vi.spyOn(tenantApi, 'getCashFlow').mockResolvedValue({
      report_type: 'cash_flow',
      currency: 'SAR',
      from_date: '2026-01-01',
      to_date: '2026-03-31',
      branch_id: null,
      opening_cash_balance: '0.0000',
      operating: { inflows: '0.0000', outflows: '0.0000', net: '0.0000', items: [] },
      investing: { inflows: '0.0000', outflows: '0.0000', net: '0.0000', items: [] },
      financing: { inflows: '10000.0000', outflows: '0.0000', net: '10000.0000', items: [] },
      net_cash_change: '10000.0000',
      closing_cash_balance: '10000.0000',
      is_reconciled: true,
    });
    vi.spyOn(tenantApi, 'getVatReturn').mockResolvedValue({
      report_type: 'vat_return',
      currency: 'SAR',
      from_date: '2026-01-01',
      to_date: '2026-03-31',
      branch_id: null,
      sales: {
        standard_rated: { taxable_amount: '1300.0000', vat_amount: '195.0000', by_rate: [] },
        credit_notes_and_refunds: { taxable_amount: '200.0000', vat_amount: '30.0000' },
        zero_rated: { taxable_amount: '0.0000', vat_amount: '0.0000' },
        exempt: { taxable_amount: '0.0000', vat_amount: '0.0000' },
        total_taxable_amount: '1100.0000',
        total_output_vat: '165.0000',
      },
      purchases: {
        standard_rated: { taxable_amount: '400.0000', vat_amount: '60.0000' },
        zero_rated: { taxable_amount: '0.0000', vat_amount: '0.0000' },
        exempt: { taxable_amount: '0.0000', vat_amount: '0.0000' },
        total_taxable_amount: '400.0000',
        total_input_vat: '60.0000',
      },
      summary: {
        total_output_vat: '165.0000',
        total_input_vat: '60.0000',
        net_vat_due: '105.0000',
        status: 'payable',
      },
    });
    vi.spyOn(tenantApi, 'getBranchesPosReport').mockResolvedValue({
      report_type: 'branches_pos',
      currency: 'SAR',
      from_date: '2026-01-01',
      to_date: '2026-03-31',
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
        <TenantAuthProvider initialBootstrap={makePhase8Bootstrap()}>
          <MemoryRouter initialEntries={['/reports']}>
            <ReportsPage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    expect(await screen.findByText('إيرادات المبيعات')).toBeInTheDocument();

    // Switch to Balance Sheet tab -> verify 100% Balanced badge
    await user.click(screen.getByTestId('tab-balance-sheet'));
    expect(await screen.findByTestId('balance-sheet-status-badge')).toHaveTextContent('الميزانية متوازنة 100%');

    // Switch to ZATCA VAT Return tab -> verify VAT boxes & payable status
    await user.click(screen.getByTestId('tab-vat-return'));
    expect(await screen.findByTestId('vat-return-panel')).toHaveTextContent('مستحق السداد');
  });

  it('supports adding blocks, toggling table columns, reordering, and saving in PrintTemplatesPage Studio', async () => {
    const user = userEvent.setup();
    const initialTemplate: PrintTemplateDto = {
      id: 'tpl-inv-1',
      document_type: 'invoice_a4',
      code: 'SYS-INV-A4-ZATCA',
      name_ar: 'فاتورة ضريبية ZATCA كلاسيكية',
      name_en: 'Classic ZATCA Invoice',
      preset_key: 'classic_zatca',
      paper_size: 'A4',
      orientation: 'portrait',
      language_mode: 'bilingual',
      is_default: true,
      is_system: true,
      schema_json: {
        theme: { primary_color: '#0F766E', font_size_px: 12, header_align: 'start', show_borders: true },
        blocks: [
          { id: 'b1', type: 'company_header', visible: true, props: { show_logo: true, show_vat: true } },
          {
            id: 'b2',
            type: 'items_table',
            visible: true,
            props: { columns: ['description', 'quantity', 'unit_price', 'discount', 'total'] },
          },
          { id: 'b3', type: 'totals_and_qr', visible: true, props: { show_qr: true } },
        ],
      },
    };

    vi.spyOn(tenantApi, 'listPrintTemplates').mockResolvedValue({
      templates: [initialTemplate],
      presets: [],
    });
    const updateSpy = vi
      .spyOn(tenantApi, 'updatePrintTemplate')
      .mockImplementation(async (_id, payload) => ({
        ...initialTemplate,
        ...payload,
        schema_json: payload.schema_json ?? initialTemplate.schema_json,
      }));

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={makePhase8Bootstrap()}>
          <MemoryRouter initialEntries={['/settings/print-templates']}>
            <PrintTemplatesPage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    expect(await screen.findByTestId('studio-canvas')).toBeInTheDocument();

    // 1. Add bank_details block from palette
    await user.click(screen.getByTestId('palette-add-bank_details'));
    expect(screen.getByTestId('canvas-block-bank_details')).toBeInTheDocument();

    // 2. Select items_table block and toggle off 'discount' column
    await user.click(screen.getByTestId('canvas-block-items_table'));
    const discountCheckbox = await screen.findByTestId('col-toggle-discount');
    await user.click(discountCheckbox);

    // 3. Move totals_and_qr block up by one position
    await user.click(screen.getByLabelText('move-up-totals_and_qr'));

    // 4. Save template and inspect persisted schema_json payload
    await user.click(screen.getByTestId('save-print-template-btn'));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledTimes(1);
    });

    const savedPayload = updateSpy.mock.calls[0]![1];
    const savedTypes = savedPayload.schema_json!.blocks.map((b) => b.type);
    expect(savedTypes).toEqual(['company_header', 'totals_and_qr', 'items_table', 'bank_details']);
    const itemsBlock = savedPayload.schema_json!.blocks.find((b) => b.type === 'items_table');
    expect(itemsBlock?.props.columns).not.toContain('discount');
  });

  it('displays Dry-Run Excel validation errors before commit and enables Commit only after checking skip_errors', async () => {
    const user = userEvent.setup();
    vi.spyOn(tenantApi, 'listExcelImportJobs').mockResolvedValue([]);
    vi.spyOn(tenantApi, 'previewExcelImport').mockResolvedValue({
      id: 'job-excel-1',
      dataset: 'items',
      original_filename: 'items.xlsx',
      status: 'previewed',
      total_rows: 3,
      valid_rows: 2,
      error_rows: 1,
      imported_rows: 0,
      skipped_rows: 0,
      validation_summary: {},
      row_errors: [
        {
          row: 4,
          column: 'sale_price',
          code: 'invalid_number',
          message_ar: 'سعر البيع يجب أن يكون رقماً غير سالب.',
          message_en: 'Sale price must be non-negative.',
        },
      ],
    });
    const commitSpy = vi.spyOn(tenantApi, 'commitExcelImport').mockResolvedValue({
      queued: false,
      job: {
        id: 'job-excel-1',
        dataset: 'items',
        original_filename: 'items.xlsx',
        status: 'completed',
        total_rows: 3,
        valid_rows: 2,
        error_rows: 1,
        imported_rows: 2,
        skipped_rows: 1,
        validation_summary: {},
        row_errors: [],
      },
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={makePhase8Bootstrap()}>
          <MemoryRouter initialEntries={['/settings/excel']}>
            <ExcelHubPage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    const fileInput = screen.getByTestId('excel-import-file-input');
    const mockFile = new File(['dummy-xlsx'], 'items.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    await user.upload(fileInput, mockFile);
    await user.click(screen.getByTestId('excel-preview-btn'));

    // Verify Dry-Run KPI summary and detailed error table
    expect(await screen.findByTestId('preview-total-rows')).toHaveTextContent('3');
    expect(screen.getByTestId('preview-valid-rows')).toHaveTextContent('2');
    expect(screen.getByTestId('preview-error-rows')).toHaveTextContent('1');
    expect(screen.getByTestId('excel-row-errors-table')).toHaveTextContent('سعر البيع يجب أن يكون رقماً غير سالب.');

    // Commit button disabled until skip_errors is checked
    const commitBtn = screen.getByTestId('excel-commit-btn');
    expect(commitBtn).toBeDisabled();

    await user.click(screen.getByTestId('excel-skip-errors-checkbox'));
    expect(commitBtn).not.toBeDisabled();

    await user.click(commitBtn);
    await waitFor(() => {
      expect(commitSpy).toHaveBeenCalledWith('job-excel-1', { skip_errors: true });
    });
  });
});
