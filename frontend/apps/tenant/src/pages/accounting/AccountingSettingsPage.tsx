import * as React from 'react';
import { CalendarDays, Lock, Percent, Plus, Unlock } from 'lucide-react';
import {
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  PageHeader,
  SectionCard,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  notify,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import { useTenantAuth } from '../../context/TenantAuthContext';
import {
  tenantApi,
  type AccountDto,
  type AccountingPeriodDto,
  type FiscalYearDto,
  type TaxRateDto,
} from '../../lib/api';

export function AccountingSettingsPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const { hasPermission, isReadOnly } = useTenantAuth();
  const isAr = direction === 'rtl';

  const canManageCoa = hasPermission('accounting.coa.manage') && !isReadOnly;
  const canLockPeriods = hasPermission('accounting.periods.lock') && !isReadOnly;

  const [taxRates, setTaxRates] = React.useState<TaxRateDto[]>([]);
  const [fiscalYears, setFiscalYears] = React.useState<FiscalYearDto[]>([]);
  const [accounts, setAccounts] = React.useState<AccountDto[]>([]);
  const [loading, setLoading] = React.useState(true);

  // Add Tax Rate Dialog
  const [taxOpen, setTaxOpen] = React.useState(false);
  const [taxCode, setTaxCode] = React.useState('');
  const [taxNameAr, setTaxNameAr] = React.useState('');
  const [taxNameEn, setTaxNameEn] = React.useState('');
  const [taxRateVal, setTaxRateVal] = React.useState('15');
  const [taxCategory, setTaxCategory] = React.useState<TaxRateDto['category']>('standard');
  const [zatcaCode, setZatcaCode] = React.useState<TaxRateDto['zatca_code']>('S');
  const [outputAccId, setOutputAccId] = React.useState('');
  const [inputAccId, setInputAccId] = React.useState('');
  const [savingTax, setSavingTax] = React.useState(false);

  // Period Lock ConfirmDialog
  const [confirmPeriod, setConfirmPeriod] = React.useState<AccountingPeriodDto | null>(null);
  const [togglingPeriod, setTogglingPeriod] = React.useState(false);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, pRes, aRes] = await Promise.all([
        tenantApi.listTaxRates(),
        tenantApi.listAccountingPeriods(),
        tenantApi.listAccounts({ postable_only: true }),
      ]);
      setTaxRates(tRes.tax_rates);
      setFiscalYears(pRes.fiscal_years);
      setAccounts(aRes.accounts);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر التحميل' : 'Load failed');
    } finally {
      setLoading(false);
    }
  }, [isAr]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveTax = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSavingTax(true);
    try {
      await tenantApi.createTaxRate({
        code: taxCode.trim().toUpperCase(),
        name_ar: taxNameAr.trim(),
        name_en: taxNameEn.trim(),
        rate: taxRateVal.trim(),
        category: taxCategory,
        zatca_code: zatcaCode,
        scope: 'both',
        output_account_id: outputAccId || null,
        input_account_id: inputAccId || null,
      });
      notify.success(isAr ? 'تمت إضافة نسبة الضريبة بنجاح' : 'Tax rate created');
      setTaxOpen(false);
      setTaxCode('');
      setTaxNameAr('');
      setTaxNameEn('');
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر حفظ الضريبة' : 'Save failed');
    } finally {
      setSavingTax(false);
    }
  };

  const handleConfirmPeriodToggle = async (): Promise<void> => {
    if (!confirmPeriod) return;
    setTogglingPeriod(true);
    try {
      if (confirmPeriod.status === 'open') {
        await tenantApi.lockAccountingPeriod(confirmPeriod.id);
        notify.success(
          isAr
            ? `تم إقفال الفترة (${confirmPeriod.name_ar}) بنجاح`
            : `Period (${confirmPeriod.name_en}) locked`
        );
      } else {
        await tenantApi.unlockAccountingPeriod(confirmPeriod.id);
        notify.success(
          isAr
            ? `تمت إعادة فتح الفترة (${confirmPeriod.name_ar})`
            : `Period (${confirmPeriod.name_en}) reopened`
        );
      }
      setConfirmPeriod(null);
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تحديث الفترة' : 'Action failed');
    } finally {
      setTogglingPeriod(false);
    }
  };

  const taxColumns: Array<DataTableColumn<TaxRateDto>> = [
    {
      key: 'code',
      header: isAr ? 'الرمز' : 'Code',
      sortable: true,
      cell: (r) => (
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-xs font-bold">{r.code}</span>
          {r.is_default && <Badge variant="success">{isAr ? 'افتراضي' : 'Default'}</Badge>}
        </div>
      ),
    },
    {
      key: 'name_ar',
      header: isAr ? 'الوصف الضريبي' : 'Tax Name',
      cell: (r) => (isAr ? r.name_ar : r.name_en),
    },
    {
      key: 'rate',
      header: isAr ? 'النسبة' : 'Rate',
      numeric: true,
      cell: (r) => <span className="font-semibold tabular-nums">{Number(r.rate).toFixed(2)}%</span>,
    },
    {
      key: 'zatca_code',
      header: isAr ? 'التصنيف الضريبي' : 'Tax Category Code',
      cell: (r) => <Badge variant="info">{r.zatca_code}</Badge>,
    },
    {
      key: 'accounts',
      header: isAr ? 'حسابات الربط (مخرجات / مدخلات)' : 'Output / Input Accounts',
      cell: (r) => (
        <span className="text-xs text-ink-secondary tabular-nums">
          {r.output_account?.code ?? '—'} / {r.input_account?.code ?? '—'}
        </span>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={isAr ? 'الضرائب الخليجية وإقفال الفترات' : 'GCC Tax Rates & Period Locks'}
        subtitle={
          isAr
            ? 'إعداد نسب ضريبة القيمة المضافة المعتمدة والتحكم بإقفال الشهور والسنوات المالية'
            : 'Configure certified tax rates and lock/unlock fiscal accounting periods'
        }
      />

      <Tabs defaultValue="taxes">
        <TabsList>
          <TabsTrigger value="taxes">
            <Percent className="me-1.5 h-4 w-4" />
            <span>{isAr ? 'نسب ضريبة القيمة المضافة' : 'GCC Tax Rates'}</span>
          </TabsTrigger>
          <TabsTrigger value="periods">
            <CalendarDays className="me-1.5 h-4 w-4" />
            <span>{isAr ? 'السنوات وإقفال الفترات' : 'Fiscal Years & Period Locking'}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="taxes" className="flex flex-col gap-4">
          {canManageCoa && (
            <div className="flex justify-end">
              <Button onClick={() => setTaxOpen(true)}>
                <Plus className="h-4 w-4" />
                <span>{isAr ? 'إضافة نسبة ضريبة' : 'Add Tax Rate'}</span>
              </Button>
            </div>
          )}

          <DataTable
            columns={taxColumns}
            data={taxRates}
            getRowKey={(r) => r.id}
            loading={loading}
            searchable={false}
            emptyTitle={isAr ? 'لا توجد نسب ضريبة' : 'No tax rates'}
          />
        </TabsContent>

        <TabsContent value="periods" className="flex flex-col gap-4">
          {fiscalYears.map((fy) => (
            <SectionCard
              key={fy.id}
              title={`${fy.name} (${fy.start_date} → ${fy.end_date})`}
              description={
                isAr
                  ? 'عند إقفال أي شهر يُمنع ترحيل أو تعديل أي قيد أو فاتورة بتاريخ يقع داخله لحماية الإقفالات المالية'
                  : 'Locking a period blocks posting any entry or invoice within that date range'
              }
              headerAction={
                <Badge variant={fy.status === 'open' ? 'success' : 'danger'}>
                  {fy.status === 'open' ? (isAr ? 'سنة مفتوحة' : 'Open Year') : isAr ? 'مقفلة' : 'Closed'}
                </Badge>
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {fy.periods.map((period) => (
                  <div
                    key={period.id}
                    className="flex items-center justify-between gap-2 rounded-brand border border-edge-subtle bg-surface-muted/30 p-3 text-start"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink-primary">
                        {isAr ? period.name_ar : period.name_en}
                      </p>
                      <p className="text-[11px] text-ink-muted tabular-nums">
                        {period.start_date} → {period.end_date} • {period.journal_entries_count ?? 0}{' '}
                        {isAr ? 'قيد' : 'entries'}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Badge variant={period.status === 'open' ? 'success' : 'warning'}>
                        {period.status === 'open'
                          ? isAr
                            ? 'مفتوحة'
                            : 'Open'
                          : isAr
                            ? 'مقفلة'
                            : 'Locked'}
                      </Badge>
                      {canLockPeriods && (
                        <Button
                          size="icon"
                          variant="outline"
                          onClick={() => setConfirmPeriod(period)}
                          aria-label={period.status === 'open' ? 'Lock period' : 'Unlock period'}
                        >
                          {period.status === 'open' ? (
                            <Lock className="h-3.5 w-3.5" />
                          ) : (
                            <Unlock className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>
          ))}
        </TabsContent>
      </Tabs>

      {/* Add Tax Rate Dialog */}
      <Dialog open={taxOpen} onOpenChange={setTaxOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>{isAr ? 'إضافة نسبة ضريبة جديدة' : 'Add GCC / ZATCA Tax Rate'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveTax} className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="tx-code" required>
                  {isAr ? 'الرمز' : 'Code'}
                </Label>
                <Input id="tx-code" dir="ltr" placeholder="VAT10" value={taxCode} onChange={(e) => setTaxCode(e.target.value)} required />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="tx-rate" required>
                  {isAr ? 'النسبة (%)' : 'Rate (%)'}
                </Label>
                <Input id="tx-rate" type="number" step="0.01" min="0" max="100" dir="ltr" className="tabular-nums" value={taxRateVal} onChange={(e) => setTaxRateVal(e.target.value)} required />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="tx-ar" required>
                  {isAr ? 'الاسم (عربي)' : 'Name (Arabic)'}
                </Label>
                <Input id="tx-ar" value={taxNameAr} onChange={(e) => setTaxNameAr(e.target.value)} required />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="tx-en" required>
                  {isAr ? 'الاسم (إنجليزي)' : 'Name (English)'}
                </Label>
                <Input id="tx-en" dir="ltr" value={taxNameEn} onChange={(e) => setTaxNameEn(e.target.value)} required />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="tx-cat">{isAr ? 'الفئة الضريبية' : 'Category'}</Label>
                <select
                  id="tx-cat"
                  value={taxCategory}
                  onChange={(e) => setTaxCategory(e.target.value as TaxRateDto['category'])}
                  className="h-10 rounded-brand border border-edge-strong bg-surface-card px-3 text-sm"
                >
                  <option value="standard">{isAr ? 'خاضع للنسبة القياسية' : 'Standard'}</option>
                  <option value="zero_rated">{isAr ? 'خاضع للنسبة الصفرية' : 'Zero Rated'}</option>
                  <option value="exempt">{isAr ? 'معفى من الضريبة' : 'Exempt'}</option>
                  <option value="out_of_scope">{isAr ? 'خارج نطاق الضريبة' : 'Out of Scope'}</option>
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="tx-zatca">{isAr ? 'رمز التصنيف الضريبي' : 'Tax Category Code'}</Label>
                <select
                  id="tx-zatca"
                  value={zatcaCode}
                  onChange={(e) => setZatcaCode(e.target.value as TaxRateDto['zatca_code'])}
                  className="h-10 rounded-brand border border-edge-strong bg-surface-card px-3 text-sm"
                >
                  <option value="S">{isAr ? 'S — قياسي' : 'S — Standard'}</option>
                  <option value="Z">{isAr ? 'Z — نسبة صفرية' : 'Z — Zero-Rated'}</option>
                  <option value="E">{isAr ? 'E — معفى' : 'E — Exempt'}</option>
                  <option value="O">{isAr ? 'O — خارج النطاق' : 'O — Out of Scope'}</option>
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="tx-out">{isAr ? 'حساب ضريبة المخرجات' : 'Output VAT Account'}</Label>
                <select
                  id="tx-out"
                  value={outputAccId}
                  onChange={(e) => setOutputAccId(e.target.value)}
                  className="h-10 rounded-brand border border-edge-strong bg-surface-card px-3 text-sm"
                >
                  <option value="">—</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {isAr ? a.name_ar : a.name_en}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="tx-in">{isAr ? 'حساب ضريبة المدخلات' : 'Input VAT Account'}</Label>
                <select
                  id="tx-in"
                  value={inputAccId}
                  onChange={(e) => setInputAccId(e.target.value)}
                  className="h-10 rounded-brand border border-edge-strong bg-surface-card px-3 text-sm"
                >
                  <option value="">—</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {isAr ? a.name_ar : a.name_en}
                    </option>
                  ))}
                </select>
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTaxOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" loading={savingTax}>
                {isAr ? 'حفظ الضريبة' : 'Save Tax Rate'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Lock / Unlock Period ConfirmDialog */}
      <ConfirmDialog
        open={confirmPeriod !== null}
        onOpenChange={(o) => !o && setConfirmPeriod(null)}
        title={
          confirmPeriod?.status === 'open'
            ? isAr
              ? `إقفال الفترة المحاسبية (${confirmPeriod.name_ar})`
              : `Lock Accounting Period (${confirmPeriod.name_en})`
            : isAr
              ? `إعادة فتح الفترة (${confirmPeriod?.name_ar ?? ''})`
              : `Reopen Accounting Period (${confirmPeriod?.name_en ?? ''})`
        }
        description={
          confirmPeriod?.status === 'open'
            ? isAr
              ? 'سيُمنع ترحيل أو عكس أي قيد محاسبي بتاريخ يقع ضمن هذه الفترة على مستوى قاعدة البيانات.'
              : 'Posting or reversing any journal entry within this date range will be blocked.'
            : isAr
              ? 'سيُعاد السماح بالترحيل ضمن هذه الفترة المحاسبية وسيتم تسجيل الحدث في سجل التدقيق.'
              : 'Posting within this period will be re-enabled and logged in the immutable audit trail.'
        }
        confirmLabel={
          confirmPeriod?.status === 'open'
            ? isAr
              ? 'تأكيد الإقفال'
              : 'Lock Period'
            : isAr
              ? 'تأكيد إعادة الفتح'
              : 'Unlock Period'
        }
        cancelLabel={isAr ? 'إلغاء' : 'Cancel'}
        destructive={confirmPeriod?.status === 'open'}
        loading={togglingPeriod}
        onConfirm={handleConfirmPeriodToggle}
      />
    </div>
  );
}
