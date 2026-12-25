import * as React from 'react';
import {
  Building2,
  CheckCircle2,
  Download,
  Eye,
  Handshake,
  Landmark,
  Paperclip,
  Plus,
  Receipt,
} from 'lucide-react';
import { calculateDocumentTotals } from '@accounting/shared';
import {
  Badge,
  Button,
  DataTable,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  FinancialAmount,
  Input,
  Label,
  PageHeader,
  SectionCard,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  cn,
  notify,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import { DocumentChatter } from '../../components/DocumentChatter';
import { useTenantAuth } from '../../context/TenantAuthContext';
import {
  asGccCurrency,
  downloadSignedFile,
  tenantApi,
  type AccountDto,
  type CompanyPartnerDto,
  type ContactDto,
  type ExpenseDto,
  type TenantFileDto,
  type TreasuryAccountDto,
} from '../../lib/api';

interface ExpenseDraftLine {
  account_id: string;
  description: string;
  unit_price: string;
  tax_rate: string;
}

export function ExpensesPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const locale = isAr ? 'ar-SA' : 'en-US';
  const { bootstrap, hasPermission, hasFeature, isReadOnly } = useTenantAuth();
  const currency = asGccCurrency(bootstrap?.tenant.currency);

  const canManage = hasPermission('operations.expenses.manage') && !isReadOnly;
  const canPost = hasPermission('operations.expenses.post') && !isReadOnly;
  const canUpload = hasPermission('files.upload') && !isReadOnly;

  const [expenses, setExpenses] = React.useState<ExpenseDto[]>([]);
  const [suppliers, setSuppliers] = React.useState<ContactDto[]>([]);
  const [accounts, setAccounts] = React.useState<AccountDto[]>([]);
  const [treasuries, setTreasuries] = React.useState<TreasuryAccountDto[]>([]);
  const [partners, setPartners] = React.useState<CompanyPartnerDto[]>([]);
  const [loading, setLoading] = React.useState(true);

  // Create Dialog
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [expenseType, setExpenseType] = React.useState<'direct_expense' | 'supplier_bill'>('direct_expense');
  const [paymentSource, setPaymentSource] = React.useState<'payable' | 'treasury' | 'partner'>('treasury');
  const [contactId, setContactId] = React.useState('');
  const [treasuryId, setTreasuryId] = React.useState('');
  const [partnerId, setPartnerId] = React.useState('');
  const [vendorInvNo, setVendorInvNo] = React.useState('');
  const [expenseDate, setExpenseDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = React.useState('');
  const [receiptFile, setReceiptFile] = React.useState<TenantFileDto | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [lines, setLines] = React.useState<ExpenseDraftLine[]>([
    { account_id: '', description: '', unit_price: '0', tax_rate: '15' },
  ]);
  const [saving, setSaving] = React.useState(false);

  // Detail Sheet
  const [activeExpense, setActiveExpense] = React.useState<ExpenseDto | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [expRes, suppRes] = await Promise.all([
        tenantApi.listExpenses(),
        tenantApi.listContacts({ type: 'supplier' }),
      ]);
      setExpenses(expRes.expenses);
      setSuppliers(suppRes.contacts);

      if (hasPermission('accounting.view') && hasFeature('accounting_core')) {
        const [accRes, trRes, partRes] = await Promise.all([
          tenantApi.listAccounts({ postable_only: true }).catch(() => ({ accounts: [] })),
          tenantApi.listTreasuries().catch(() => ({ treasuries: [] })),
          tenantApi.listPartners().catch(() => ({ partners: [] })),
        ]);
        const expAccounts = accRes.accounts.filter((a) => a.type === 'expense' || a.type === 'asset');
        setAccounts(expAccounts);
        setTreasuries(trRes.treasuries);
        setPartners(partRes.partners);
        if (expAccounts[0]) {
          setLines((prev) => prev.map((l) => (l.account_id ? l : { ...l, account_id: expAccounts[0]!.id })));
        }
        if (trRes.treasuries[0]) {
          setTreasuryId((prev) => prev || trRes.treasuries[0]!.id);
        }
        if (partRes.partners[0]) {
          setPartnerId((prev) => prev || partRes.partners[0]!.id);
        }
      }
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to load expenses');
    } finally {
      setLoading(false);
    }
  }, [hasFeature, hasPermission]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const liveTotals = React.useMemo(
    () =>
      calculateDocumentTotals(
        lines.map((l) => ({
          quantity: '1',
          unitPrice: l.unit_price || '0',
          discountType: 'none',
          discountValue: '0',
          taxRate: l.tax_rate || '0',
        }))
      ),
    [lines]
  );

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await tenantApi.uploadFile(file, 'document');
      setReceiptFile(res.file);
      notify.success(isAr ? 'تم رفع إيصال المصروف بأمان' : 'Receipt uploaded securely');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Receipt upload failed');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSave = async (postImmediately: boolean): Promise<void> => {
    const validLines = lines.filter((l) => l.account_id && l.description.trim() !== '' && Number(l.unit_price) > 0);
    if (validLines.length === 0) {
      notify.warning(isAr ? 'أكمل بيانات بند مصروف واحد على الأقل' : 'Complete at least one expense line');
      return;
    }

    setSaving(true);
    try {
      const res = await tenantApi.createExpense({
        contact_id: contactId || null,
        expense_type: expenseType,
        vendor_invoice_number: vendorInvNo.trim() || undefined,
        expense_date: expenseDate,
        payment_source: paymentSource,
        treasury_account_id: paymentSource === 'treasury' ? treasuryId : null,
        company_partner_id: paymentSource === 'partner' ? partnerId : null,
        receipt_file_id: receiptFile?.id ?? null,
        notes: notes.trim() || undefined,
        post_immediately: postImmediately,
        lines: validLines.map((l) => ({
          account_id: l.account_id,
          description: l.description.trim(),
          quantity: '1',
          unit_price: l.unit_price,
          tax_rate: l.tax_rate,
        })),
      });
      notify.success(
        postImmediately
          ? isAr ? `تم ترحيل المصروف (${res.expense.expense_number}) تلقائياً` : `Expense ${res.expense.expense_number} posted`
          : isAr ? 'تم حفظ مسودة المصروف' : 'Expense draft saved'
      );
      setDialogOpen(false);
      setReceiptFile(null);
      setNotes('');
      setVendorInvNo('');
      setLines([{ account_id: accounts[0]?.id ?? '', description: '', unit_price: '0', tax_rate: '15' }]);
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to save expense');
    } finally {
      setSaving(false);
    }
  };

  const openDetail = async (exp: ExpenseDto): Promise<void> => {
    try {
      const res = await tenantApi.getExpense(exp.id);
      setActiveExpense(res.expense);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to load expense');
    }
  };

  const sourceLabel = (src: ExpenseDto['payment_source']): string => {
    if (src === 'partner') return isAr ? 'من جيب الشريك' : 'Partner Pocket';
    if (src === 'treasury') return isAr ? 'الخزينة / البنك' : 'Treasury';
    return isAr ? 'آجل للمورد' : 'Supplier Payable';
  };

  const columns: DataTableColumn<ExpenseDto>[] = [
    {
      key: 'number',
      header: isAr ? 'الرقم' : 'Expense #',
      accessor: (r) => r.expense_number,
      cell: (r) => <span className="font-mono text-xs font-semibold text-ink-primary">{r.expense_number}</span>,
    },
    {
      key: 'source',
      header: isAr ? 'مصدر السداد' : 'Payment Source',
      cell: (r) => (
        <Badge variant={r.payment_source === 'partner' ? 'warning' : r.payment_source === 'treasury' ? 'success' : 'info'}>
          {sourceLabel(r.payment_source)}
        </Badge>
      ),
    },
    {
      key: 'party',
      header: isAr ? 'المورد / الجهة' : 'Party',
      cell: (r) => {
        if (r.payment_source === 'partner' && r.partner) return isAr ? r.partner.name_ar : r.partner.name_en;
        if (r.contact) return isAr ? r.contact.name_ar : r.contact.name_en;
        if (r.treasury_account) return isAr ? r.treasury_account.name_ar : r.treasury_account.name_en;
        return '—';
      },
    },
    {
      key: 'date',
      header: isAr ? 'التاريخ' : 'Date',
      cell: (r) => <span className="text-xs tabular-nums">{r.expense_date}</span>,
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (r) => (
        <Badge variant={r.status === 'paid' ? 'success' : r.status === 'posted' ? 'info' : 'default'}>
          {r.status}
        </Badge>
      ),
    },
    {
      key: 'total',
      header: isAr ? 'الإجمالي' : 'Total',
      numeric: true,
      cell: (r) => <FinancialAmount amount={r.total} currency={asGccCurrency(r.currency)} locale={locale} />,
    },
    {
      key: 'actions',
      header: isAr ? 'عرض' : 'Inspect',
      numeric: true,
      cell: (r) => (
        <Button size="sm" variant="outline" onClick={() => void openDetail(r)}>
          <Eye className="h-3.5 w-3.5" />
          <span>{isAr ? 'تفاصيل' : 'Inspect'}</span>
        </Button>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={isAr ? 'المصروفات وفواتير الموردين' : 'Expenses & Supplier Bills'}
        subtitle={
          isAr
            ? 'سجّل مصروفاتك بالآجل أو من الخزينة أو مباشرة من جيب الشريك (جاري الشريك) مع إرفاق الإيصالات بخصوصية كاملة.'
            : 'Record expenses as supplier payables, direct treasury payments, or partner-pocket current account credits with private receipt storage.'
        }
        actions={
          canManage ? (
            <Button size="sm" data-testid="new-expense-btn" onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4" />
              <span>{isAr ? 'تسجيل مصروف / فاتورة مورد' : 'Record Expense'}</span>
            </Button>
          ) : undefined
        }
      />

      <SectionCard title={isAr ? 'سجل المصروفات والمشتريات' : 'Expenses & Bills'}>
        {expenses.length === 0 && !loading ? (
          <EmptyState
            icon={<Receipt className="h-8 w-8" />}
            title={isAr ? 'لا توجد مصروفات مسجلة بعد' : 'No expenses yet'}
            description={isAr ? 'سجل أول مصروف أو فاتورة مورد.' : 'Record your first expense or supplier bill.'}
          />
        ) : (
          <DataTable data={expenses} columns={columns} getRowKey={(r) => r.id} loading={loading} />
        )}
      </SectionCard>

      {/* Create Expense Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{isAr ? 'تسجيل مصروف أو فاتورة مورد' : 'Record Expense / Supplier Bill'}</DialogTitle>
            <DialogDescription>
              {isAr ? 'اختر مصدر السداد بدقة ليتم توجيه القيد المحاسبي آلياً.' : 'Choose payment source for automated GL routing.'}
            </DialogDescription>
          </DialogHeader>
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
              {/* 3-Way Payment Source Selector */}
              <div className="space-y-1.5">
                <Label>{isAr ? 'مصدر السداد *' : 'Payment Source *'}</Label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {[
                    { key: 'treasury' as const, icon: Landmark, ar: 'من الخزينة / البنك', en: 'Treasury / Bank' },
                    { key: 'payable' as const, icon: Building2, ar: 'آجل للمورد (ذمم دائنة)', en: 'Supplier Payable' },
                    { key: 'partner' as const, icon: Handshake, ar: 'من جيب الشريك (جاري)', en: 'Partner Pocket' },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = paymentSource === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        data-testid={`source-btn-${opt.key}`}
                        onClick={() => {
                          setPaymentSource(opt.key);
                          if (opt.key === 'payable') setExpenseType('supplier_bill');
                        }}
                        className={cn(
                          'flex items-center gap-2 rounded-brand border p-3 text-start text-xs font-semibold transition-colors cursor-pointer',
                          active
                            ? 'border-brand-primary bg-brand-primary-soft text-brand-primary-soft-foreground'
                            : 'border-edge-strong bg-surface-card text-ink-secondary hover:bg-surface-muted'
                        )}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{isAr ? opt.ar : opt.en}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {paymentSource === 'treasury' && (
                  <div className="space-y-1.5">
                    <Label>{isAr ? 'حساب الخزينة / البنك *' : 'Treasury Account *'}</Label>
                    <select
                      aria-label={isAr ? 'حساب الخزينة' : 'Treasury Account'}
                      value={treasuryId}
                      onChange={(e) => setTreasuryId(e.target.value)}
                      className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                    >
                      {treasuries.map((t) => (
                        <option key={t.id} value={t.id}>
                          {isAr ? t.name_ar : t.name_en}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {paymentSource === 'partner' && (
                  <div className="space-y-1.5">
                    <Label>{isAr ? 'الشريك الدافع (جاري الشريك) *' : 'Paying Partner *'}</Label>
                    <select
                      aria-label={isAr ? 'الشريك الدافع' : 'Paying Partner'}
                      data-testid="expense-partner-select"
                      value={partnerId}
                      onChange={(e) => setPartnerId(e.target.value)}
                      className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                    >
                      {partners.map((p) => (
                        <option key={p.id} value={p.id}>
                          {isAr ? p.name_ar : p.name_en}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {paymentSource === 'payable' && (
                  <div className="space-y-1.5">
                    <Label>{isAr ? 'المورد *' : 'Supplier *'}</Label>
                    <select
                      aria-label={isAr ? 'المورد' : 'Supplier'}
                      value={contactId}
                      onChange={(e) => setContactId(e.target.value)}
                      className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                    >
                      <option value="">{isAr ? 'اختر المورد...' : 'Select supplier...'}</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {isAr ? s.name_ar : s.name_en}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label>{isAr ? 'تاريخ المصروف *' : 'Expense Date *'}</Label>
                  <Input type="date" value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} dir="ltr" />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'رقم فاتورة المورد (اختياري)' : 'Vendor Invoice #'}</Label>
                  <Input value={vendorInvNo} onChange={(e) => setVendorInvNo(e.target.value)} dir="ltr" />
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'إرفاق صورة الإيصال (مخزن معزول)' : 'Attach Private Receipt'}</Label>
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      className="hidden"
                      accept=".png,.jpg,.jpeg,.webp,.pdf"
                      onChange={handleReceiptUpload}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      loading={uploading}
                      disabled={!canUpload}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Paperclip className="h-3.5 w-3.5" />
                      <span>{receiptFile ? receiptFile.original_name : isAr ? 'رفع إيصال' : 'Upload Receipt'}</span>
                    </Button>
                  </div>
                </div>
              </div>

              {/* Expense Line */}
              <div className="space-y-2 rounded-brand border border-edge-subtle bg-surface-muted/30 p-3">
                <Label>{isAr ? 'بند المصروف وحساب الشجرة' : 'Expense Line & Account'}</Label>
                {lines.map((line, idx) => (
                  <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                    <select
                      aria-label={isAr ? 'حساب المصروف' : 'Expense Account'}
                      value={line.account_id}
                      onChange={(e) =>
                        setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, account_id: e.target.value } : l)))
                      }
                      className="h-9 sm:col-span-4 rounded-brand border border-edge-strong bg-surface-card px-2 text-xs text-ink-primary"
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.code} — {isAr ? a.name_ar : a.name_en}
                        </option>
                      ))}
                    </select>
                    <Input
                      className="sm:col-span-4"
                      placeholder={isAr ? 'وصف المصروف' : 'Description'}
                      aria-label={isAr ? 'وصف المصروف' : 'Expense description'}
                      value={line.description}
                      onChange={(e) =>
                        setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, description: e.target.value } : l)))
                      }
                    />
                    <Input
                      className="sm:col-span-2"
                      type="number"
                      step="0.01"
                      min="0"
                      dir="ltr"
                      aria-label={isAr ? 'مبلغ المصروف' : 'Expense amount'}
                      value={line.unit_price}
                      onChange={(e) =>
                        setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, unit_price: e.target.value } : l)))
                      }
                    />
                    <select
                      aria-label={isAr ? 'نسبة الضريبة' : 'VAT Rate'}
                      value={line.tax_rate}
                      onChange={(e) =>
                        setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, tax_rate: e.target.value } : l)))
                      }
                      className="h-9 sm:col-span-2 rounded-brand border border-edge-strong bg-surface-card px-2 text-xs text-ink-primary"
                    >
                      <option value="15">15%</option>
                      <option value="5">5%</option>
                      <option value="0">0%</option>
                    </select>
                  </div>
                ))}
                <div className="flex items-center justify-between pt-2 text-sm font-bold">
                  <span>{isAr ? 'الإجمالي شامل الضريبة:' : 'Grand Total:'}</span>
                  <FinancialAmount amount={liveTotals.total} currency={currency} locale={locale} className="text-brand-primary" />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>{isAr ? 'ملاحظات' : 'Notes'}</Label>
                <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="button" variant="secondary" loading={saving} onClick={() => void handleSave(false)}>
                {isAr ? 'حفظ كمسودة' : 'Save Draft'}
              </Button>
              {canPost && (
                <Button type="button" loading={saving} data-testid="save-post-expense-btn" onClick={() => void handleSave(true)}>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{isAr ? 'حفظ وترحيل المصروف' : 'Save & Post'}</span>
                </Button>
              )}
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* Expense Detail Sheet */}
      <Sheet open={Boolean(activeExpense)} onOpenChange={(o) => !o && setActiveExpense(null)}>
        <SheetContent side="end" className="w-full sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle className="font-mono">{activeExpense?.expense_number}</SheetTitle>
            <SheetDescription>
              {activeExpense ? sourceLabel(activeExpense.payment_source) : ''} · {activeExpense?.expense_date}
            </SheetDescription>
          </SheetHeader>
          {activeExpense && (
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-brand border border-edge-subtle bg-surface-muted/40 p-3.5 text-sm">
                <div>
                  <p className="text-xs text-ink-muted">{isAr ? 'الإجمالي' : 'Total'}</p>
                  <FinancialAmount amount={activeExpense.total} currency={asGccCurrency(activeExpense.currency)} locale={locale} className="text-base font-bold" />
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={activeExpense.status === 'paid' ? 'success' : 'info'}>{activeExpense.status}</Badge>
                  {activeExpense.status === 'draft' && canPost && (
                    <Button
                      size="sm"
                      onClick={async () => {
                        const res = await tenantApi.postExpense(activeExpense.id);
                        setActiveExpense(res.expense);
                        notify.success(isAr ? 'تم ترحيل المصروف' : 'Expense posted');
                        await loadAll();
                      }}
                    >
                      {isAr ? 'ترحيل' : 'Post'}
                    </Button>
                  )}
                </div>
              </div>

              {activeExpense.receipt_file && (
                <div className="flex items-center justify-between rounded-brand border border-edge-subtle bg-surface-card p-3 text-xs">
                  <span className="truncate font-medium">{activeExpense.receipt_file.original_name}</span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void downloadSignedFile(
                        activeExpense.receipt_file!.signed_url,
                        activeExpense.receipt_file!.original_name
                      )
                    }
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{isAr ? 'تحميل الإيصال' : 'Download Receipt'}</span>
                  </Button>
                </div>
              )}

              <DocumentChatter
                entityType="expense"
                entityId={activeExpense.id}
                isReadOnly={isReadOnly}
                canUploadFiles={hasPermission('files.upload')}
              />
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
