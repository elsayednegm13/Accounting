import * as React from 'react';
import { ArrowLeftRight, Landmark, Plus, Wallet } from 'lucide-react';
import {
  Badge,
  Button,
  DataTable,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FinancialAmount,
  Grid,
  GridItem,
  Input,
  Label,
  PageHeader,
  notify,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import { useTenantAuth } from '../../context/TenantAuthContext';
import { asGccCurrency, tenantApi, type TreasuryAccountDto } from '../../lib/api';

export function TreasuryPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const { bootstrap, hasPermission, isReadOnly } = useTenantAuth();
  const isAr = direction === 'rtl';
  const locale = isAr ? 'ar-SA' : 'en-US';
  const currency = asGccCurrency(bootstrap?.tenant.currency);
  const canManage = hasPermission('accounting.treasury.manage') && !isReadOnly;

  const [treasuries, setTreasuries] = React.useState<TreasuryAccountDto[]>([]);
  const [loading, setLoading] = React.useState(true);

  // Create Dialog
  const [createOpen, setCreateOpen] = React.useState(false);
  const [type, setType] = React.useState<'cash' | 'bank' | 'mada_wallet'>('bank');
  const [nameAr, setNameAr] = React.useState('');
  const [nameEn, setNameEn] = React.useState('');
  const [bankName, setBankName] = React.useState('');
  const [iban, setIban] = React.useState('');
  const [openingBalance, setOpeningBalance] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  // Transfer Dialog
  const [transferOpen, setTransferOpen] = React.useState(false);
  const [fromId, setFromId] = React.useState('');
  const [toId, setToId] = React.useState('');
  const [amount, setAmount] = React.useState('');
  const [transferDate, setTransferDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [transferDesc, setTransferDesc] = React.useState('');
  const [transferring, setTransferring] = React.useState(false);

  const loadTreasuries = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await tenantApi.listTreasuries();
      setTreasuries(res.treasuries);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تحميل الخزائن' : 'Load failed');
    } finally {
      setLoading(false);
    }
  }, [isAr]);

  React.useEffect(() => {
    void loadTreasuries();
  }, [loadTreasuries]);

  const handleCreate = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await tenantApi.createTreasury({
        type,
        name_ar: nameAr.trim(),
        name_en: nameEn.trim(),
        bank_name: bankName.trim() || undefined,
        iban: iban.trim() || undefined,
        opening_balance: openingBalance.trim() || '0',
      });
      notify.success(
        res.opening_journal
          ? isAr
            ? `تم إنشاء الحساب وترحيل الرصيد الافتتاحي بقيد ${res.opening_journal.entry_number}`
            : `Treasury created & opening journal ${res.opening_journal.entry_number} posted`
          : isAr
            ? 'تم إنشاء الخزينة/البنك وربطه تلقائياً بشجرة الحسابات'
            : 'Treasury account created & linked to COA'
      );
      setCreateOpen(false);
      setNameAr('');
      setNameEn('');
      setBankName('');
      setIban('');
      setOpeningBalance('');
      await loadTreasuries();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر الإنشاء' : 'Creation failed');
    } finally {
      setSaving(false);
    }
  };

  const handleTransfer = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!fromId || !toId || fromId === toId || !amount.trim()) {
      notify.error(isAr ? 'اختر حسابين مختلفين ومبلغاً صحيحاً' : 'Select two different accounts and valid amount');
      return;
    }
    setTransferring(true);
    try {
      const res = await tenantApi.transferTreasury({
        from_treasury_id: fromId,
        to_treasury_id: toId,
        amount: amount.trim(),
        entry_date: transferDate,
        description: transferDesc.trim() || undefined,
      });
      notify.success(
        isAr
          ? `تم التحويل الداخلي وترحيل القيد التلقائي ${res.journal.entry_number}`
          : `Transfer completed — posted journal ${res.journal.entry_number}`
      );
      setTransferOpen(false);
      setAmount('');
      setTransferDesc('');
      await loadTreasuries();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر التحويل' : 'Transfer failed');
    } finally {
      setTransferring(false);
    }
  };

  const columns: Array<DataTableColumn<TreasuryAccountDto>> = [
    {
      key: 'name_ar',
      header: isAr ? 'الخزينة / البنك' : 'Treasury / Bank',
      sortable: true,
      cell: (row) => (
        <div>
          <p className="font-medium text-ink-primary">{isAr ? row.name_ar : row.name_en}</p>
          <p className="text-xs text-ink-muted">
            {row.account?.code} {row.bank_name ? `• ${row.bank_name}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'type',
      header: isAr ? 'النوع' : 'Type',
      cell: (row) => (
        <Badge variant={row.type === 'bank' ? 'info' : 'brand'}>
          {row.type === 'bank'
            ? isAr
              ? 'حساب بنكي'
              : 'Bank'
            : row.type === 'mada_wallet'
              ? isAr
                ? 'مدى / محفظة'
                : 'Mada / Wallet'
              : isAr
                ? 'صندوق نقدي'
                : 'Cash'}
        </Badge>
      ),
    },
    {
      key: 'iban',
      header: isAr ? 'رقم الحساب البنكي الدولي' : 'IBAN',
      cell: (row) => <span className="font-mono text-xs tabular-nums">{row.iban || '—'}</span>,
    },
    {
      key: 'balance',
      header: isAr ? 'الرصيد الحالي' : 'Current Balance',
      numeric: true,
      cell: (row) => (
        <FinancialAmount
          amount={row.balance ?? '0.0000'}
          currency={asGccCurrency(row.currency || currency)}
          locale={locale}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={isAr ? 'الخزائن والبنوك ومدى' : 'Treasury, Banks & Mada'}
        subtitle={
          isAr
            ? 'إدارة الأرصدة النقدية والبنكية وتنفيذ التحويلات الداخلية بقيود مزدوجة تلقائية'
            : 'Manage cash safes, bank accounts, and automated double-entry internal transfers'
        }
        actions={
          canManage && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                disabled={treasuries.length < 2}
                onClick={() => {
                  setFromId(treasuries[0]?.id ?? '');
                  setToId(treasuries[1]?.id ?? '');
                  setTransferOpen(true);
                }}
              >
                <ArrowLeftRight className="h-4 w-4" />
                <span>{isAr ? 'تحويل داخلي' : 'Internal Transfer'}</span>
              </Button>
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" />
                <span>{isAr ? 'إضافة خزينة أو بنك' : 'Add Treasury / Bank'}</span>
              </Button>
            </div>
          )
        }
      />

      <Grid cols={12} gap="md">
        {treasuries.map((t) => (
          <GridItem key={t.id} colSpan={12} smColSpan={6} lgColSpan={4}>
            <div className="flex flex-col justify-between gap-2 rounded-brand border border-edge-subtle bg-surface-card p-4 text-start shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {t.type === 'bank' ? (
                    <Landmark className="h-5 w-5 shrink-0 text-brand-primary" />
                  ) : (
                    <Wallet className="h-5 w-5 shrink-0 text-brand-primary" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink-primary">
                      {isAr ? t.name_ar : t.name_en}
                    </p>
                    <p className="text-xs text-ink-muted">{t.account?.code}</p>
                  </div>
                </div>
                {t.is_default && <Badge variant="success">{isAr ? 'افتراضي' : 'Default'}</Badge>}
              </div>
              <div className="pt-2 text-2xl font-bold text-ink-primary">
                <FinancialAmount amount={t.balance ?? '0.0000'} currency={asGccCurrency(t.currency)} locale={locale} />
              </div>
            </div>
          </GridItem>
        ))}
      </Grid>

      <DataTable
        columns={columns}
        data={treasuries}
        getRowKey={(t) => t.id}
        loading={loading}
        searchPlaceholder={isAr ? 'ابحث في الخزائن والبنوك...' : 'Search treasuries...'}
        emptyTitle={isAr ? 'لا توجد خزائن بعد' : 'No treasury accounts'}
      />

      {/* Add Treasury Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>{isAr ? 'إضافة خزينة أو حساب بنكي جديد' : 'Add Treasury / Bank Account'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label htmlFor="tr-type">{isAr ? 'النوع' : 'Account Type'}</Label>
                <select
                  id="tr-type"
                  value={type}
                  onChange={(e) => setType(e.target.value as 'cash' | 'bank' | 'mada_wallet')}
                  className="h-10 rounded-brand border border-edge-strong bg-surface-card px-3 text-sm text-ink-primary"
                >
                  <option value="cash">{isAr ? 'صندوق / خزينة نقدية' : 'Cash Safe'}</option>
                  <option value="bank">{isAr ? 'حساب بنكي' : 'Bank Account'}</option>
                  <option value="mada_wallet">{isAr ? 'محفظة / تسوية مدى' : 'Mada / Digital Wallet'}</option>
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="tr-ar" required>
                  {isAr ? 'الاسم (عربي)' : 'Name (Arabic)'}
                </Label>
                <Input id="tr-ar" value={nameAr} onChange={(e) => setNameAr(e.target.value)} required />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="tr-en" required>
                  {isAr ? 'الاسم (إنجليزي)' : 'Name (English)'}
                </Label>
                <Input id="tr-en" dir="ltr" value={nameEn} onChange={(e) => setNameEn(e.target.value)} required />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="tr-bank">{isAr ? 'اسم البنك (اختياري)' : 'Bank Name'}</Label>
                <Input id="tr-bank" value={bankName} onChange={(e) => setBankName(e.target.value)} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="tr-iban">{isAr ? 'رقم الحساب البنكي الدولي (آيبان)' : 'IBAN'}</Label>
                <Input id="tr-iban" dir="ltr" placeholder="SA..." value={iban} onChange={(e) => setIban(e.target.value)} />
              </div>
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label htmlFor="tr-open">
                  {isAr ? 'الرصيد الافتتاحي (اختياري — يولّد قيد افتتاحي تلقائياً)' : 'Opening Balance (optional, auto-posts opening entry)'}
                </Label>
                <Input
                  id="tr-open"
                  type="number"
                  step="0.0001"
                  min="0"
                  dir="ltr"
                  className="tabular-nums"
                  placeholder="0.0000"
                  value={openingBalance}
                  onChange={(e) => setOpeningBalance(e.target.value)}
                />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" loading={saving}>
                {isAr ? 'حفظ وإنشاء الحساب' : 'Save Treasury'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Internal Transfer Dialog */}
      <Dialog open={transferOpen} onOpenChange={setTransferOpen}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>{isAr ? 'تحويل داخلي بين الخزائن والبنوك' : 'Internal Treasury Transfer'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleTransfer} className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="xf-from" required>
                  {isAr ? 'من حساب (المصدر)' : 'From Account'}
                </Label>
                <select
                  id="xf-from"
                  value={fromId}
                  onChange={(e) => setFromId(e.target.value)}
                  className="h-10 rounded-brand border border-edge-strong bg-surface-card px-3 text-sm text-ink-primary"
                  required
                >
                  {treasuries.map((t) => (
                    <option key={t.id} value={t.id}>
                      {isAr ? t.name_ar : t.name_en} ({t.balance})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="xf-to" required>
                  {isAr ? 'إلى حساب (الوجهة)' : 'To Account'}
                </Label>
                <select
                  id="xf-to"
                  value={toId}
                  onChange={(e) => setToId(e.target.value)}
                  className="h-10 rounded-brand border border-edge-strong bg-surface-card px-3 text-sm text-ink-primary"
                  required
                >
                  {treasuries.map((t) => (
                    <option key={t.id} value={t.id}>
                      {isAr ? t.name_ar : t.name_en} ({t.balance})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="xf-amount" required>
                    {isAr ? 'المبلغ' : 'Amount'}
                  </Label>
                  <Input
                    id="xf-amount"
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    dir="ltr"
                    className="tabular-nums"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="xf-date" required>
                    {isAr ? 'التاريخ' : 'Transfer Date'}
                  </Label>
                  <Input
                    id="xf-date"
                    type="date"
                    value={transferDate}
                    onChange={(e) => setTransferDate(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="xf-desc">{isAr ? 'البيان' : 'Description'}</Label>
                <Input
                  id="xf-desc"
                  value={transferDesc}
                  onChange={(e) => setTransferDesc(e.target.value)}
                  placeholder={isAr ? 'تغذية الصندوق النقدي' : 'Cash float transfer'}
                />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTransferOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" loading={transferring}>
                {isAr ? 'تنفيذ وترحيل التحويل' : 'Execute & Post Transfer'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
