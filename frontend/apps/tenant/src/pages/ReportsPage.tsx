import * as React from 'react';
import {
  BarChart3,
  Building2,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Landmark,
  RefreshCw,
  Scale,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { formatHumanDate, formatLocalIsoDate, normalizeAppLocale, tBusiness } from '@accounting/shared';
import {
  Badge,
  Button,
  EmptyState,
  FinancialAmount,
  Grid,
  GridItem,
  Input,
  KpiCard,
  Label,
  PageHeader,
  SectionCard,
  SmartCombobox,
  StyledSelect,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  notify,
  useAccountingUi,
} from '@accounting/ui';
import { useTenantAuth } from '../context/TenantAuthContext';
import {
  asGccCurrency,
  tenantApi,
  type BalanceSheetDto,
  type BranchesPosReportDto,
  type CashFlowStatementDto,
  type CostCenterDto,
  type ExcelExportDataset,
  type IncomeStatementDto,
  type TenantBranch,
  type VatReturnReportDto,
} from '../lib/api';

type ReportTab = 'income_statement' | 'balance_sheet' | 'cash_flow' | 'vat_return' | 'branches_pos';

export function ReportsPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const appLocale = normalizeAppLocale(direction);
  const locale = isAr ? 'ar-SA' : 'en-US';
  const { bootstrap, activeBranchFilter, lockedBranchId, isPosOnly, hasPermission, hasFeature } = useTenantAuth();
  const currency = asGccCurrency(bootstrap?.tenant.currency);

  const canExportPdf = hasPermission('reports.export');
  const canExportExcel = hasFeature('excel_io') && hasPermission('excel.export');

  const today = React.useMemo(() => formatLocalIsoDate(), []);
  const yearStart = React.useMemo(() => `${new Date().getFullYear()}-01-01`, []);
  const isArRef = React.useRef(isAr);
  isArRef.current = isAr;

  const [activeTab, setActiveTab] = React.useState<ReportTab>(isPosOnly ? 'branches_pos' : 'income_statement');
  const [fromDate, setFromDate] = React.useState(yearStart);
  const [toDate, setToDate] = React.useState(today);
  const [asOfDate, setAsOfDate] = React.useState(today);
  const [branchId, setBranchId] = React.useState(activeBranchFilter ?? '');
  const [costCenterId, setCostCenterId] = React.useState('');

  React.useEffect(() => {
    setBranchId(lockedBranchId ?? activeBranchFilter ?? '');
  }, [activeBranchFilter, lockedBranchId]);
  const [branches, setBranches] = React.useState<TenantBranch[]>([]);
  const [costCenters, setCostCenters] = React.useState<CostCenterDto[]>([]);

  const [loading, setLoading] = React.useState(true);
  const [downloadingPdf, setDownloadingPdf] = React.useState(false);
  const [downloadingExcel, setDownloadingExcel] = React.useState(false);

  const [incomeStatement, setIncomeStatement] = React.useState<IncomeStatementDto | null>(null);
  const [balanceSheet, setBalanceSheet] = React.useState<BalanceSheetDto | null>(null);
  const [cashFlow, setCashFlow] = React.useState<CashFlowStatementDto | null>(null);
  const [vatReturn, setVatReturn] = React.useState<VatReturnReportDto | null>(null);
  const [branchesPos, setBranchesPos] = React.useState<BranchesPosReportDto | null>(null);

  React.useEffect(() => {
    if (hasPermission('branches.view')) {
      tenantApi
        .listBranches()
        .then((res) => setBranches(res.branches))
        .catch(() => setBranches([]));
    }
    if (hasPermission('accounting.view') && hasFeature('accounting_suite')) {
      tenantApi
        .listCostCenters({ is_active: true })
        .then((res) => setCostCenters(res.cost_centers))
        .catch(() => setCostCenters([]));
    }
  }, [hasFeature, hasPermission]);

  const loadActiveReport = React.useCallback(async (tabToLoad: ReportTab) => {
    setLoading(true);
    try {
      const commonRange = {
        from_date: fromDate,
        to_date: toDate,
        branch_id: branchId || undefined,
      };
      if (tabToLoad === 'income_statement') {
        const isData = await tenantApi.getIncomeStatement({
          ...commonRange,
          cost_center_id: costCenterId || undefined,
        });
        setIncomeStatement(isData);
      } else if (tabToLoad === 'balance_sheet') {
        const bsData = await tenantApi.getBalanceSheet({
          as_of_date: asOfDate,
          branch_id: branchId || undefined,
        });
        setBalanceSheet(bsData);
      } else if (tabToLoad === 'cash_flow') {
        const cfData = await tenantApi.getCashFlow(commonRange);
        setCashFlow(cfData);
      } else if (tabToLoad === 'vat_return') {
        const vatData = await tenantApi.getVatReturn(commonRange);
        setVatReturn(vatData);
      } else {
        const bpData = await tenantApi.getBranchesPosReport(commonRange);
        setBranchesPos(bpData);
      }
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isArRef.current ? 'تعذر تحميل التقرير' : 'Failed to load report');
    } finally {
      setLoading(false);
    }
  }, [asOfDate, branchId, costCenterId, fromDate, toDate]);

  React.useEffect(() => {
    void loadActiveReport(activeTab);
  }, [activeTab, loadActiveReport]);

  const handleDownloadPdf = async (): Promise<void> => {
    setDownloadingPdf(true);
    try {
      await tenantApi.downloadReportPdf(activeTab, {
        from_date: fromDate,
        to_date: toDate,
        as_of_date: asOfDate,
        branch_id: branchId || undefined,
      });
      notify.success(
        isAr ? 'تم توليد وتنزيل التقرير للطباعة بنجاح' : 'Printable report generated and downloaded'
      );
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'PDF export failed');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadExcel = async (): Promise<void> => {
    const datasetMap: Record<ReportTab, ExcelExportDataset> = {
      income_statement: 'income_statement',
      balance_sheet: 'balance_sheet',
      cash_flow: 'trial_balance',
      vat_return: 'vat_return',
      branches_pos: 'pos_shifts',
    };
    setDownloadingExcel(true);
    try {
      await tenantApi.exportExcelDataset(datasetMap[activeTab], {
        from_date: fromDate,
        to_date: toDate,
        as_of_date: asOfDate,
        branch_id: branchId || undefined,
        locale: isAr ? 'ar' : 'en',
      });
      notify.success(isAr ? 'تم تصدير جدول بيانات إكسل بنجاح' : 'Excel report downloaded');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Excel export failed');
    } finally {
      setDownloadingExcel(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? 'التقارير المالية والإقرار الضريبي' : 'Financial Statements & ZATCA VAT'}
        subtitle={
          isAr
            ? 'قائمة الدخل، الميزانية العمومية، التدفقات النقدية، ملخص إقرار ضريبة القيمة المضافة، وأداء الفروع وورديات نقاط البيع.'
            : 'Income Statement, Balance Sheet, Cash Flow, VAT Return, and Branch & POS shift performance.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canExportExcel && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={downloadingExcel}
                onClick={() => void handleDownloadExcel()}
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span>{isAr ? 'تصدير جدول إكسل' : 'Export Excel'}</span>
              </Button>
            )}
            {canExportPdf && (
              <Button
                type="button"
                size="sm"
                loading={downloadingPdf}
                data-testid="download-report-pdf-btn"
                onClick={() => void handleDownloadPdf()}
              >
                <Download className="h-4 w-4" />
                <span>{tBusiness('downloadReport', appLocale)}</span>
              </Button>
            )}
          </div>
        }
      />

      {/* Unified Filters */}
      <SectionCard title={isAr ? 'نطاق الفترة والفرع' : 'Report Filters'}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5 items-end">
          {activeTab === 'balance_sheet' ? (
            <div className="space-y-1.5 sm:col-span-2">
              <Label>{isAr ? 'كما في تاريخ' : 'As of Date'}</Label>
              <Input type="date" value={asOfDate} onChange={(e) => setAsOfDate(e.target.value)} dir="ltr" />
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <Label>{isAr ? 'من تاريخ' : 'From Date'}</Label>
                <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} dir="ltr" />
              </div>
              <div className="space-y-1.5">
                <Label>{isAr ? 'إلى تاريخ' : 'To Date'}</Label>
                <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} dir="ltr" />
              </div>
            </>
          )}

          <div className="space-y-1.5">
            <Label>{isAr ? 'الفرع' : 'Branch'}</Label>
            <StyledSelect
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
            >
              <option value="">{isAr ? 'جميع الفروع (الشركة بالكامل)' : 'All Branches (Consolidated)'}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {isAr ? b.name_ar : b.name_en}
                </option>
              ))}
            </StyledSelect>
          </div>

          <div className="space-y-1.5">
            <Label>{isAr ? 'مركز التكلفة (لقائمة الدخل)' : 'Cost Center (Income Statement)'}</Label>
            <SmartCombobox
              aria-label={isAr ? 'تصفية بمركز التكلفة' : 'Filter by Cost Center'}
              placeholder={isAr ? 'جميع مراكز التكلفة' : 'All Cost Centers'}
              value={costCenterId}
              options={costCenters.map((cc) => ({
                value: cc.id,
                label: `${cc.code} — ${isAr ? cc.name_ar : cc.name_en}`,
                sublabel: cc.code,
              }))}
              onChange={(val) => setCostCenterId(val)}
            />
          </div>

          <Button type="button" variant="secondary" loading={loading} onClick={() => void loadActiveReport(activeTab)}>
            <RefreshCw className="h-4 w-4" />
            <span>{isAr ? 'تحديث التقارير' : 'Refresh'}</span>
          </Button>
        </div>
      </SectionCard>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as ReportTab)}>
        <TabsList className="flex flex-wrap gap-1">
          <TabsTrigger value="income_statement" data-testid="tab-income-statement">
            <TrendingUp className="me-1.5 h-4 w-4" />
            {isAr ? 'قائمة الدخل' : 'Income Statement'}
          </TabsTrigger>
          <TabsTrigger value="balance_sheet" data-testid="tab-balance-sheet">
            <Scale className="me-1.5 h-4 w-4" />
            {isAr ? 'الميزانية العمومية' : 'Balance Sheet'}
          </TabsTrigger>
          <TabsTrigger value="cash_flow" data-testid="tab-cash-flow">
            <Landmark className="me-1.5 h-4 w-4" />
            {isAr ? 'التدفقات النقدية' : 'Cash Flow'}
          </TabsTrigger>
          <TabsTrigger value="vat_return" data-testid="tab-vat-return">
            <FileText className="me-1.5 h-4 w-4" />
            {isAr ? 'الإقرار الضريبي' : 'VAT Return'}
          </TabsTrigger>
          <TabsTrigger value="branches_pos" data-testid="tab-branches-pos">
            <Building2 className="me-1.5 h-4 w-4" />
            {isAr ? 'الفروع ونقاط البيع' : 'Branches & POS'}
          </TabsTrigger>
        </TabsList>

        {/* 1. Income Statement */}
        <TabsContent value="income_statement" className="space-y-4">
          {incomeStatement && (
            <>
              <Grid cols={1} smCols={2} lgCols={4} gap="md">
                <GridItem>
                  <KpiCard
                    title={isAr ? 'إجمالي الإيرادات' : 'Total Revenue'}
                    value={<FinancialAmount amount={incomeStatement.total_revenue} currency={currency} locale={locale} />}
                    icon={<TrendingUp className="h-5 w-5" />}
                  />
                </GridItem>
                <GridItem>
                  <KpiCard
                    title={isAr ? 'مجمل الربح' : 'Gross Profit'}
                    value={<FinancialAmount amount={incomeStatement.gross_profit} currency={currency} locale={locale} />}
                    icon={<BarChart3 className="h-5 w-5" />}
                  />
                </GridItem>
                <GridItem>
                  <KpiCard
                    title={isAr ? 'المصروفات التشغيلية' : 'Operating Expenses'}
                    value={<FinancialAmount amount={incomeStatement.total_operating_expenses} currency={currency} locale={locale} />}
                    icon={<FileText className="h-5 w-5" />}
                  />
                </GridItem>
                <GridItem>
                  <KpiCard
                    title={isAr ? 'صافي الربح / الخسارة' : 'Net Income'}
                    value={
                      <FinancialAmount
                        amount={incomeStatement.net_income}
                        currency={currency}
                        locale={locale}
                        highlightSign
                        className="font-bold"
                      />
                    }
                    icon={<Scale className="h-5 w-5" />}
                  />
                </GridItem>
              </Grid>

              <SectionCard title={isAr ? 'تفصيل قائمة الدخل (الأرباح والخسائر)' : 'Income Statement Breakdown'}>
                <div className="mx-auto max-w-5xl overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-edge-subtle bg-slate-50/70 text-start text-xs font-semibold text-ink-secondary dark:bg-slate-900/50">
                        <th className="w-28 px-3 py-2.5 text-start">{isAr ? 'الكود' : 'Code'}</th>
                        <th className="px-3 py-2.5 text-start">{isAr ? 'الحساب' : 'Account'}</th>
                        <th className="w-48 px-3 py-2.5 text-end">{isAr ? 'المبلغ' : 'Amount'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-edge-subtle/60">
                      <tr className="bg-surface-muted/50 font-semibold">
                        <td colSpan={3} className="px-3 py-2 text-start">{isAr ? 'الإيرادات' : 'Revenues'}</td>
                      </tr>
                      {incomeStatement.revenues.map((r) => (
                        <tr key={r.account_id} className="transition-colors odd:bg-slate-50/40 hover:bg-slate-50 dark:odd:bg-slate-900/20 dark:hover:bg-slate-800/40">
                          <td className="px-3 py-2.5 font-mono text-xs text-ink-muted">{r.code}</td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-ink-primary">{isAr ? r.name_ar : r.name_en}</span>
                              <span aria-hidden="true" className="hidden flex-1 border-b border-dotted border-slate-300/80 dark:border-slate-700 sm:block" />
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-end tabular-nums">
                            <FinancialAmount amount={r.amount ?? '0'} currency={currency} locale={locale} />
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-slate-50/70 font-semibold dark:bg-slate-900/40">
                        <td colSpan={2} className="px-3 py-2.5">{isAr ? 'إجمالي الإيرادات' : 'Total Revenue'}</td>
                        <td className="px-3 py-2.5 text-end tabular-nums">
                          <FinancialAmount amount={incomeStatement.total_revenue} currency={currency} locale={locale} />
                        </td>
                      </tr>

                      {incomeStatement.cogs_lines.length > 0 && (
                        <>
                          <tr className="bg-surface-muted/50 font-semibold">
                            <td colSpan={3} className="px-3 py-2 text-start">{isAr ? 'تكلفة البضاعة المباعة' : 'Cost of Goods Sold'}</td>
                          </tr>
                          {incomeStatement.cogs_lines.map((r) => (
                            <tr key={r.account_id} className="transition-colors odd:bg-slate-50/40 hover:bg-slate-50 dark:odd:bg-slate-900/20 dark:hover:bg-slate-800/40">
                              <td className="px-3 py-2.5 font-mono text-xs text-ink-muted">{r.code}</td>
                              <td className="px-3 py-2.5">
                                <div className="flex items-center gap-2">
                                  <span className="font-medium text-ink-primary">{isAr ? r.name_ar : r.name_en}</span>
                                  <span aria-hidden="true" className="hidden flex-1 border-b border-dotted border-slate-300/80 dark:border-slate-700 sm:block" />
                                </div>
                              </td>
                              <td className="px-3 py-2.5 text-end tabular-nums">
                                <FinancialAmount amount={r.amount ?? '0'} currency={currency} locale={locale} />
                              </td>
                            </tr>
                          ))}
                        </>
                      )}

                      <tr className="bg-surface-muted/50 font-semibold">
                        <td colSpan={3} className="px-3 py-2 text-start">{isAr ? 'المصروفات التشغيلية' : 'Operating Expenses'}</td>
                      </tr>
                      {incomeStatement.operating_expenses.map((r) => (
                        <tr key={r.account_id} className="transition-colors odd:bg-slate-50/40 hover:bg-slate-50 dark:odd:bg-slate-900/20 dark:hover:bg-slate-800/40">
                          <td className="px-3 py-2.5 font-mono text-xs text-ink-muted">{r.code}</td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-ink-primary">{isAr ? r.name_ar : r.name_en}</span>
                              <span aria-hidden="true" className="hidden flex-1 border-b border-dotted border-slate-300/80 dark:border-slate-700 sm:block" />
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-end tabular-nums">
                            <FinancialAmount amount={r.amount ?? '0'} currency={currency} locale={locale} />
                          </td>
                        </tr>
                      ))}
                      <tr className="border-t-2 border-brand-primary bg-brand-primary-soft/25 text-base font-bold">
                        <td colSpan={2} className="px-3 py-3">{isAr ? 'صافي الربح / الخسارة' : 'Net Income'}</td>
                        <td className="px-3 py-3 text-end tabular-nums">
                          <FinancialAmount amount={incomeStatement.net_income} currency={currency} locale={locale} highlightSign />
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </SectionCard>
            </>
          )}
        </TabsContent>

        {/* 2. Balance Sheet */}
        <TabsContent value="balance_sheet" className="space-y-4">
          {balanceSheet && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-brand border border-edge-subtle bg-surface-card px-4 py-3">
                <div className="text-sm font-medium">
                  {isAr
                    ? `المركز المالي كما في ${formatHumanDate(balanceSheet.as_of_date, appLocale)}`
                    : `Financial Position as of ${formatHumanDate(balanceSheet.as_of_date, appLocale)}`}
                </div>
                <Badge
                  data-testid="balance-sheet-status-badge"
                  variant={balanceSheet.is_balanced ? 'success' : 'danger'}
                >
                  {balanceSheet.is_balanced ? (
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {isAr ? 'الميزانية متوازنة 100% (الأصول = الالتزامات + حقوق الملكية)' : 'Balanced 100%'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      {isAr ? 'يوجد فرق توازن' : 'Out of Balance'}
                    </span>
                  )}
                </Badge>
              </div>

              <Grid cols={1} lgCols={2} gap="md">
                <GridItem>
                  <SectionCard title={isAr ? 'الأصول' : 'Assets'}>
                    <div className="space-y-2 text-sm">
                      {balanceSheet.assets.map((a) => (
                        <div key={a.account_id} className="flex items-center justify-between border-b border-edge-subtle/60 py-1.5">
                          <span>
                            <span className="me-2 font-mono text-xs text-ink-muted">{a.code}</span>
                            {isAr ? a.name_ar : a.name_en}
                          </span>
                          <FinancialAmount amount={a.balance ?? '0'} currency={currency} locale={locale} />
                        </div>
                      ))}
                      <div className="flex items-center justify-between pt-2 text-base font-bold">
                        <span>{isAr ? 'إجمالي الأصول' : 'Total Assets'}</span>
                        <FinancialAmount amount={balanceSheet.total_assets} currency={currency} locale={locale} />
                      </div>
                    </div>
                  </SectionCard>
                </GridItem>

                <GridItem>
                  <SectionCard title={isAr ? 'الالتزامات وحقوق الملكية' : 'Liabilities & Equity'}>
                    <div className="space-y-2 text-sm">
                      <p className="text-xs font-semibold text-ink-secondary">{isAr ? 'الالتزامات' : 'Liabilities'}</p>
                      {balanceSheet.liabilities.map((l) => (
                        <div key={l.account_id} className="flex items-center justify-between border-b border-edge-subtle/60 py-1.5">
                          <span>
                            <span className="me-2 font-mono text-xs text-ink-muted">{l.code}</span>
                            {isAr ? l.name_ar : l.name_en}
                          </span>
                          <FinancialAmount amount={l.balance ?? '0'} currency={currency} locale={locale} />
                        </div>
                      ))}
                      <div className="flex items-center justify-between py-1 font-semibold">
                        <span>{isAr ? 'إجمالي الالتزامات' : 'Total Liabilities'}</span>
                        <FinancialAmount amount={balanceSheet.total_liabilities} currency={currency} locale={locale} />
                      </div>

                      <p className="pt-3 text-xs font-semibold text-ink-secondary">{isAr ? 'حقوق الملكية' : 'Equity'}</p>
                      {balanceSheet.equity.map((eq) => (
                        <div key={eq.account_id} className="flex items-center justify-between border-b border-edge-subtle/60 py-1.5">
                          <span>
                            <span className="me-2 font-mono text-xs text-ink-muted">{eq.code}</span>
                            {isAr ? eq.name_ar : eq.name_en}
                          </span>
                          <FinancialAmount amount={eq.balance ?? '0'} currency={currency} locale={locale} />
                        </div>
                      ))}
                      <div className="flex items-center justify-between border-b border-edge-subtle/60 py-1.5 text-brand-primary font-medium">
                        <span>{isAr ? 'صافي ربح / خسارة الفترة المفتوحة' : 'Current Period Net Income'}</span>
                        <FinancialAmount amount={balanceSheet.current_period_net_income} currency={currency} locale={locale} highlightSign />
                      </div>
                      <div className="flex items-center justify-between pt-2 text-base font-bold">
                        <span>{isAr ? 'إجمالي الالتزامات وحقوق الملكية' : 'Total Liabilities & Equity'}</span>
                        <FinancialAmount amount={balanceSheet.total_liabilities_and_equity} currency={currency} locale={locale} />
                      </div>
                    </div>
                  </SectionCard>
                </GridItem>
              </Grid>
            </>
          )}
        </TabsContent>

        {/* 3. Cash Flow Statement */}
        <TabsContent value="cash_flow" className="space-y-4">
          {cashFlow && (
            <>
              <Grid cols={1} smCols={2} lgCols={4} gap="md">
                <GridItem>
                  <KpiCard
                    title={isAr ? 'الرصيد النقدي الافتتاحي' : 'Opening Cash'}
                    value={<FinancialAmount amount={cashFlow.opening_cash_balance} currency={currency} locale={locale} />}
                  />
                </GridItem>
                <GridItem>
                  <KpiCard
                    title={isAr ? 'صافي الأنشطة التشغيلية' : 'Operating Net'}
                    value={<FinancialAmount amount={cashFlow.operating.net} currency={currency} locale={locale} highlightSign />}
                  />
                </GridItem>
                <GridItem>
                  <KpiCard
                    title={isAr ? 'صافي الأنشطة التمويلية' : 'Financing Net'}
                    value={<FinancialAmount amount={cashFlow.financing.net} currency={currency} locale={locale} highlightSign />}
                  />
                </GridItem>
                <GridItem>
                  <KpiCard
                    title={isAr ? 'الرصيد النقدي الختامي' : 'Closing Cash'}
                    value={<FinancialAmount amount={cashFlow.closing_cash_balance} currency={currency} locale={locale} className="font-bold" />}
                  />
                </GridItem>
              </Grid>

              <SectionCard
                title={isAr ? 'مطابقة التدفقات النقدية' : 'Cash Flow Reconciliation'}
                headerAction={
                  <Badge variant={cashFlow.is_reconciled ? 'success' : 'danger'}>
                    {cashFlow.is_reconciled
                      ? isAr ? 'متطابقة مع دفتر الأستاذ' : 'Reconciled'
                      : isAr ? 'غير متطابقة' : 'Mismatch'}
                  </Badge>
                }
              >
                <div className="space-y-3 text-sm">
                  {(['operating', 'investing', 'financing'] as const).map((bucket) => (
                    <div key={bucket} className="rounded-brand border border-edge-subtle p-3">
                      <div className="mb-2 flex items-center justify-between font-semibold">
                        <span>
                          {bucket === 'operating'
                            ? isAr ? 'الأنشطة التشغيلية' : 'Operating Activities'
                            : bucket === 'investing'
                              ? isAr ? 'الأنشطة الاستثمارية' : 'Investing Activities'
                              : isAr ? 'الأنشطة التمويلية' : 'Financing Activities'}
                        </span>
                        <FinancialAmount amount={cashFlow[bucket].net} currency={currency} locale={locale} highlightSign />
                      </div>
                      {cashFlow[bucket].items.length === 0 ? (
                        <p className="text-xs text-ink-muted">{isAr ? 'لا توجد حركات نقدية في هذا القسم.' : 'No cash movements.'}</p>
                      ) : (
                        <div className="space-y-1">
                          {cashFlow[bucket].items.map((item) => (
                            <div key={item.source_type} className="flex items-center justify-between text-xs text-ink-secondary">
                              <span>{isAr ? item.label_ar : item.label_en}</span>
                              <FinancialAmount amount={item.amount} currency={currency} locale={locale} />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </SectionCard>
            </>
          )}
        </TabsContent>

        {/* 4. ZATCA VAT Return */}
        <TabsContent value="vat_return" className="space-y-4">
          {vatReturn && (
            <div data-testid="vat-return-panel" className="space-y-4">
              <Grid cols={1} smCols={3} gap="md">
                <GridItem>
                  <KpiCard
                    title={isAr ? 'إجمالي ضريبة المخرجات (المبيعات)' : 'Total Output VAT'}
                    value={<FinancialAmount amount={vatReturn.summary.total_output_vat} currency={currency} locale={locale} />}
                  />
                </GridItem>
                <GridItem>
                  <KpiCard
                    title={isAr ? 'إجمالي ضريبة المدخلات (المشتريات)' : 'Total Input VAT'}
                    value={<FinancialAmount amount={vatReturn.summary.total_input_vat} currency={currency} locale={locale} />}
                  />
                </GridItem>
                <GridItem>
                  <KpiCard
                    title={
                      vatReturn.summary.status === 'payable'
                        ? isAr ? 'صافي الضريبة المستحقة للسداد' : 'Net VAT Payable'
                        : vatReturn.summary.status === 'refundable'
                          ? isAr ? 'صافي الضريبة القابلة للاسترداد' : 'Net VAT Refundable'
                          : isAr ? 'صافي الضريبة المستحقة' : 'Net VAT Due'
                    }
                    value={
                      <FinancialAmount
                        amount={vatReturn.summary.net_vat_due}
                        currency={currency}
                        locale={locale}
                        className="font-bold"
                      />
                    }
                  />
                </GridItem>
              </Grid>

              <SectionCard
                title={isAr ? 'نموذج الإقرار الضريبي المعتمد لضريبة القيمة المضافة' : 'Certified VAT Return Boxes'}
                headerAction={
                  <Badge variant={vatReturn.summary.status === 'payable' ? 'warning' : 'success'}>
                    {vatReturn.summary.status === 'payable'
                      ? isAr ? 'مستحق السداد' : 'Payable'
                      : vatReturn.summary.status === 'refundable'
                        ? isAr ? 'قابل للاسترداد' : 'Refundable'
                        : isAr ? 'صفري' : 'Zero'}
                  </Badge>
                }
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-edge-subtle text-xs text-ink-secondary">
                        <th className="py-2 text-start">{isAr ? 'البند الضريبي' : 'VAT Box'}</th>
                        <th className="py-2 text-end">{isAr ? 'المبلغ الأساسي' : 'Taxable Base'}</th>
                        <th className="py-2 text-end">{isAr ? 'ضريبة القيمة المضافة' : 'VAT Amount'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-edge-subtle/60">
                      <tr>
                        <td className="py-2.5">{isAr ? 'المبيعات الخاضعة للنسبة الأساسية (فواتير + كاشير)' : 'Standard-Rated Sales (Invoices + POS)'}</td>
                        <td className="py-2.5 text-end"><FinancialAmount amount={vatReturn.sales.standard_rated.taxable_amount} currency={currency} locale={locale} /></td>
                        <td className="py-2.5 text-end"><FinancialAmount amount={vatReturn.sales.standard_rated.vat_amount} currency={currency} locale={locale} /></td>
                      </tr>
                      <tr>
                        <td className="py-2.5">{isAr ? 'الإشعارات الدائنة ومرتجعات الكاشير (تعديل)' : 'Credit Notes & POS Refunds'}</td>
                        <td className="py-2.5 text-end"><FinancialAmount amount={`-${vatReturn.sales.credit_notes_and_refunds.taxable_amount}`} currency={currency} locale={locale} /></td>
                        <td className="py-2.5 text-end"><FinancialAmount amount={`-${vatReturn.sales.credit_notes_and_refunds.vat_amount}`} currency={currency} locale={locale} /></td>
                      </tr>
                      <tr>
                        <td className="py-2.5">{isAr ? 'المبيعات الخاضعة لنسبة الصفر (0%)' : 'Zero-Rated Sales (0%)'}</td>
                        <td className="py-2.5 text-end"><FinancialAmount amount={vatReturn.sales.zero_rated.taxable_amount} currency={currency} locale={locale} /></td>
                        <td className="py-2.5 text-end"><FinancialAmount amount="0.0000" currency={currency} locale={locale} /></td>
                      </tr>
                      <tr>
                        <td className="py-2.5">{isAr ? 'المبيعات المعفاة من الضريبة' : 'Exempt Sales'}</td>
                        <td className="py-2.5 text-end"><FinancialAmount amount={vatReturn.sales.exempt.taxable_amount} currency={currency} locale={locale} /></td>
                        <td className="py-2.5 text-end"><FinancialAmount amount="0.0000" currency={currency} locale={locale} /></td>
                      </tr>
                      <tr className="bg-surface-muted/40 font-semibold">
                        <td className="py-2.5">{isAr ? 'إجمالي المبيعات وضريبة المخرجات' : 'Total Sales & Output VAT'}</td>
                        <td className="py-2.5 text-end"><FinancialAmount amount={vatReturn.sales.total_taxable_amount} currency={currency} locale={locale} /></td>
                        <td className="py-2.5 text-end"><FinancialAmount amount={vatReturn.sales.total_output_vat} currency={currency} locale={locale} /></td>
                      </tr>
                      <tr>
                        <td className="py-2.5">{isAr ? 'المشتريات والمصروفات الخاضعة للضريبة' : 'Standard-Rated Purchases & Expenses'}</td>
                        <td className="py-2.5 text-end"><FinancialAmount amount={vatReturn.purchases.standard_rated.taxable_amount} currency={currency} locale={locale} /></td>
                        <td className="py-2.5 text-end"><FinancialAmount amount={vatReturn.purchases.standard_rated.vat_amount} currency={currency} locale={locale} /></td>
                      </tr>
                      <tr className="bg-surface-muted/40 font-semibold">
                        <td className="py-2.5">{isAr ? 'إجمالي المشتريات وضريبة المدخلات' : 'Total Purchases & Input VAT'}</td>
                        <td className="py-2.5 text-end"><FinancialAmount amount={vatReturn.purchases.total_taxable_amount} currency={currency} locale={locale} /></td>
                        <td className="py-2.5 text-end"><FinancialAmount amount={vatReturn.purchases.total_input_vat} currency={currency} locale={locale} /></td>
                      </tr>
                      <tr className="border-t-2 border-brand-primary bg-brand-primary-soft/20 text-base font-bold">
                        <td colSpan={2} className="py-3">{isAr ? 'صافي ضريبة القيمة المضافة المستحقة' : 'Net VAT Due'}</td>
                        <td className="py-3 text-end">
                          <FinancialAmount amount={vatReturn.summary.net_vat_due} currency={currency} locale={locale} />
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </SectionCard>
            </div>
          )}
        </TabsContent>

        {/* 5. Branches & POS */}
        <TabsContent value="branches_pos" className="space-y-4">
          {branchesPos && (
            <>
              <SectionCard title={isAr ? 'مقارنة أداء الفروع' : 'Branch Performance'}>
                {branchesPos.branches.length === 0 ? (
                  <EmptyState title={isAr ? 'لا توجد فروع' : 'No branches found'} />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-edge-subtle text-xs text-ink-secondary">
                          <th className="py-2 text-start">{isAr ? 'الفرع' : 'Branch'}</th>
                          <th className="py-2 text-end">{isAr ? 'إيراد الفواتير' : 'Invoice Rev.'}</th>
                          <th className="py-2 text-end">{isAr ? 'إيراد الكاشير' : 'POS Rev.'}</th>
                          <th className="py-2 text-end">{isAr ? 'المصروفات' : 'Expenses'}</th>
                          <th className="py-2 text-end">{isAr ? 'صافي المساهمة' : 'Net Contribution'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-edge-subtle/60">
                        {branchesPos.branches.map((br) => (
                          <tr key={br.branch_id}>
                            <td className="py-2.5 font-medium">
                              {br.code} — {isAr ? br.name_ar : br.name_en}
                            </td>
                            <td className="py-2.5 text-end"><FinancialAmount amount={br.invoice_revenue} currency={currency} locale={locale} /></td>
                            <td className="py-2.5 text-end"><FinancialAmount amount={br.pos_revenue} currency={currency} locale={locale} /></td>
                            <td className="py-2.5 text-end"><FinancialAmount amount={br.expenses_total} currency={currency} locale={locale} /></td>
                            <td className="py-2.5 text-end font-semibold"><FinancialAmount amount={br.net_contribution} currency={currency} locale={locale} highlightSign /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </SectionCard>

              <SectionCard title={isAr ? 'ملخص ورديات نقاط البيع' : 'POS Shifts Summary'}>
                {branchesPos.pos_shifts.length === 0 ? (
                  <EmptyState title={isAr ? 'لا توجد ورديات في هذه الفترة' : 'No POS shifts in this period'} />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-edge-subtle text-xs text-ink-secondary">
                          <th className="py-2 text-start">{isAr ? 'الوردية' : 'Shift'}</th>
                          <th className="py-2 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                          <th className="py-2 text-end">{isAr ? 'صافي المبيعات' : 'Net Sales'}</th>
                          <th className="py-2 text-end">{isAr ? 'نقدي' : 'Cash'}</th>
                          <th className="py-2 text-end">{isAr ? 'مدى' : 'Mada'}</th>
                          <th className="py-2 text-end">{isAr ? 'فارق الصندوق' : 'Cash Diff'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-edge-subtle/60">
                        {branchesPos.pos_shifts.map((sh) => (
                          <tr key={sh.session_id}>
                            <td className="py-2 font-mono text-xs">{sh.session_number}</td>
                            <td className="py-2">
                              <Badge variant={sh.status === 'closed' ? 'success' : 'info'}>
                                {sh.status === 'closed'
                                  ? isAr
                                    ? 'مغلقة'
                                    : 'Closed'
                                  : isAr
                                    ? 'مفتوحة'
                                    : 'Open'}
                              </Badge>
                            </td>
                            <td className="py-2 text-end"><FinancialAmount amount={sh.net_sales} currency={currency} locale={locale} /></td>
                            <td className="py-2 text-end"><FinancialAmount amount={sh.cash_sales} currency={currency} locale={locale} /></td>
                            <td className="py-2 text-end"><FinancialAmount amount={sh.mada_sales} currency={currency} locale={locale} /></td>
                            <td className="py-2 text-end"><FinancialAmount amount={sh.cash_difference} currency={currency} locale={locale} highlightSign /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </SectionCard>
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
