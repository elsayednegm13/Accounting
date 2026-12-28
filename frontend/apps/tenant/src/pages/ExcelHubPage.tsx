import * as React from 'react';
import { formatLocalIsoDate } from '@accounting/shared';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileUp,
  Play,
  RefreshCw,
  Table2,
} from 'lucide-react';
import {
  Badge,
  Button,
  EmptyState,
  Grid,
  GridItem,
  Input,
  KpiCard,
  Label,
  PageHeader,
  SectionCard,
  StyledSelect,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  notify,
  useAccountingUi,
} from '@accounting/ui';
import { useTenantAuth } from '../context/TenantAuthContext';
import {
  tenantApi,
  type ExcelExportDataset,
  type ExcelImportDataset,
  type ExcelImportJobDto,
} from '../lib/api';

const IMPORT_DATASETS: Array<{ value: ExcelImportDataset; labelAr: string; labelEn: string }> = [
  { value: 'items', labelAr: 'الأصناف والمنتجات والخدمات', labelEn: 'Items & Services' },
  { value: 'contacts', labelAr: 'العملاء والموردون', labelEn: 'Customers & Suppliers' },
  { value: 'accounts', labelAr: 'شجرة الحسابات', labelEn: 'Chart of Accounts' },
];

const EXPORT_CARDS: Array<{ dataset: ExcelExportDataset; labelAr: string; labelEn: string; descAr: string; descEn: string }> = [
  { dataset: 'invoices', labelAr: 'الفواتير الضريبية', labelEn: 'Tax Invoices', descAr: 'الفواتير والإشعارات الدائنة خلال الفترة', descEn: 'Invoices & credit notes in range' },
  { dataset: 'expenses', labelAr: 'المصروفات التشغيلية', labelEn: 'Operating Expenses', descAr: 'المصروفات المباشرة وفواتير المصاريف', descEn: 'Direct expenses & operating bills' },
  { dataset: 'purchase_bills', labelAr: 'فواتير المشتريات المخزنية', labelEn: 'Inventory Purchase Bills', descAr: 'فواتير الموردين واستلام البضاعة وضريبة المدخلات', descEn: 'Inventory supplier bills & input tax' },
  { dataset: 'contacts', labelAr: 'العملاء والموردون', labelEn: 'Contacts Directory', descAr: 'الأرقام الضريبية وبيانات التواصل', descEn: 'Tax numbers & contact profiles' },
  { dataset: 'items', labelAr: 'كتالوج الأصناف والمخزون', labelEn: 'Items & Stock', descAr: 'الأسعار والتكاليف والأرصدة المخزنية', descEn: 'Prices, costs & stock levels' },
  { dataset: 'trial_balance', labelAr: 'ميزان المراجعة', labelEn: 'Trial Balance', descAr: 'الحركات والأرصدة المدينة والدائنة', descEn: 'Period debits, credits & balances' },
  { dataset: 'income_statement', labelAr: 'قائمة الدخل', labelEn: 'Income Statement', descAr: 'الإيرادات وتكلفة المبيعات وصافي الربح', descEn: 'Revenues, cost of sales & net income' },
  { dataset: 'balance_sheet', labelAr: 'الميزانية العمومية', labelEn: 'Balance Sheet', descAr: 'الأصول والالتزامات وحقوق الملكية', descEn: 'Assets, liabilities & equity' },
  { dataset: 'vat_return', labelAr: 'الإقرار الضريبي', labelEn: 'VAT Return', descAr: 'ضريبة المخرجات والمدخلات وصافي المستحق', descEn: 'Output/Input tax & net due' },
  { dataset: 'pos_shifts', labelAr: 'ورديات نقاط البيع', labelEn: 'POS Shifts', descAr: 'نقدي ومدى وفوارق الصندوق', descEn: 'Cash, Mada & drawer variance' },
];

function importStatusLabel(status: string, isAr: boolean): string {
  const map: Record<string, { ar: string; en: string }> = {
    previewed: { ar: 'تم الفحص المسبق', en: 'Previewed' },
    queued: { ar: 'قيد الانتظار', en: 'Queued' },
    processing: { ar: 'قيد المعالجة', en: 'Processing' },
    completed: { ar: 'مكتمل', en: 'Completed' },
    failed: { ar: 'تعذر التنفيذ', en: 'Failed' },
  };
  return map[status]?.[isAr ? 'ar' : 'en'] ?? status;
}

