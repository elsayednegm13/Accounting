import * as React from 'react';
import {
  useSearchParams } from 'react-router-dom';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Plus } from 'lucide-react';
import { formatHumanDate, normalizeAppLocale, formatLocalIsoDate } from '@accounting/shared';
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
  notify,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import { useTenantAuth } from '../../context/TenantAuthContext';
import {
  asGccCurrency,
  tenantApi,
  type ContactDto,
  type ExpenseDto,
  type InvoiceDto,
  type PaymentDto,
  type PurchaseBillDto,
  type TreasuryAccountDto,
} from '../../lib/api';

export function PaymentsPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const appLocale = normalizeAppLocale(direction);
  const locale = isAr ? 'ar-SA' : 'en-US';
  const [searchParams] = useSearchParams();
  const preselectedPurchaseBillId = searchParams.get('purchase_bill_id') ?? '';
  const { bootstrap, hasPermission, hasFeature, isReadOnly } = useTenantAuth();
  const currency = asGccCurrency(bootstrap?.tenant.currency);
  const canManage = hasPermission('operations.payments.manage') && !isReadOnly;

  const [payments, setPayments] = React.useState<PaymentDto[]>([]);
  const [summary, setSummary] = React.useState({ total_inbound: '0', total_outbound: '0', net_flow: '0' });
  const [filterDir, setFilterDir] = React.useState<'all' | 'inbound' | 'outbound'>('all');
  const [contacts, setContacts] = React.useState<ContactDto[]>([]);
  const [openInvoices, setOpenInvoices] = React.useState<InvoiceDto[]>([]);
  const [openBills, setOpenBills] = React.useState<ExpenseDto[]>([]);
  const [openPurchaseBills, setOpenPurchaseBills] = React.useState<PurchaseBillDto[]>([]);
  const [treasuries, setTreasuries] = React.useState<TreasuryAccountDto[]>([]);
  const [loading, setLoading] = React.useState(true);

  // Record Payment Dialog
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [payDir, setPayDir] = React.useState<'inbound' | 'outbound'>('inbound');
  const [invoiceId, setInvoiceId] = React.useState('');
  const [expenseId, setExpenseId] = React.useState('');
  const [purchaseBillId, setPurchaseBillId] = React.useState('');
  const [contactId, setContactId] = React.useState('');
  const [treasuryId, setTreasuryId] = React.useState('');
  const [method, setMethod] = React.useState<PaymentDto['payment_method']>('bank_transfer');
  const [payDate, setPayDate] = React.useState(() => formatLocalIsoDate());
  const [amount, setAmount] = React.useState('');
  const [reference, setReference] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [payRes, contRes, invRes, expRes, pbRes] = await Promise.all([
        tenantApi.listPayments(),
        tenantApi.listContacts(),
        tenantApi.listInvoices().catch(() => ({ invoices: [] })),
        tenantApi.listExpenses().catch(() => ({ expenses: [] })),
        hasFeature('inventory') && hasPermission('purchasing.view')
          ? tenantApi.listPurchaseBills().catch(() => ({ bills: [] }))
          : Promise.resolve({ bills: [] }),
      ]);
      setPayments(payRes.payments);
      setSummary(payRes.summary);
      setContacts(contRes.contacts);
      setOpenInvoices(
        invRes.invoices.filter(
          (i) => i.document_type === 'invoice' && (i.status === 'posted' || i.status === 'partially_paid')
        )
      );
      setOpenBills(
        expRes.expenses.filter(
          (e) => e.payment_source === 'payable' && (e.status === 'posted' || e.status === 'partially_paid')
        )
      );
      const openPbs = pbRes.bills.filter(
        (b) => b.payment_source === 'payable' && (b.status === 'posted' || b.status === 'partially_paid') && Number(b.balance_due) > 0
      );
      setOpenPurchaseBills(openPbs);
      if (preselectedPurchaseBillId) {
        const target = openPbs.find((b) => b.id === preselectedPurchaseBillId);
        if (target) {
          setPayDir('outbound');
          setPurchaseBillId(target.id);
          setExpenseId('');
          setContactId(target.contact_id);
          setAmount(target.balance_due);
          setDialogOpen(true);
        }
      }

      if (hasPermission('accounting.view') && hasFeature('accounting_core')) {
        const trRes = await tenantApi.listTreasuries().catch(() => ({ treasuries: [] }));
        setTreasuries(trRes.treasuries);
        if (trRes.treasuries[0]) {
          setTreasuryId((prev) => prev || trRes.treasuries[0]!.id);
        }
      }
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to load payments');
    } finally {
      setLoading(false);
    }
  }, [hasFeature, hasPermission]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleRecord = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSaving(true);
    try {
      await tenantApi.recordPayment({
        direction: payDir,
        invoice_id: payDir === 'inbound' && invoiceId ? invoiceId : null,
        expense_id: payDir === 'outbound' && expenseId ? expenseId : null,
        purchase_bill_id: payDir === 'outbound' && purchaseBillId ? purchaseBillId : null,
        contact_id: contactId || null,
        treasury_account_id: treasuryId,
        payment_method: method,
        payment_date: payDate,
        amount,
        reference: reference.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      notify.success(isAr ? 'تم تسجيل السند وترحيل القيد المحاسبي' : 'Payment recorded and posted');
      setDialogOpen(false);
      setInvoiceId('');
      setExpenseId('');
      setPurchaseBillId('');
      setAmount('');
      setReference('');
      setNotes('');
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Payment failed');
    } finally {
      setSaving(false);
    }
  };

  const filtered = React.useMemo(
    () => (filterDir === 'all' ? payments : payments.filter((p) => p.direction === filterDir)),
    [payments, filterDir]
  );

  const columns: DataTableColumn<PaymentDto>[] = [
    {
      key: 'number',
      header: isAr ? 'رقم السند' : 'Voucher #',
      accessor: (r) => r.payment_number,
      cell: (r) => <span className="font-mono text-xs font-semibold text-ink-primary">{r.payment_number}</span>,
    },
    {
      key: 'direction',
      header: isAr ? 'النوع' : 'Direction',
      cell: (r) => (
        <Badge variant={r.direction === 'inbound' ? 'success' : 'warning'}>
          {r.direction === 'inbound' ? (isAr ? 'سند قبض' : 'Receipt') : isAr ? 'سند صرف' : 'Payment'}
        </Badge>
      ),
    },
    {
      key: 'contact',
      header: isAr ? 'الجهة' : 'Contact',
      cell: (r) => (r.contact ? (isAr ? r.contact.name_ar : r.contact.name_en) : '—'),
    },
    {
      key: 'treasury',
      header: isAr ? 'الخزينة / البنك' : 'Treasury',
      cell: (r) => (r.treasury_account ? (isAr ? r.treasury_account.name_ar : r.treasury_account.name_en) : '—'),
    },
    {
      key: 'linked',
      header: isAr ? 'المستند المرتبط' : 'Linked Doc',
      cell: (r) => (
        <span className="font-mono text-xs text-ink-secondary">
          {r.invoice?.invoice_number ?? r.purchase_bill?.bill_number ?? r.expense?.expense_number ?? '—'}
        </span>
      ),
    },
    {
      key: 'date',
      header: isAr ? 'التاريخ' : 'Date',
      cell: (r) => (
        <span className="text-xs text-ink-secondary tabular-nums">
          {formatHumanDate(r.payment_date, appLocale)}
        </span>
      ),
    },
    {
      key: 'amount',
      header: isAr ? 'المبلغ' : 'Amount',
      numeric: true,
      cell: (r) => <FinancialAmount amount={r.amount} currency={asGccCurrency(r.currency)} locale={locale} />,
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={isAr ? 'سندات القبض والصرف' : 'Receipts & Payments'}
        subtitle={
          isAr
            ? 'تحصيل مستحقات العملاء وسداد فواتير الموردين مع تسوية الأرصدة وترحيل قيود الخزينة آلياً.'
            : 'Collect customer invoices and pay supplier bills with automatic balance settlement and treasury GL posting.'
        }
        actions={
          canManage ? (
            <Button size="sm" data-testid="new-payment-btn" onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4" />
              <span>{isAr ? 'تسجيل سند قبض / صرف' : 'Record Payment'}</span>
            </Button>
          ) : undefined
        }
      />

      <Grid cols={3} gap="md">
        <GridItem>
          <KpiCard
            title={isAr ? 'إجمالي المقبوضات (العملاء)' : 'Total Receipts (In)'}
            icon={<ArrowDownLeft className="h-4 w-4 text-emerald-600" />}
            value={<FinancialAmount amount={summary.total_inbound} currency={currency} locale={locale} />}
          />
        </GridItem>
        <GridItem>
          <KpiCard
            title={isAr ? 'إجمالي المدفوعات (الموردين)' : 'Total Payments (Out)'}
            icon={<ArrowUpRight className="h-4 w-4 text-amber-600" />}
            value={<FinancialAmount amount={summary.total_outbound} currency={currency} locale={locale} />}
          />
        </GridItem>
        <GridItem>
          <KpiCard
            title={isAr ? 'صافي التدفق من السندات' : 'Net Voucher Flow'}
            icon={<ArrowLeftRight className="h-4 w-4 text-brand-primary" />}
            value={<FinancialAmount amount={summary.net_flow} currency={currency} locale={locale} />}
          />
        </GridItem>
      </Grid>

      <SectionCard
        title={isAr ? 'سجل السندات المالية' : 'Payment Vouchers'}
        headerAction={
          <div className="flex items-center gap-1.5">
            {(['all', 'inbound', 'outbound'] as const).map((k) => (
              <Button key={k} size="sm" variant={filterDir === k ? 'primary' : 'outline'} onClick={() => setFilterDir(k)}>
                {k === 'all' ? (isAr ? 'الكل' : 'All') : k === 'inbound' ? (isAr ? 'سندات قبض' : 'Receipts') : isAr ? 'سندات صرف' : 'Payments'}
              </Button>
            ))}
          </div>
        }
      >
        {filtered.length === 0 && !loading ? (
          <EmptyState
            icon={<ArrowLeftRight className="h-8 w-8" />}
            title={isAr ? 'لا توجد سندات مسجلة بعد' : 'No payments yet'}
            description={isAr ? 'سجل أول سند قبض أو صرف.' : 'Record your first receipt or supplier payment.'}
          />
        ) : (
          <DataTable data={filtered} columns={columns} getRowKey={(r) => r.id} loading={loading} />
        )}
      </SectionCard>

      {/* Record Payment Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{isAr ? 'تسجيل سند قبض أو صرف جديد' : 'Record Receipt / Payment'}</DialogTitle>
            <DialogDescription>
              {isAr ? 'اربط السند بفاتورة مفتوحة لتحديث رصيدها تلقائياً.' : 'Link to an open invoice or bill for auto-settlement.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRecord} className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'نوع السند' : 'Voucher Type'}</Label>
                  <StyledSelect
                    size="sm"
                    value={payDir}
                    onChange={(e) => {
                      setPayDir(e.target.value as 'inbound' | 'outbound');
                      setInvoiceId('');
                      setExpenseId('');
                      setPurchaseBillId('');
                    }}
                  >
                    <option value="inbound">{isAr ? 'سند قبض (تحصيل من عميل)' : 'Inbound Receipt (Customer)'}</option>
                    <option value="outbound">{isAr ? 'سند صرف (سداد لمورد)' : 'Outbound Payment (Supplier)'}</option>
                  </StyledSelect>
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'طريقة الدفع' : 'Method'}</Label>
                  <StyledSelect
                    size="sm"
                    value={method}
                    onChange={(e) => setMethod(e.target.value as PaymentDto['payment_method'])}
                  >
                    <option value="bank_transfer">{isAr ? 'تحويل بنكي' : 'Bank Transfer'}</option>
                    <option value="cash">{isAr ? 'نقدي' : 'Cash'}</option>
                    <option value="mada">{isAr ? 'مدى' : 'Mada'}</option>
                    <option value="card">{isAr ? 'بطاقة' : 'Card'}</option>
                    <option value="cheque">{isAr ? 'شيك' : 'Cheque'}</option>
                  </StyledSelect>
                </div>
              </div>

              {payDir === 'inbound' ? (
                <div className="space-y-1.5">
                  <Label>{isAr ? 'ربط بفاتورة عميل مفتوحة (اختياري)' : 'Link Open Invoice (Optional)'}</Label>
                  <SmartCombobox
                    size="sm"
                    placeholder={isAr ? 'تحصيل عام على حساب العميل' : 'General customer receipt'}
                    value={invoiceId}
                    options={openInvoices.map((inv) => ({
                      value: inv.id,
                      label: `${inv.invoice_number} — ${inv.contact?.name_ar ?? ''}`,
                      badge: `${isAr ? 'متبقي' : 'Due'}: ${inv.balance_due}`,
                    }))}
                    onChange={(id) => {
                      setInvoiceId(id);
                      const inv = openInvoices.find((i) => i.id === id);
                      if (inv) {
                        setContactId(inv.contact_id);
                        setAmount(inv.balance_due);
                      }
                    }}
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  {openPurchaseBills.length > 0 && (
                    <div className="space-y-1.5">
                      <Label>{isAr ? 'ربط بفاتورة مشتريات مخزنية مفتوحة (اختياري)' : 'Link Open Inventory Purchase Bill (Optional)'}</Label>
                      <SmartCombobox
                        size="sm"
                        placeholder={isAr ? 'بدون ربط بفاتورة مشتريات' : 'None'}
                        value={purchaseBillId}
                        options={openPurchaseBills.map((pb) => ({
                          value: pb.id,
                          label: `${pb.bill_number} — ${pb.contact?.name_ar ?? ''}`,
                          badge: `${isAr ? 'متبقي' : 'Due'}: ${pb.balance_due}`,
                        }))}
                        onChange={(id) => {
                          setPurchaseBillId(id);
                          if (id) setExpenseId('');
                          const pb = openPurchaseBills.find((b) => b.id === id);
                          if (pb) {
                            setContactId(pb.contact_id);
                            setAmount(pb.balance_due);
                          }
                        }}
                      />
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <Label>{isAr ? 'ربط بفاتورة مصروفات مفتوحة (اختياري)' : 'Link Open Expense Bill (Optional)'}</Label>
                    <SmartCombobox
                      size="sm"
                      placeholder={isAr ? 'سداد عام على حساب المورد' : 'General supplier payment'}
                      value={expenseId}
                      options={openBills.map((b) => ({
                        value: b.id,
                        label: `${b.expense_number} — ${b.contact?.name_ar ?? ''}`,
                        badge: `${isAr ? 'متبقي' : 'Due'}: ${b.balance_due}`,
                      }))}
                      onChange={(id) => {
                        setExpenseId(id);
                        if (id) setPurchaseBillId('');
                        const bill = openBills.find((b) => b.id === id);
                        if (bill) {
                          if (bill.contact_id) setContactId(bill.contact_id);
                          setAmount(bill.balance_due);
                        }
                      }}
                    />
                  </div>
                </div>
              )}

              {!invoiceId && !expenseId && !purchaseBillId && (
                <div className="space-y-1.5">
                  <Label>{isAr ? 'العميل / المورد *' : 'Contact *'}</Label>
                  <SmartCombobox
                    size="sm"
                    placeholder={isAr ? 'اختر الجهة...' : 'Select contact...'}
                    value={contactId}
                    options={contacts.map((c) => ({
                      value: c.id,
                      label: isAr ? c.name_ar : c.name_en,
                      sublabel: c.code,
                    }))}
                    onSearch={async (q) => {
                      const res = await tenantApi.listContacts({ search: q, per_page: 25 });
                      return res.contacts.map((c) => ({
                        value: c.id,
                        label: isAr ? c.name_ar : c.name_en,
                        sublabel: c.code,
                      }));
                    }}
                    onChange={(val) => setContactId(val)}
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'الخزينة / البنك *' : 'Treasury Account *'}</Label>
                  <SmartCombobox
                    size="sm"
                    clearable={false}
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
                <div className="space-y-1.5">
                  <Label>{isAr ? 'التاريخ *' : 'Date *'}</Label>
                  <Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} required dir="ltr" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'المبلغ *' : 'Amount *'}</Label>
                  <Input type="number" step="0.01" min="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required dir="ltr" />
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'رقم المرجع / الحوالة' : 'Reference'}</Label>
                  <Input value={reference} onChange={(e) => setReference(e.target.value)} />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>{isAr ? 'ملاحظات' : 'Notes'}</Label>
                <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" loading={saving}>
                {isAr ? 'اعتماد وترحيل السند' : 'Record & Post'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
