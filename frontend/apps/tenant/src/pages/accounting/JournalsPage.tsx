import * as React from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FileSpreadsheet,
  MessageSquare,
  Plus,
  RotateCcw,
  Scale,
  Send,
  Trash2,
} from 'lucide-react';
import { formatHumanDate, normalizeAppLocale, toDecimal } from '@accounting/shared';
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
  Input,
  Label,
  PageHeader,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SmartSelect,
  SmartStatButtons,
  StatusRibbon,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  notify,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import { DocumentChatter } from '../../components/DocumentChatter';
import { useTenantAuth } from '../../context/TenantAuthContext';
import {
  asGccCurrency,
  tenantApi,
  type AccountDto,
  type CostCenterDto,
  type JournalEntryDto,
  type PaginationMeta,
  type TrialBalanceDto,
} from '../../lib/api';

interface DraftLine {
  uid: string;
  account_id: string | null;
  cost_center_id?: string | null;
  description: string;
  debit: string;
  credit: string;
}

function makeLine(idx: number): DraftLine {
  return {
    uid: `line-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    account_id: null,
    description: '',
    debit: '',
    credit: '',
  };
}

export function JournalsPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const { bootstrap, hasPermission, isReadOnly } = useTenantAuth();
  const isAr = direction === 'rtl';
  const appLocale = normalizeAppLocale(direction);
  const locale = isAr ? 'ar-SA' : 'en-US';
  const currency = asGccCurrency(bootstrap?.tenant.currency);

  const canManage = hasPermission('accounting.journals.manage') && !isReadOnly;
  const canPost = hasPermission('accounting.journals.post') && !isReadOnly;

  const [journals, setJournals] = React.useState<JournalEntryDto[]>([]);
  const [meta, setMeta] = React.useState<PaginationMeta | null>(null);
  const [page, setPage] = React.useState(1);
  const [perPage, setPerPage] = React.useState(15);
  const [accounts, setAccounts] = React.useState<AccountDto[]>([]);
  const [costCenters, setCostCenters] = React.useState<CostCenterDto[]>([]);
  const [trialBalance, setTrialBalance] = React.useState<TrialBalanceDto | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [tbFromDate, setTbFromDate] = React.useState('');
  const [tbToDate, setTbToDate] = React.useState('');

  // Create Manual Journal Dialog
  const [createOpen, setCreateOpen] = React.useState(false);
  const [entryDate, setEntryDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = React.useState('');
  const [reference, setReference] = React.useState('');
  const [lines, setLines] = React.useState<DraftLine[]>(() => [makeLine(1), makeLine(2)]);
  const [submitting, setSubmitting] = React.useState(false);

  // Selected Journal Details Sheet
  const [selectedJournal, setSelectedJournal] = React.useState<JournalEntryDto | null>(null);
  const [postingId, setPostingId] = React.useState<string | null>(null);

  // Reversal Dialog
  const [reverseOpen, setReverseOpen] = React.useState(false);
  const [reversalDate, setReversalDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [reversalReason, setReversalReason] = React.useState('');
  const [reversing, setReversing] = React.useState(false);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      const [jRes, aRes, tbRes, ccRes] = await Promise.all([
        tenantApi.listJournals({ page, per_page: perPage }),
        tenantApi.listAccounts({ postable_only: true }),
        tenantApi.getTrialBalance(),
        tenantApi.listCostCenters({ is_active: true }).catch(() => ({ cost_centers: [] })),
      ]);
      setJournals(jRes.journals);
      setMeta(jRes.meta ?? null);
      setAccounts(aRes.accounts);
      setCostCenters(ccRes.cost_centers);
      setTrialBalance(tbRes);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تحميل القيود' : 'Failed to load journals');
    } finally {
      setLoading(false);
    }
  }, [page, perPage, isAr]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const reloadTrialBalance = async (): Promise<void> => {
    try {
      const tb = await tenantApi.getTrialBalance({
        from_date: tbFromDate || undefined,
        to_date: tbToDate || undefined,
      });
      setTrialBalance(tb);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Trial balance error');
    }
  };

  const accountOptions = React.useMemo(
    () =>
      accounts.map((a) => ({
        value: a.id,
        label: `${a.code} — ${isAr ? a.name_ar : a.name_en}`,
        subtitle: `${a.type} • ${isAr ? a.name_en : a.name_ar}`,
        keywords: `${a.code} ${a.name_ar} ${a.name_en}`,
      })),
    [accounts, isAr]
  );

  // Live exact decimal.js balance calculation (zero FLOAT!)
  const totals = React.useMemo(() => {
    let totalDebit = toDecimal(0);
    let totalCredit = toDecimal(0);
    let validLines = 0;

    for (const line of lines) {
      const d = line.debit.trim() ? toDecimal(line.debit) : toDecimal(0);
      const c = line.credit.trim() ? toDecimal(line.credit) : toDecimal(0);
      totalDebit = totalDebit.plus(d);
      totalCredit = totalCredit.plus(c);
      if (line.account_id && ((d.gt(0) && c.eq(0)) || (c.gt(0) && d.eq(0)))) {
        validLines++;
      }
    }

    const diff = totalDebit.minus(totalCredit);
    const isBalanced = totalDebit.gt(0) && diff.eq(0) && validLines >= 2 && validLines === lines.length;

    return {
      totalDebit: totalDebit.toFixed(4),
      totalCredit: totalCredit.toFixed(4),
      diff: diff.toFixed(4),
      isBalanced,
    };
  }, [lines]);

  const updateLine = (uid: string, patch: Partial<DraftLine>): void => {
    setLines((prev) => prev.map((l) => (l.uid === uid ? { ...l, ...patch } : l)));
  };

  const handleSaveJournal = async (postImmediately: boolean): Promise<void> => {
    if (!totals.isBalanced || !description.trim()) {
      return;
    }

    setSubmitting(true);
    try {
      const res = await tenantApi.createJournal({
        entry_date: entryDate,
        description: description.trim(),
        reference: reference.trim() || undefined,
        post_immediately: postImmediately,
        lines: lines.map((l) => ({
          account_id: l.account_id!,
          ...(l.cost_center_id ? { cost_center_id: l.cost_center_id } : {}),
          description: l.description.trim() || undefined,
          debit: l.debit.trim() ? toDecimal(l.debit).toFixed(4) : '0.0000',
          credit: l.credit.trim() ? toDecimal(l.credit).toFixed(4) : '0.0000',
        })),
      });

      notify.success(
        postImmediately
          ? isAr
            ? `تم إنشاء وترحيل القيد ${res.journal.entry_number} بنجاح`
            : `Journal ${res.journal.entry_number} posted`
          : isAr
            ? `تم حفظ المسودة ${res.journal.entry_number}`
            : `Draft ${res.journal.entry_number} saved`
      );
      setCreateOpen(false);
      setDescription('');
      setReference('');
      setLines([makeLine(1), makeLine(2)]);
      await loadData();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر حفظ القيد' : 'Save failed');
    } finally {
      setSubmitting(false);
    }
  };

  const openDetails = async (entry: JournalEntryDto): Promise<void> => {
    try {
      const res = await tenantApi.getJournal(entry.id);
      setSelectedJournal(res.journal);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر فتح القيد' : 'Failed to load journal');
    }
  };

  const handlePostDraft = async (journal: JournalEntryDto): Promise<void> => {
    setPostingId(journal.id);
    try {
      const res = await tenantApi.postJournal(journal.id);
      notify.success(
        isAr
          ? `تم ترحيل القيد ${res.journal.entry_number} وأصبح غير قابل للتعديل`
          : `Journal ${res.journal.entry_number} posted`
      );
      await loadData();
      await openDetails(res.journal);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر الترحيل' : 'Post failed');
    } finally {
      setPostingId(null);
    }
  };

  const handleReverse = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!selectedJournal || !reversalReason.trim()) return;
    setReversing(true);
    try {
      const res = await tenantApi.reverseJournal(selectedJournal.id, {
        reversal_date: reversalDate,
        reason: reversalReason.trim(),
      });
      notify.success(
        isAr
          ? `تم عكس القيد بنجاح عبر القيد ${res.reversal_journal.entry_number}`
          : `Entry reversed via ${res.reversal_journal.entry_number}`
      );
      setReverseOpen(false);
      setReversalReason('');
      await loadData();
      await openDetails(selectedJournal);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر عكس القيد' : 'Reversal failed');
    } finally {
      setReversing(false);
    }
  };

  const journalColumns: Array<DataTableColumn<JournalEntryDto>> = [
    {
      key: 'entry_number',
      header: isAr ? 'رقم القيد' : 'Entry #',
      sortable: true,
      cell: (row) => <span className="font-mono text-xs font-semibold">{row.entry_number}</span>,
    },
    {
      key: 'entry_date',
      header: isAr ? 'التاريخ' : 'Date',
      sortable: true,
      cell: (row) => <span className="tabular-nums">{row.entry_date}</span>,
    },
    {
      key: 'description',
      header: isAr ? 'البيان' : 'Description',
      cell: (row) => (
        <div className="max-w-xs truncate">
          <p className="truncate font-medium text-ink-primary">{row.description}</p>
          <p className="text-[11px] text-ink-muted">{row.source_type}</p>
        </div>
      ),
    },
    {
      key: 'total_debit',
      header: isAr ? 'الإجمالي' : 'Amount',
      numeric: true,
      cell: (row) => (
        <FinancialAmount amount={row.total_debit} currency={asGccCurrency(row.currency || currency)} locale={locale} />
      ),
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (row) => (
        <Badge
          variant={
            row.status === 'posted'
              ? 'success'
              : row.status === 'reversed'
                ? 'warning'
                : 'default'
          }
        >
          {row.status === 'posted'
            ? isAr
              ? 'مرحّل'
              : 'Posted'
            : row.status === 'reversed'
              ? isAr
                ? 'معكوس'
                : 'Reversed'
              : isAr
                ? 'مسودة'
                : 'Draft'}
        </Badge>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={isAr ? 'القيود اليومية وميزان المراجعة' : 'Journal Entries & Trial Balance'}
        subtitle={
          isAr
            ? 'محرك قيد مزدوج آلي يضمن توازن الدفاتر ويحمي القيود المرحّلة من التعديل والحذف'
            : 'Automated double-entry general ledger enforcing balanced books and immutable posted entries'
        }
        actions={
          canManage && (
            <Button onClick={() => setCreateOpen(true)} data-testid="new-journal-btn">
              <Plus className="h-4 w-4" />
              <span>{isAr ? 'قيد يدوي جديد' : 'New Manual Journal'}</span>
            </Button>
          )
        }
      />

      <Tabs defaultValue="journals">
        <TabsList>
          <TabsTrigger value="journals">
            <BookOpen className="me-1.5 h-4 w-4" />
            <span>{isAr ? 'دفتر اليومية' : 'Journal Entries'}</span>
          </TabsTrigger>
          <TabsTrigger value="trial-balance">
            <Scale className="me-1.5 h-4 w-4" />
            <span>{isAr ? 'ميزان المراجعة' : 'Trial Balance'}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="journals">
          <DataTable
            columns={journalColumns}
            data={journals}
            getRowKey={(j) => j.id}
            loading={loading}
            searchPlaceholder={isAr ? 'ابحث برقم أو بيان القيد...' : 'Search journal entries...'}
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
            emptyTitle={isAr ? 'لا توجد قيود محاسبية بعد' : 'No journal entries yet'}
            onRowClick={(j) => void openDetails(j)}
          />
        </TabsContent>

        <TabsContent value="trial-balance" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3 rounded-brand border border-edge-subtle bg-surface-card p-4">
            <div className="flex flex-wrap items-end gap-2">
              <div className="flex flex-col gap-1">
                <Label className="text-xs">{isAr ? 'من تاريخ' : 'From Date'}</Label>
                <Input type="date" value={tbFromDate} onChange={(e) => setTbFromDate(e.target.value)} />
              </div>
              <div className="flex flex-col gap-1">
                <Label className="text-xs">{isAr ? 'إلى تاريخ' : 'To Date'}</Label>
                <Input type="date" value={tbToDate} onChange={(e) => setTbToDate(e.target.value)} />
              </div>
              <Button variant="outline" size="sm" onClick={() => void reloadTrialBalance()}>
                {isAr ? 'تحديث الميزان' : 'Refresh'}
              </Button>
            </div>

            {trialBalance && (
              <Badge variant={trialBalance.is_balanced ? 'success' : 'danger'}>
                {trialBalance.is_balanced ? (
                  <CheckCircle2 className="me-1 h-3.5 w-3.5" />
                ) : (
                  <AlertTriangle className="me-1 h-3.5 w-3.5" />
                )}
                {trialBalance.is_balanced
                  ? isAr
                    ? 'ميزان المراجعة متوازن 100%'
                    : 'Trial Balance 100% Balanced'
                  : isAr
                    ? 'عدم توازن'
                    : 'Out of Balance'}
              </Badge>
            )}
          </div>

          <div className="overflow-hidden rounded-brand border border-edge-subtle bg-surface-card">
            <div className="overflow-auto">
              <table className="w-full border-collapse text-sm">
                <thead className="border-b border-edge-subtle bg-surface-muted text-xs font-semibold text-ink-secondary">
                  <tr>
                    <th className="px-4 py-2.5 text-start">{isAr ? 'الرمز' : 'Code'}</th>
                    <th className="px-4 py-2.5 text-start">{isAr ? 'الحساب' : 'Account'}</th>
                    <th className="px-4 py-2.5 text-end">{isAr ? 'حركة مدين' : 'Period Dr'}</th>
                    <th className="px-4 py-2.5 text-end">{isAr ? 'حركة دائن' : 'Period Cr'}</th>
                    <th className="px-4 py-2.5 text-end">{isAr ? 'رصيد مدين' : 'Debit Bal'}</th>
                    <th className="px-4 py-2.5 text-end">{isAr ? 'رصيد دائن' : 'Credit Bal'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-edge-subtle">
                  {trialBalance?.rows.map((r) => (
                    <tr key={r.account_id} className="hover:bg-surface-muted/40">
                      <td className="px-4 py-2.5 font-mono text-xs tabular-nums">{r.code}</td>
                      <td className="px-4 py-2.5 text-start font-medium">
                        {isAr ? r.name_ar : r.name_en}
                      </td>
                      <td className="px-4 py-2.5 text-end tabular-nums">{r.total_debit}</td>
                      <td className="px-4 py-2.5 text-end tabular-nums">{r.total_credit}</td>
                      <td className="px-4 py-2.5 text-end font-semibold tabular-nums">{r.debit_balance}</td>
                      <td className="px-4 py-2.5 text-end font-semibold tabular-nums">{r.credit_balance}</td>
                    </tr>
                  ))}
                </tbody>
                {trialBalance && (
                  <tfoot className="border-t-2 border-edge-strong bg-surface-muted/70 font-bold">
                    <tr>
                      <td colSpan={2} className="px-4 py-3 text-start">
                        {isAr ? 'الإجمالي الكلي' : 'Grand Totals'}
                      </td>
                      <td className="px-4 py-3 text-end tabular-nums">{trialBalance.totals.total_debit}</td>
                      <td className="px-4 py-3 text-end tabular-nums">{trialBalance.totals.total_credit}</td>
                      <td className="px-4 py-3 text-end tabular-nums">{trialBalance.totals.debit_balance}</td>
                      <td className="px-4 py-3 text-end tabular-nums">{trialBalance.totals.credit_balance}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* Create Manual Journal Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent size="xl">
          <DialogHeader>
            <DialogTitle>{isAr ? 'إنشاء قيد يومي يدوي' : 'New Manual Journal Entry'}</DialogTitle>
          </DialogHeader>

          <DialogBody className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="flex flex-col gap-1">
                <Label htmlFor="je-date" required>
                  {isAr ? 'تاريخ القيد' : 'Entry Date'}
                </Label>
                <Input
                  id="je-date"
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  required
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="je-ref">{isAr ? 'المرجع (اختياري)' : 'Reference'}</Label>
                <Input
                  id="je-ref"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="REF-001"
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="je-desc" required>
                  {isAr ? 'بيان القيد' : 'Description'}
                </Label>
                <Input
                  id="je-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={isAr ? 'وصف العملية المحاسبية' : 'Accounting entry description'}
                  required
                />
              </div>
            </div>

            {/* Dynamic Double-Entry Lines Grid */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <Label required>{isAr ? 'سطور القيد المزدوج (مدين = دائن)' : 'Double-Entry Lines'}</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setLines((prev) => [...prev, makeLine(prev.length + 1)])}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{isAr ? 'إضافة سطر' : 'Add Line'}</span>
                </Button>
              </div>

              <div className="flex flex-col gap-2">
                {lines.map((line, idx) => (
                  <div
                    key={line.uid}
                    data-testid={`journal-line-${idx}`}
                    className="grid grid-cols-12 items-center gap-2 rounded-brand border border-edge-subtle bg-surface-muted/30 p-2"
                  >
                    <div className="col-span-12 md:col-span-5">
                      <SmartSelect
                        options={accountOptions}
                        value={line.account_id}
                        onChange={(val) => updateLine(line.uid, { account_id: val })}
                        placeholder={isAr ? `حساب السطر ${idx + 1}...` : `Line ${idx + 1} account...`}
                        aria-label={`Line ${idx + 1} account`}
                      />
                    </div>
                    <div className="col-span-12 md:col-span-2">
                      <Input
                        value={line.description}
                        onChange={(e) => updateLine(line.uid, { description: e.target.value })}
                        placeholder={isAr ? 'شرح السطر' : 'Line memo'}
                        aria-label={`Line ${idx + 1} memo`}
                      />
                    </div>
                    {costCenters.length > 0 && (
                      <div className="col-span-12 md:col-span-12">
                        <select
                          aria-label={`Line ${idx + 1} cost center`}
                          value={line.cost_center_id ?? ''}
                          onChange={(e) => updateLine(line.uid, { cost_center_id: e.target.value || null })}
                          className="h-8 w-full rounded-brand border border-edge-subtle bg-surface-card px-2 text-xs text-ink-secondary"
                        >
                          <option value="">{isAr ? 'مركز التكلفة (اختياري)...' : 'Cost center (optional)...'}</option>
                          {costCenters.map((cc) => (
                            <option key={cc.id} value={cc.id}>
                              {cc.code} — {isAr ? cc.name_ar : cc.name_en}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div className="col-span-5 md:col-span-2">
                      <Input
                        type="number"
                        step="0.0001"
                        min="0"
                        dir="ltr"
                        className="tabular-nums"
                        value={line.debit}
                        onChange={(e) =>
                          updateLine(line.uid, {
                            debit: e.target.value,
                            credit: e.target.value && Number(e.target.value) > 0 ? '' : line.credit,
                          })
                        }
                        placeholder={isAr ? 'مدين' : 'Debit'}
                        aria-label={`Line ${idx + 1} debit`}
                      />
                    </div>
                    <div className="col-span-5 md:col-span-2">
                      <Input
                        type="number"
                        step="0.0001"
                        min="0"
                        dir="ltr"
                        className="tabular-nums"
                        value={line.credit}
                        onChange={(e) =>
                          updateLine(line.uid, {
                            credit: e.target.value,
                            debit: e.target.value && Number(e.target.value) > 0 ? '' : line.debit,
                          })
                        }
                        placeholder={isAr ? 'دائن' : 'Credit'}
                        aria-label={`Line ${idx + 1} credit`}
                      />
                    </div>
                    <div className="col-span-2 md:col-span-1 flex justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={lines.length <= 2}
                        onClick={() => setLines((prev) => prev.filter((x) => x.uid !== line.uid))}
                        aria-label="Remove line"
                        className="text-red-600 dark:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Exact Decimal Balance Summary */}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-brand border border-edge-subtle bg-surface-card p-3 text-sm">
                <div className="flex flex-wrap items-center gap-4 tabular-nums">
                  <span>
                    {isAr ? 'إجمالي المدين:' : 'Total Debit:'}{' '}
                    <strong data-testid="journal-total-debit">{totals.totalDebit}</strong>
                  </span>
                  <span>
                    {isAr ? 'إجمالي الدائن:' : 'Total Credit:'}{' '}
                    <strong data-testid="journal-total-credit">{totals.totalCredit}</strong>
                  </span>
                  <span>
                    {isAr ? 'الفرق:' : 'Diff:'}{' '}
                    <strong data-testid="journal-diff">{totals.diff}</strong>
                  </span>
                </div>
                <Badge
                  data-testid="journal-balance-status"
                  variant={totals.isBalanced ? 'success' : 'danger'}
                >
                  {totals.isBalanced
                    ? isAr
                      ? 'القيد متوازن وجاهز للترحيل'
                      : 'Balanced & Ready'
                    : isAr
                      ? 'القيد غير متوازن'
                      : 'Unbalanced'}
                </Badge>
              </div>
            </div>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              data-testid="save-draft-journal-btn"
              loading={submitting}
              disabled={!totals.isBalanced || !description.trim()}
              onClick={() => void handleSaveJournal(false)}
            >
              {isAr ? 'حفظ كمسودة' : 'Save Draft'}
            </Button>
            {canPost && (
              <Button
                type="button"
                data-testid="post-journal-btn"
                loading={submitting}
                disabled={!totals.isBalanced || !description.trim()}
                onClick={() => void handleSaveJournal(true)}
              >
                <Send className="h-4 w-4 rtl:rotate-180" />
                <span>{isAr ? 'حفظ وترحيل القيد' : 'Save & Post'}</span>
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Journal Details Sheet */}
      <Sheet open={selectedJournal !== null} onOpenChange={(o) => !o && setSelectedJournal(null)}>
        <SheetContent side="end" size="2xl">
          {selectedJournal && (
            <>
              <SheetHeader>
                <SheetTitle>{selectedJournal.entry_number}</SheetTitle>
                <SheetDescription>
                  {formatHumanDate(selectedJournal.entry_date, appLocale)} • {selectedJournal.description}
                </SheetDescription>
              </SheetHeader>

              <SheetBody className="flex flex-col gap-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <StatusRibbon
                    currentStepId={selectedJournal.status}
                    steps={[
                      { id: 'draft', label: isAr ? 'مسودة' : 'Draft' },
                      { id: 'posted', label: isAr ? 'مرحّل' : 'Posted' },
                      { id: 'reversed', label: isAr ? 'معكوس' : 'Reversed' },
                    ]}
                  />

                  <div className="flex items-center gap-2">
                    {selectedJournal.status === 'draft' && canPost && (
                      <Button
                        size="sm"
                        loading={postingId === selectedJournal.id}
                        onClick={() => void handlePostDraft(selectedJournal)}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{isAr ? 'ترحيل القيد' : 'Post Entry'}</span>
                      </Button>
                    )}

                    {selectedJournal.status === 'posted' && canPost && (
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => {
                          setReversalDate(new Date().toISOString().slice(0, 10));
                          setReversalReason('');
                          setReverseOpen(true);
                        }}
                      >
                        <RotateCcw className="h-4 w-4" />
                        <span>{isAr ? 'عكس القيد المحاسبي' : 'Reverse Entry'}</span>
                      </Button>
                    )}
                  </div>
                </div>

                <SmartStatButtons
                  items={[
                    {
                      id: 'lines',
                      label: isAr ? 'عدد السطور' : 'Lines',
                      value: selectedJournal.lines?.length ?? 0,
                      icon: <FileSpreadsheet className="h-4 w-4" />,
                    },
                    {
                      id: 'total',
                      label: isAr ? 'إجمالي القيد' : 'Total',
                      value: (
                        <FinancialAmount
                          amount={selectedJournal.total_debit}
                          currency={asGccCurrency(selectedJournal.currency || currency)}
                          locale={locale}
                        />
                      ),
                      icon: <Scale className="h-4 w-4" />,
                    },
                    {
                      id: 'chatter',
                      label: isAr ? 'سجل المتابعة' : 'Activity Notes',
                      value: selectedJournal.chatter_count ?? 0,
                      icon: <MessageSquare className="h-4 w-4" />,
                    },
                  ]}
                />

                {/* Lines Table */}
                <div className="overflow-auto rounded-brand border border-edge-subtle">
                  <table className="w-full border-collapse text-xs">
                    <thead className="bg-surface-muted text-ink-secondary">
                      <tr>
                        <th className="px-3 py-2 text-start">{isAr ? 'الحساب' : 'Account'}</th>
                        <th className="px-3 py-2 text-start">{isAr ? 'البيان' : 'Memo'}</th>
                        <th className="px-3 py-2 text-end">{isAr ? 'مدين' : 'Debit'}</th>
                        <th className="px-3 py-2 text-end">{isAr ? 'دائن' : 'Credit'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-edge-subtle">
                      {(selectedJournal.lines ?? []).map((line) => (
                        <tr key={line.id}>
                          <td className="px-3 py-2 text-start font-medium">
                            <span className="font-mono text-ink-muted">{line.account?.code}</span>{' '}
                            {isAr ? line.account?.name_ar : line.account?.name_en}
                          </td>
                          <td className="px-3 py-2 text-start text-ink-secondary">
                            {line.description || '—'}
                          </td>
                          <td className="px-3 py-2 text-end tabular-nums">{line.base_debit}</td>
                          <td className="px-3 py-2 text-end tabular-nums">{line.base_credit}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Integrated Odoo DocumentChatter for Journal Entry */}
                <DocumentChatter
                  entityType="journal_entry"
                  entityId={selectedJournal.id}
                  isReadOnly={isReadOnly}
                  canUploadFiles={hasPermission('files.upload')}
                />
              </SheetBody>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Reversal Dialog */}
      <Dialog open={reverseOpen} onOpenChange={setReverseOpen}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>{isAr ? 'إنشاء قيد عكسي' : 'Reverse Posted Journal Entry'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleReverse} className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="flex flex-col gap-4">
              <p className="text-xs text-ink-secondary">
                {isAr
                  ? 'لا يمكن حذف أو تعديل القيد المرحّل. سيتم توليد قيد مرآة عكسي تلقائياً وربطه بالقيد الأصلي.'
                  : 'Posted journals are immutable. A mirror reversal entry will be created and linked automatically.'}
              </p>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="rev-date" required>
                  {isAr ? 'تاريخ القيد العكسي' : 'Reversal Date'}
                </Label>
                <Input
                  id="rev-date"
                  type="date"
                  value={reversalDate}
                  onChange={(e) => setReversalDate(e.target.value)}
                  required
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="rev-reason" required>
                  {isAr ? 'سبب العكس' : 'Reversal Reason'}
                </Label>
                <Textarea
                  id="rev-reason"
                  rows={3}
                  value={reversalReason}
                  onChange={(e) => setReversalReason(e.target.value)}
                  required
                />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setReverseOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" variant="destructive" loading={reversing}>
                {isAr ? 'تأكيد وعكس القيد' : 'Confirm Reversal'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