export function ExcelHubPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const { hasPermission, isReadOnly } = useTenantAuth();

  const canImport = hasPermission('excel.import') && !isReadOnly;
  const canExport = hasPermission('excel.export');

  const today = React.useMemo(() => formatLocalIsoDate(), []);
  const yearStart = React.useMemo(() => `${new Date().getFullYear()}-01-01`, []);

  const [dataset, setDataset] = React.useState<ExcelImportDataset>('items');
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [previewing, setPreviewing] = React.useState(false);
  const [committing, setCommitting] = React.useState(false);
  const [skipErrors, setSkipErrors] = React.useState(false);
  const [activeJob, setActiveJob] = React.useState<ExcelImportJobDto | null>(null);
  const [jobs, setJobs] = React.useState<ExcelImportJobDto[]>([]);

  const [fromDate, setFromDate] = React.useState(yearStart);
  const [toDate, setToDate] = React.useState(today);
  const [exportingKey, setExportingKey] = React.useState<string | null>(null);

  const loadJobs = React.useCallback(async () => {
    if (!hasPermission('excel.import')) return;
    try {
      const list = await tenantApi.listExcelImportJobs();
      setJobs(list);
    } catch {
      setJobs([]);
    }
  }, [hasPermission]);

  React.useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  const handleDownloadTemplate = async (): Promise<void> => {
    try {
      await tenantApi.downloadExcelTemplate(dataset, isAr ? 'ar' : 'en');
      notify.success(isAr ? 'تم تحميل قالب جدول بيانات إكسل الجاهز' : 'Excel template downloaded');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Download failed');
    }
  };

  const handlePreview = async (): Promise<void> => {
    if (!selectedFile) {
      notify.warning(isAr ? 'يرجى اختيار جدول بيانات إكسل أولاً' : 'Select a spreadsheet file first');
      return;
    }
    setPreviewing(true);
    try {
      const job = await tenantApi.previewExcelImport(dataset, selectedFile);
      setActiveJob(job);
      setSkipErrors(false);
      await loadJobs();
      notify.success(
        isAr
          ? `اكتمل الفحص المسبق: ${job.valid_rows} صف سليم و ${job.error_rows} صف بأخطاء`
          : `Pre-import check completed: ${job.valid_rows} valid, ${job.error_rows} errors`
      );
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Pre-import validation failed');
    } finally {
      setPreviewing(false);
    }
  };

  const handleCommit = async (): Promise<void> => {
    if (!activeJob) return;
    setCommitting(true);
    try {
      const res = await tenantApi.commitExcelImport(activeJob.id, { skip_errors: skipErrors });
      setActiveJob(res.job);
      await loadJobs();
      notify.success(
        res.queued
          ? isAr ? 'تمت جدولة الاستيراد في طابور المعالجة بالخلفية' : 'Import queued for background processing'
          : isAr
            ? `تم استيراد ${res.job.imported_rows} سجل بنجاح`
            : `Imported ${res.job.imported_rows} records successfully`
      );
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Commit failed');
    } finally {
      setCommitting(false);
    }
  };

  const handleExport = async (key: ExcelExportDataset): Promise<void> => {
    setExportingKey(key);
    try {
      await tenantApi.exportExcelDataset(key, {
        from_date: fromDate,
        to_date: toDate,
        as_of_date: toDate,
        locale: isAr ? 'ar' : 'en',
      });
      notify.success(isAr ? 'تم تصدير جدول بيانات إكسل بنجاح' : 'Spreadsheet exported successfully');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExportingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? 'استيراد وتصدير إكسل' : 'Excel Import & Export Hub'}
        subtitle={
          isAr
            ? 'استيراد الحسابات والأصناف والعملاء عبر الفحص المسبق للبيانات دون تعديلها قبل الاعتماد، وتصدير جداول منسّقة بالعربية.'
            : 'Validated spreadsheet imports for accounts, items & contacts, plus styled exports.'
        }
      />

      <Tabs defaultValue={canImport ? 'import' : 'export'}>
        <TabsList>
          {canImport && (
            <TabsTrigger value="import" data-testid="tab-excel-import">
              <FileUp className="me-1.5 h-4 w-4" />
              {isAr ? 'الاستيراد والفحص المسبق للبيانات' : 'Pre-Import Validation'}
            </TabsTrigger>
          )}
          {canExport && (
            <TabsTrigger value="export" data-testid="tab-excel-export">
              <FileSpreadsheet className="me-1.5 h-4 w-4" />
              {isAr ? 'تصدير جداول البيانات' : 'Export Spreadsheets'}
            </TabsTrigger>
          )}
        </TabsList>

        {/* Tab 1: Import Wizard */}
        {canImport && (
          <TabsContent value="import" className="space-y-4">
            <SectionCard title={isAr ? '1. اختيار نوع البيانات ورفع الملف للفحص المسبق' : '1. Select Dataset & Run Pre-Import Check'}>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-12 items-end">
                <div className="space-y-1.5 md:col-span-4">
                  <Label>{isAr ? 'مجموعة البيانات' : 'Target Dataset'}</Label>
                  <StyledSelect
                    aria-label={isAr ? 'مجموعة البيانات' : 'Target Dataset'}
                    value={dataset}
                    onChange={(e) => setDataset(e.target.value as ExcelImportDataset)}
                  >
                    {IMPORT_DATASETS.map((d) => (
                      <option key={d.value} value={d.value}>
                        {isAr ? d.labelAr : d.labelEn}
                      </option>
                    ))}
                  </StyledSelect>
                </div>

                <div className="space-y-1.5 md:col-span-4">
                  <Label>{isAr ? 'ملف جدول بيانات إكسل' : 'Spreadsheet File'}</Label>
                  <Input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    data-testid="excel-import-file-input"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                  />
                </div>

                <div className="flex flex-wrap gap-2 md:col-span-4">
                  <Button type="button" variant="outline" size="sm" onClick={() => void handleDownloadTemplate()}>
                    <Download className="h-4 w-4" />
                    <span>{isAr ? 'تحميل قالب فارغ' : 'Download Template'}</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    loading={previewing}
                    data-testid="excel-preview-btn"
                    onClick={() => void handlePreview()}
                  >
                    <Play className="h-4 w-4" />
                    <span>{isAr ? 'الفحص المسبق للبيانات' : 'Run Pre-Import Check'}</span>
                  </Button>
                </div>
              </div>
            </SectionCard>

            {activeJob && (
              <SectionCard
                title={
                  isAr
                    ? `نتيجة الفحص المسبق — ${activeJob.original_filename}`
                    : `Pre-Import Validation Result — ${activeJob.original_filename}`
                }
                headerAction={
                  <Badge
                    variant={
                      activeJob.status === 'completed'
                        ? 'success'
                        : activeJob.error_rows > 0
                          ? 'warning'
                          : 'info'
                    }
                  >
                    {importStatusLabel(activeJob.status, isAr)}
                  </Badge>
                }
              >
                <div data-testid="excel-preview-summary" className="space-y-4">
                  <Grid cols={1} smCols={3} gap="md">
                    <GridItem>
                      <KpiCard
                        title={isAr ? 'إجمالي الصفوف' : 'Total Rows'}
                        value={<span className="font-mono tabular-nums" data-testid="preview-total-rows">{activeJob.total_rows}</span>}
                      />
                    </GridItem>
                    <GridItem>
                      <KpiCard
                        title={isAr ? 'صفوف سليمة جاهزة' : 'Valid Rows'}
                        value={<span className="font-mono tabular-nums text-emerald-600" data-testid="preview-valid-rows">{activeJob.valid_rows}</span>}
                      />
                    </GridItem>
                    <GridItem>
                      <KpiCard
                        title={isAr ? 'صفوف تحتوي أخطاء' : 'Rows With Errors'}
                        value={<span className="font-mono tabular-nums text-red-600" data-testid="preview-error-rows">{activeJob.error_rows}</span>}
                      />
                    </GridItem>
                  </Grid>

                  {activeJob.row_errors.length > 0 && (
                    <div className="rounded-brand border border-red-200 bg-red-50/40 p-3 dark:border-red-900/40 dark:bg-red-950/20">
                      <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-red-700 dark:text-red-400">
                        <AlertTriangle className="h-4 w-4" />
                        <span>{isAr ? 'تفاصيل أخطاء الصفوف (لم يُحفظ أي سجل في قاعدة البيانات بعد)' : 'Row Validation Errors (No records inserted yet)'}</span>
                      </div>
                      <div className="max-h-56 overflow-y-auto">
                        <table className="w-full text-xs" data-testid="excel-row-errors-table">
                          <thead>
                            <tr className="border-b border-red-200 text-start">
                              <th className="py-1.5 text-start">{isAr ? 'الصف' : 'Row'}</th>
                              <th className="py-1.5 text-start">{isAr ? 'العمود' : 'Column'}</th>
                              <th className="py-1.5 text-start">{isAr ? 'الخطأ' : 'Error Message'}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-red-200/50">
                            {activeJob.row_errors.map((err, idx) => (
                              <tr key={`${err.row}-${err.column}-${idx}`}>
                                <td className="py-1.5 font-mono tabular-nums">#{err.row}</td>
                                <td className="py-1.5 font-mono">{err.column}</td>
                                <td className="py-1.5">{isAr ? err.message_ar : err.message_en}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {activeJob.status === 'previewed' && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-brand border border-edge-subtle bg-surface-muted/40 p-3">
                      {activeJob.error_rows > 0 ? (
                        <div className="flex items-center gap-2.5 text-xs font-medium">
                          <Switch
                            size="sm"
                            checked={skipErrors}
                            data-testid="excel-skip-errors-checkbox"
                            aria-label={
                              isAr
                                ? 'تخطي الصفوف غير الصالحة واعتماد الصفوف السليمة فقط'
                                : 'Skip invalid rows and import valid rows only'
                            }
                            onCheckedChange={setSkipErrors}
                          />
                          <span>
                            {isAr
                              ? `تخطي الصفوف غير الصالحة (${activeJob.error_rows}) واعتماد الصفوف السليمة (${activeJob.valid_rows}) فقط`
                              : `Skip ${activeJob.error_rows} invalid rows and import ${activeJob.valid_rows} valid rows`}
                          </span>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="h-4 w-4" />
                          {isAr ? 'جميع الصفوف سليمة 100% وجاهزة للاعتماد' : 'All rows passed validation!'}
                        </span>
                      )}

                      <Button
                        type="button"
                        loading={committing}
                        disabled={activeJob.valid_rows === 0 || (activeJob.error_rows > 0 && !skipErrors)}
                        data-testid="excel-commit-btn"
                        onClick={() => void handleCommit()}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{isAr ? 'تأكيد واعتماد الاستيراد' : 'Commit Import'}</span>
                      </Button>
                    </div>
                  )}
                </div>
              </SectionCard>
            )}

            <SectionCard
              title={isAr ? 'سجل عمليات الاستيراد السابقة' : 'Import History'}
              headerAction={
                <Button type="button" variant="ghost" size="sm" onClick={() => void loadJobs()}>
                  <RefreshCw className="h-4 w-4" />
                </Button>
              }
            >
              {jobs.length === 0 ? (
                <EmptyState title={isAr ? 'لا توجد عمليات استيراد سابقة' : 'No import jobs yet'} />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-edge-subtle text-xs text-ink-secondary">
                        <th className="py-2 text-start">{isAr ? 'الملف' : 'File'}</th>
                        <th className="py-2 text-start">{isAr ? 'البيانات' : 'Dataset'}</th>
                        <th className="py-2 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                        <th className="py-2 text-end">{isAr ? 'تم استيراده' : 'Imported'}</th>
                        <th className="py-2 text-end">{isAr ? 'متخطى' : 'Skipped'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-edge-subtle/60">
                      {jobs.map((j) => (
                        <tr key={j.id}>
                          <td className="py-2 font-medium">{j.original_filename}</td>
                          <td className="py-2 font-mono text-xs">{j.dataset}</td>
                          <td className="py-2"><Badge variant={j.status === 'completed' ? 'success' : 'info'}>{importStatusLabel(j.status, isAr)}</Badge></td>
                          <td className="py-2 text-end font-mono tabular-nums">{j.imported_rows}</td>
                          <td className="py-2 text-end font-mono tabular-nums">{j.skipped_rows}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </SectionCard>
          </TabsContent>
        )}

        {/* Tab 2: Export Hub */}
        {canExport && (
          <TabsContent value="export" className="space-y-4">
            <SectionCard title={isAr ? 'نطاق التصدير' : 'Export Date Range'}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 max-w-xl">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'من تاريخ' : 'From Date'}</Label>
                  <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} dir="ltr" />
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'إلى تاريخ' : 'To Date'}</Label>
                  <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} dir="ltr" />
                </div>
              </div>
            </SectionCard>

            <Grid cols={1} smCols={2} lgCols={3} gap="md">
              {EXPORT_CARDS.map((card) => (
                <GridItem key={card.dataset}>
                  <div className="flex h-full flex-col justify-between rounded-brand border border-edge-subtle bg-surface-card p-4 shadow-xs">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 font-semibold text-ink-primary">
                        <Table2 className="h-4 w-4 text-brand-primary" />
                        <span>{isAr ? card.labelAr : card.labelEn}</span>
                      </div>
                      <p className="text-xs text-ink-secondary">{isAr ? card.descAr : card.descEn}</p>
                    </div>
                    <div className="mt-4">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="w-full"
                        loading={exportingKey === card.dataset}
                        onClick={() => void handleExport(card.dataset)}
                      >
                        <Download className="h-4 w-4" />
                        <span>{isAr ? 'تصدير جدول إكسل' : 'Export Spreadsheet'}</span>
                      </Button>
                    </div>
                  </div>
                </GridItem>
              ))}
            </Grid>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
