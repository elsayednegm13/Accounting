import * as React from 'react';
import {
  Building2,
  CalendarDays,
  CheckCircle2,
  Download,
  Eye,
  Handshake,
  Landmark,
  Paperclip,
  Plus,
  Receipt,
} from 'lucide-react';
import {
  formatLocalIsoDate,
  calculateDocumentTotals,
  formatHumanDate,
  getExpenseStatusLabel,
  normalizeAppLocale,
  tBusiness,
} from '@accounting/shared';
import {
  Badge,
  Button,
  DataTable,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DocumentPreviewCard,
  EmptyState,
  FinancialAmount,
  Input,
  Label,
  PageHeader,
  SectionCard,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SmartCombobox,
  StatusRibbon,
  StyledSelect,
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
  type CostCenterDto,
  type ExpenseDto,
  type PaginationMeta,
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
  const isArRef = React.useRef(isAr);
  isArRef.current = isAr;
  const appLocale = normalizeAppLocale(direction);
  const locale = isAr ? 'ar-SA' : 'en-US';
  const { bootstrap, activeBranchFilter, hasPermission, hasFeature, isReadOnly } = useTenantAuth();
  const currency = asGccCurrency(bootstrap?.tenant.currency);

  const canManage = hasPermission('operations.expenses.manage') && !isReadOnly;
  const canPost = hasPermission('operations.expenses.post') && !isReadOnly;
  const canUpload = hasPermission('files.upload') && !isReadOnly;

  const [expenses, setExpenses] = React.useState<ExpenseDto[]>([]);
  const [meta, setMeta] = React.useState<PaginationMeta | null>(null);
  const [page, setPage] = React.useState(1);
  const [perPage, setPerPage] = React.useState(15);
  const [suppliers, setSuppliers] = React.useState<ContactDto[]>([]);
  const [accounts, setAccounts] = React.useState<AccountDto[]>([]);
  const [treasuries, setTreasuries] = React.useState<TreasuryAccountDto[]>([]);
  const [partners, setPartners] = React.useState<CompanyPartnerDto[]>([]);
  const [costCenters, setCostCenters] = React.useState<CostCenterDto[]>([]);
  const [loading, setLoading] = React.useState(true);

  // Create Dialog
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [expenseType, setExpenseType] = React.useState<'direct_expense' | 'supplier_bill'>('direct_expense');
  const [paymentSource, setPaymentSource] = React.useState<'payable' | 'treasury' | 'partner'>('treasury');
  const [contactId, setContactId] = React.useState('');
  const [costCenterId, setCostCenterId] = React.useState('');
  const [treasuryId, setTreasuryId] = React.useState('');
  const [partnerId, setPartnerId] = React.useState('');
  const [vendorInvNo, setVendorInvNo] = React.useState('');
  const [expenseDate, setExpenseDate] = React.useState(() => formatLocalIsoDate());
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
        tenantApi.listExpenses({ branch_id: activeBranchFilter, page, per_page: perPage }),
        tenantApi.listContacts({ type: 'supplier' }),
      ]);
      setExpenses(expRes.expenses);
      setMeta(expRes.meta ?? null);
      setSuppliers(suppRes.contacts);

      if (hasPermission('accounting.view') && hasFeature('accounting_suite')) {
        const [accRes, trRes, partRes, ccRes] = await Promise.all([
          tenantApi.listAccounts({ postable_only: true }).catch(() => ({ accounts: [] })),
          tenantApi.listTreasuries().catch(() => ({ treasuries: [] })),
          tenantApi.listPartners().catch(() => ({ partners: [] })),
          tenantApi.listCostCenters({ is_active: true }).catch(() => ({ cost_centers: [] })),
        ]);
        const expAccounts = accRes.accounts.filter((a) => a.type === 'expense' || a.type === 'asset');
        setAccounts(expAccounts);
        setTreasuries(trRes.treasuries);
        setPartners(partRes.partners);
        setCostCenters(ccRes.cost_centers);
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
      notify.error(err instanceof Error ? err.message : isArRef.current ? 'تعذر تحميل المصروفات' : 'Failed to load expenses');
    } finally {
      setLoading(false);
    }
  }, [activeBranchFilter, page, perPage, hasFeature, hasPermission]);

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
      notify.error(err instanceof Error ? err.message : isAr ? 'فشل رفع الإيصال' : 'Receipt upload failed');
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
        ...(activeBranchFilter ? { branch_id: activeBranchFilter } : {}),
        contact_id: contactId || null,
        ...(costCenterId ? { cost_center_id: costCenterId } : {}),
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
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر حفظ المصروف' : 'Failed to save expense');
    } finally {
      setSaving(false);
    }
  };

  const openDetail = async (exp: ExpenseDto): Promise<void> => {
    try {
      const res = await tenantApi.getExpense(exp.id);
      setActiveExpense(res.expense);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر فتح تفاصيل المصروف' : 'Failed to load expense');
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
      cell: (r) => <span className="font-mono text-xs font-bold text-ink-primary">{r.expense_number}</span>,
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
      cell: (r) => (
        <span className="text-xs text-ink-secondary tabular-nums">
          {formatHumanDate(r.expense_date, appLocale)}
        </span>
      ),
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (r) => (
        <Badge dot variant={r.status === 'paid' ? 'success' : r.status === 'posted' ? 'info' : 'default'}>
          {getExpenseStatusLabel(r.status, appLocale)}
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
          <span>{isAr ? 'التفاصيل' : 'Inspect'}</span>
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
            ? 'سجّل مصروفاتك بالآجل أو من الخزينة أو مباشرة من جيب الشريك (جاري الشريك) مع حفظ الإيصالات بخصوصية كاملة.'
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
          <DataTable
            data={expenses}
            columns={columns}
            getRowKey={(r) => r.id}
            loading={loading}
            searchPlaceholder={isAr ? 'ابحث برقم المصروف أو الجهة...' : 'Search expenses...'}
            serverPagination={
              meta
                ? {
                    page: meta.current_page,
                    perPage: meta.per_page,
                    total: meta.total,
                    lastPage: meta.last_page,
                    from: meta.from,
                    to: meta.to,
                    onPageChange: (next) => setPage(next),
                    onPerPageChange: (nextSize) => {
                      setPerPage(nextSize);
                      setPage(1);
                    },
                  }
                : undefined
            }
            onRowClick={(r) => void openDetail(r)}
          />
        )}
      </SectionCard>

      {/* Create Expense Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent size="lg" className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{isAr ? 'تسجيل مصروف أو فاتورة مورد' : 'Record Expense / Supplier Bill'}</DialogTitle>
            <DialogDescription>
              {isAr ? 'اختر مصدر السداد بدقة ليتم توجيه القيد المحاسبي آلياً.' : 'Choose payment source for automated ledger routing.'}
            </DialogDescription>
          </DialogHeader>
          <div className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="space-y-4">
              {/* 3-Way Payment Source Selector */}
              <div className="space-y-1.5">
                <Label required>{isAr ? 'مصدر السداد' : 'Payment Source'}</Label>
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
                          'flex items-center gap-2 rounded-xl border p-3 text-start text-xs font-semibold transition-colors cursor-pointer',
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
                    <Label required>{isAr ? 'حساب الخزينة / البنك' : 'Treasury Account'}</Label>
                    <SmartCombobox
                      size="sm"
                      clearable={false}
                      aria-label={isAr ? 'حساب الخزينة' : 'Treasury Account'}
                      value={treasuryId}
                      options={treasuries.map((t) => ({
                        value: t.id,
                        label: isAr ? t.name_ar : t.name_en,
                        sublabel: t.account?.code,
                      }))}
                      onChange={(val) => {
                        if (val) setTreasuryId(val);
                      }}
                    />
                  </div>
                )}

                {paymentSource === 'partner' && (
                  <div className="space-y-1.5">
                    <Label required>{isAr ? 'الشريك الدافع (جاري الشريك)' : 'Paying Partner'}</Label>
                    <StyledSelect
                      size="sm"
                      aria-label={isAr ? 'الشريك الدافع' : 'Paying Partner'}
                      data-testid="expense-partner-select"
                      value={partnerId}
                      onChange={(e) => setPartnerId(e.target.value)}
                      required
                    >
                      {partners.map((p) => (
                        <option key={p.id} value={p.id}>
                          {isAr ? p.name_ar : p.name_en}
                        </option>
                      ))}
                    </StyledSelect>
                  </div>
                )}

                {paymentSource === 'payable' && (
                  <div className="space-y-1.5">
                    <Label required>{isAr ? 'المورد' : 'Supplier'}</Label>
                    <SmartCombobox
                      size="sm"
                      aria-label={isAr ? 'المورد' : 'Supplier'}
                      placeholder={isAr ? 'اختر المورد...' : 'Select supplier...'}
                      value={contactId}
                      options={suppliers.map((s) => ({
                        value: s.id,
                        label: isAr ? s.name_ar : s.name_en,
                        sublabel: s.vat_number ?? s.code,
                      }))}
                      onSearch={async (q) => {
                        const res = await tenantApi.listContacts({ type: 'supplier', search: q, per_page: 25 });
                        return res.contacts.map((s) => ({
                          value: s.id,
                          label: isAr ? s.name_ar : s.name_en,
                          sublabel: s.vat_number ?? s.code,
                        }));
                      }}
                      onChange={(val) => setContactId(val)}
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label required>{isAr ? 'تاريخ المصروف' : 'Expense Date'}</Label>
                  <Input type="date" value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} dir="ltr" />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'رقم فاتورة المورد (اختياري)' : 'Vendor Invoice #'}</Label>
                  <Input value={vendorInvNo} onChange={(e) => setVendorInvNo(e.target.value)} dir="ltr" />
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'إرفاق صورة الإيصال (حفظ خاص)' : 'Attach Private Receipt'}</Label>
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
              <div className="space-y-2 rounded-xl border border-edge-subtle bg-surface-muted/30 p-3.5">
                <Label>{isAr ? 'بند المصروف وحساب الشجرة' : 'Expense Line & Account'}</Label>
                {lines.map((line, idx) => (
                  <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                    <div className="sm:col-span-4">
                      <SmartCombobox
                        size="sm"
                        clearable={false}
                        aria-label={isAr ? 'حساب المصروف' : 'Expense Account'}
                        value={line.account_id}
                        options={accounts.map((a) => ({
                          value: a.id,
                          label: `${a.code} — ${isAr ? a.name_ar : a.name_en}`,
                          sublabel: a.code,
                        }))}
                        onChange={(val) => {
                          if (val) {
                            setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, account_id: val } : l)));
                          }
                        }}
                      />
                    </div>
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
                    <StyledSelect
                      size="sm"
                      wrapperClassName="sm:col-span-2"
                      aria-label={isAr ? 'نسبة الضريبة' : 'Tax Rate'}
                      value={line.tax_rate}
                      onChange={(e) =>
                        setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, tax_rate: e.target.value } : l)))
                      }
                    >
                      <option value="15">15%</option>
                      <option value="5">5%</option>
                      <option value="0">0%</option>
                    </StyledSelect>
                  </div>
                ))}
                <div className="flex items-center justify-between pt-2 text-sm font-bold">
                  <span>{isAr ? 'الإجمالي شامل الضريبة:' : 'Grand Total:'}</span>
                  <FinancialAmount amount={liveTotals.total} currency={currency} locale={locale} className="text-brand-primary" />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'مركز التكلفة (اختياري)' : 'Cost Center (Optional)'}</Label>
                  <SmartCombobox
                    size="sm"
                    placeholder={isAr ? 'بدون مركز تكلفة' : 'None'}
                    value={costCenterId}
                    options={costCenters.map((cc) => ({
                      value: cc.id,
                      label: `${cc.code} — ${isAr ? cc.name_ar : cc.name_en}`,
                      sublabel: cc.code,
                    }))}
                    onChange={(val) => setCostCenterId(val)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'ملاحظات' : 'Notes'}</Label>
                  <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
                </div>
              </div>
            </DialogBody>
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

      {/* Spacious 2XL Expense Detail Sheet */}
      <Sheet open={Boolean(activeExpense)} onOpenChange={(o) => !o && setActiveExpense(null)}>
        <SheetContent side="end" size="2xl">
          <SheetHeader>
            <SheetTitle className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-lg">{activeExpense?.expense_number}</span>
              {activeExpense && (
                <>
                  <Badge variant={activeExpense.payment_source === 'partner' ? 'warning' : 'brand'}>
                    {sourceLabel(activeExpense.payment_source)}
                  </Badge>
                  <Badge dot variant={activeExpense.status === 'paid' ? 'success' : 'info'}>
                    {getExpenseStatusLabel(activeExpense.status, appLocale)}
                  </Badge>
                </>
              )}
            </SheetTitle>
            <SheetDescription>
              {activeExpense ? `${sourceLabel(activeExpense.payment_source)} · ${formatHumanDate(activeExpense.expense_date, appLocale)}` : ''}
            </SheetDescription>
          </SheetHeader>

          {activeExpense && (
            <SheetBody>
              <DocumentPreviewCard
                header={
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="text-start">
                      <p className="text-xs font-medium text-ink-muted">{isAr ? 'الجهة / مصدر السداد' : 'Counterparty / Source'}</p>
                      <p className="text-base font-bold text-ink-primary">
                        {activeExpense.payment_source === 'partner' && activeExpense.partner
                          ? isAr ? activeExpense.partner.name_ar : activeExpense.partner.name_en
                          : activeExpense.contact
                            ? isAr ? activeExpense.contact.name_ar : activeExpense.contact.name_en
                            : activeExpense.treasury_account
                              ? isAr ? activeExpense.treasury_account.name_ar : activeExpense.treasury_account.name_en
                              : sourceLabel(activeExpense.payment_source)}
                      </p>
                      {activeExpense.vendor_invoice_number && (
                        <p className="mt-0.5 text-xs text-ink-secondary">
                          {isAr ? 'رقم فاتورة المورد:' : 'Vendor Invoice #:'}{' '}
                          <span className="font-mono">{activeExpense.vendor_invoice_number}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="rounded-xl border border-edge-subtle bg-surface-muted/35 px-3.5 py-2 text-start text-xs">
                        <span className="flex items-center gap-1 text-ink-muted">
                          <CalendarDays className="h-3.5 w-3.5" />
                          {isAr ? 'تاريخ المصروف' : 'Expense Date'}
                        </span>
                        <p className="mt-0.5 font-semibold text-ink-primary tabular-nums">
                          {formatHumanDate(activeExpense.expense_date, appLocale)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-brand-primary/25 bg-brand-primary-soft/35 px-4 py-2 text-start">
                        <span className="text-[11px] font-medium text-ink-secondary">{isAr ? 'الإجمالي' : 'Total'}</span>
                        <div className="text-base font-bold text-brand-primary">
                          <FinancialAmount amount={activeExpense.total} currency={asGccCurrency(activeExpense.currency)} locale={locale} />
                        </div>
                      </div>
                    </div>
                  </div>
                }
                statusRibbon={
                  <StatusRibbon
                    steps={[
                      { id: 'draft', label: isAr ? 'مسودة' : 'Draft' },
                      { id: 'posted', label: isAr ? 'مرحّل' : 'Posted' },
                      { id: 'paid', label: isAr ? 'مدفوع بالكامل' : 'Paid' },
                    ]}
                    currentStepId={activeExpense.status === 'partially_paid' ? 'posted' : activeExpense.status}
                  />
                }
                actions={
                  <>
                    {activeExpense.status === 'draft' && canPost && (
                      <Button
                        size="sm"
                        onClick={async () => {
                          const res = await tenantApi.postExpense(activeExpense.id);
                          setActiveExpense(res.expense);
                          notify.success(isAr ? 'تم ترحيل المصروف بنجاح' : 'Expense posted');
                          await loadAll();
                        }}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{isAr ? 'اعتماد وترحيل المصروف' : 'Post Expense'}</span>
                      </Button>
                    )}
                    {activeExpense.receipt_file && (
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
                        <Download className="h-4 w-4" />
                        <span>{isAr ? 'تنزيل الإيصال المرفق' : 'Download Receipt'}</span>
                      </Button>
                    )}
                  </>
                }
                itemsSection={
                  activeExpense.lines && activeExpense.lines.length > 0 ? (
                    <div className="overflow-x-auto rounded-xl border border-edge-subtle">
                      <table className="w-full text-sm">
                        <thead className="border-b border-edge-subtle bg-surface-muted/70 text-xs font-semibold text-ink-secondary">
                          <tr>
                            <th className="px-4 py-3 text-start">{isAr ? 'الحساب' : 'Account'}</th>
                            <th className="px-4 py-3 text-start">{isAr ? 'الوصف' : 'Description'}</th>
                            <th className="px-4 py-3 text-end">{isAr ? 'المبلغ قبل الضريبة' : 'Taxable'}</th>
                            <th className="px-4 py-3 text-end">{isAr ? 'الضريبة' : 'Tax'}</th>
                            <th className="px-4 py-3 text-end">{isAr ? 'الإجمالي' : 'Total'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-edge-subtle/80">
                          {activeExpense.lines.map((line) => (
                            <tr key={line.id}>
                              <td className="px-4 py-3 text-start text-xs font-medium text-ink-secondary">
                                {line.account ? `${line.account.code} — ${isAr ? line.account.name_ar : line.account.name_en}` : '—'}
                              </td>
                              <td className="px-4 py-3 text-start font-medium text-ink-primary">{line.description}</td>
                              <td className="px-4 py-3 text-end">
                                <FinancialAmount amount={line.taxable_amount} currency={asGccCurrency(activeExpense.currency)} locale={locale} showSymbol={false} />
                              </td>
                              <td className="px-4 py-3 text-end">
                                <FinancialAmount amount={line.tax_amount} currency={asGccCurrency(activeExpense.currency)} locale={locale} showSymbol={false} />
                              </td>
                              <td className="px-4 py-3 text-end font-semibold">
                                <FinancialAmount amount={line.total} currency={asGccCurrency(activeExpense.currency)} locale={locale} showSymbol={false} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : undefined
                }
                totalsSection={
                  <div className="flex justify-end">
                    <div className="w-full max-w-sm space-y-2 rounded-xl border border-edge-subtle bg-surface-muted/30 p-4 text-sm">
                      <div className="flex justify-between">
                        <span className="text-ink-secondary">{isAr ? 'المجموع قبل الضريبة' : 'Subtotal'}</span>
                        <FinancialAmount amount={activeExpense.subtotal} currency={asGccCurrency(activeExpense.currency)} locale={locale} />
                      </div>
                      <div className="flex justify-between">
                        <span className="text-ink-secondary">{tBusiness('vatLabel', appLocale)}</span>
                        <FinancialAmount amount={activeExpense.tax_total} currency={asGccCurrency(activeExpense.currency)} locale={locale} />
                      </div>
                      <div className="flex justify-between border-t border-edge-subtle pt-2.5 text-base font-bold">
                        <span>{isAr ? 'الإجمالي النهائي' : 'Grand Total'}</span>
                        <FinancialAmount amount={activeExpense.total} currency={asGccCurrency(activeExpense.currency)} locale={locale} className="text-brand-primary font-bold" />
                      </div>
                    </div>
                  </div>
                }
                footerSection={
                  <DocumentChatter
                    entityType="expense"
                    entityId={activeExpense.id}
                    isReadOnly={isReadOnly}
                    canUploadFiles={hasPermission('files.upload')}
                  />
                }
              />
            </SheetBody>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
