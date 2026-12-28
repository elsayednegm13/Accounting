import * as React from 'react';
import { BookOpen, FolderTree, Layers, Plus, Search, Sparkles } from 'lucide-react';
import { getAccountTypeLabel, normalizeAppLocale } from '@accounting/shared';
import {
  Badge,
  Button,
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
  Skeleton,
  SmartSelect,
  StyledSelect,
  SwitchCard,
  cn,
  notify,
  useAccountingUi,
} from '@accounting/ui';
import { useTenantAuth } from '../../context/TenantAuthContext';
import {
  asGccCurrency,
  tenantApi,
  type AccountDto,
  type AccountLedgerDto,
  type AccountType,
  type CoaTemplate,
} from '../../lib/api';

const TYPE_FILTERS: Array<{ value: 'all' | AccountType; ar: string; en: string }> = [
  { value: 'all', ar: 'الكل', en: 'All' },
  { value: 'asset', ar: 'الأصول', en: 'Assets' },
  { value: 'liability', ar: 'الالتزامات', en: 'Liabilities' },
  { value: 'equity', ar: 'حقوق الملكية', en: 'Equity' },
  { value: 'revenue', ar: 'الإيرادات', en: 'Revenue' },
  { value: 'expense', ar: 'المصروفات', en: 'Expenses' },
];

const TEMPLATES: Array<{ value: CoaTemplate; ar: string; en: string }> = [
  { value: 'services_startup', ar: 'قالب الشركات الناشئة والخدمات', en: 'Services & Startup' },
  { value: 'retail_pos', ar: 'قالب التجزئة ونقاط البيع', en: 'Retail & Point of Sale' },
  { value: 'fnb_restaurant', ar: 'قالب المطاعم والكافيهات', en: 'Restaurants & Cafes' },
];

export function ChartOfAccountsPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const { bootstrap, hasPermission, isReadOnly } = useTenantAuth();
  const isAr = direction === 'rtl';
  const isArRef = React.useRef(isAr);
  isArRef.current = isAr;
  const appLocale = normalizeAppLocale(direction);
  const locale = isAr ? 'ar-SA' : 'en-US';
  const currency = asGccCurrency(bootstrap?.tenant.currency);
  const canManage = hasPermission('accounting.coa.manage') && !isReadOnly;

  const [accounts, setAccounts] = React.useState<AccountDto[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [typeFilter, setTypeFilter] = React.useState<'all' | AccountType>('all');
  const [search, setSearch] = React.useState('');

  // Create Account Dialog
  const [createOpen, setCreateOpen] = React.useState(false);
  const [parentId, setParentId] = React.useState<string | null>(null);
  const [code, setCode] = React.useState('');
  const [nameAr, setNameAr] = React.useState('');
  const [nameEn, setNameEn] = React.useState('');
  const [type, setType] = React.useState<AccountType>('expense');
  const [isGroup, setIsGroup] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  // Template Dialog
  const [templateOpen, setTemplateOpen] = React.useState(false);
  const [selectedTemplate, setSelectedTemplate] = React.useState<CoaTemplate>('services_startup');
  const [applyingTemplate, setApplyingTemplate] = React.useState(false);

  // Ledger Sheet
  const [ledgerAccount, setLedgerAccount] = React.useState<AccountDto | null>(null);
  const [ledgerData, setLedgerData] = React.useState<AccountLedgerDto | null>(null);
  const [ledgerLoading, setLedgerLoading] = React.useState(false);
  const [fromDate, setFromDate] = React.useState('');
  const [toDate, setToDate] = React.useState('');

  const loadAccounts = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await tenantApi.listAccounts();
      setAccounts(res.accounts);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isArRef.current ? 'تعذر تحميل الشجرة' : 'Failed to load COA');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const depthById = React.useMemo(() => {
    const byId = new Map<string, AccountDto>();
    accounts.forEach((a) => byId.set(a.id, a));
    const map = new Map<string, number>();

    const computeDepth = (acc: AccountDto): number => {
      if (map.has(acc.id)) return map.get(acc.id)!;
      if (!acc.parent_id || !byId.has(acc.parent_id)) {
        map.set(acc.id, 0);
        return 0;
      }
      const d = Math.min(4, computeDepth(byId.get(acc.parent_id)!) + 1);
      map.set(acc.id, d);
      return d;
    };

    accounts.forEach((a) => computeDepth(a));
    return map;
  }, [accounts]);

  const filteredAccounts = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((a) => {
      if (typeFilter !== 'all' && a.type !== typeFilter) return false;
      if (!q) return true;
      return (
        a.code.toLowerCase().includes(q) ||
        a.name_ar.toLowerCase().includes(q) ||
        a.name_en.toLowerCase().includes(q)
      );
    });
  }, [accounts, search, typeFilter]);

  const groupOptions = React.useMemo(
    () =>
      accounts
        .filter((a) => a.is_group)
        .map((a) => ({
          value: a.id,
          label: `${a.code} — ${isAr ? a.name_ar : a.name_en}`,
          subtitle: isAr ? a.name_en : a.name_ar,
          keywords: `${a.code} ${a.name_ar} ${a.name_en}`,
        })),
    [accounts, isAr]
  );

  const openLedger = async (account: AccountDto, f?: string, t?: string): Promise<void> => {
    if (account.is_group) return;
    setLedgerAccount(account);
    setLedgerLoading(true);
    try {
      const res = await tenantApi.getAccountLedger(account.id, {
        from_date: f || undefined,
        to_date: t || undefined,
      });
      setLedgerData(res);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تحميل كشف الحساب' : 'Ledger load failed');
    } finally {
      setLedgerLoading(false);
    }
  };

  const handleCreateAccount = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSaving(true);
    try {
      await tenantApi.createAccount({
        parent_id: parentId,
        code: code.trim(),
        name_ar: nameAr.trim(),
        name_en: nameEn.trim(),
        type,
        is_group: isGroup,
      });
      notify.success(isAr ? 'تم إضافة الحساب إلى الشجرة' : 'Account added to Chart of Accounts');
      setCreateOpen(false);
      setCode('');
      setNameAr('');
      setNameEn('');
      setParentId(null);
      setIsGroup(false);
      await loadAccounts();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر إنشاء الحساب' : 'Create failed');
    } finally {
      setSaving(false);
    }
  };

  const handleApplyTemplate = async (): Promise<void> => {
    setApplyingTemplate(true);
    try {
      const res = await tenantApi.applyCoaTemplate(selectedTemplate);
      notify.success(
        isAr
          ? `تم تطبيق القالب بنجاح (حسابات جديدة: ${res.created}، الإجمالي: ${res.total})`
          : `Template applied (${res.created} new accounts, ${res.total} total)`
      );
      setTemplateOpen(false);
      await loadAccounts();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'فشل تطبيق القالب' : 'Template apply failed');
    } finally {
      setApplyingTemplate(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={isAr ? 'شجرة الحسابات الذكية' : 'Smart Chart of Accounts'}
        subtitle={
          isAr
            ? 'دليل حسابات معتمد ومتكامل مع أرصدة لحظية وكشف حساب تفصيلي لكل حساب فرعي'
            : 'Comprehensive hierarchical Chart of Accounts with live ledger balances and drill-down'
        }
        actions={
          canManage && (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={() => setTemplateOpen(true)}>
                <Sparkles className="h-4 w-4" />
                <span>{isAr ? 'تطبيق قالب نشاط' : 'Apply Sector Template'}</span>
              </Button>
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" />
                <span>{isAr ? 'إضافة حساب' : 'Add Account'}</span>
              </Button>
            </div>
          )
        }
      />

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {TYPE_FILTERS.map((f) => (
            <Button
              key={f.value}
              size="sm"
              variant={typeFilter === f.value ? 'primary' : 'outline'}
              onClick={() => setTypeFilter(f.value)}
            >
              {isAr ? f.ar : f.en}
            </Button>
          ))}
        </div>

        <div className="w-full sm:max-w-xs">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isAr ? 'ابحث برقم أو اسم الحساب...' : 'Search by code or name...'}
            startAddon={<Search className="h-4 w-4" />}
          />
        </div>
      </div>

      {/* Hierarchical Table */}
      <div className="overflow-hidden rounded-brand border border-edge-subtle bg-surface-card">
        <div className="max-h-[600px] overflow-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-10 border-b border-edge-subtle bg-surface-muted text-xs font-semibold text-ink-secondary">
              <tr>
                <th className="px-4 py-2.5 text-start">{isAr ? 'الرمز' : 'Code'}</th>
                <th className="px-4 py-2.5 text-start">{isAr ? 'اسم الحساب' : 'Account Name'}</th>
                <th className="px-4 py-2.5 text-start">{isAr ? 'التصنيف' : 'Type'}</th>
                <th className="px-4 py-2.5 text-end">{isAr ? 'الرصيد الحالي' : 'Balance'}</th>
                <th className="px-4 py-2.5 text-end">{isAr ? 'كشف الحساب' : 'Ledger'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-edge-subtle">
              {loading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={5} className="px-4 py-3">
                      <Skeleton className="h-5 w-full" />
                    </td>
                  </tr>
                ))
              ) : (
                filteredAccounts.map((acc) => {
                  const depth = depthById.get(acc.id) ?? 0;
                  return (
                    <tr
                      key={acc.id}
                      onClick={() => !acc.is_group && void openLedger(acc)}
                      className={cn(
                        'transition-colors',
                        acc.is_group
                          ? 'bg-surface-muted/40 font-semibold'
                          : 'cursor-pointer hover:bg-surface-muted/60'
                      )}
                    >
                      <td className="px-4 py-2.5 font-mono text-xs tabular-nums">{acc.code}</td>
                      <td className="px-4 py-2.5 text-start">
                        <div
                          className="flex items-center gap-2"
                          style={{ paddingInlineStart: `${depth * 18}px` }}
                        >
                          {acc.is_group ? (
                            <FolderTree className="h-4 w-4 shrink-0 text-brand-primary" />
                          ) : (
                            <Layers className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-ink-primary">
                              {isAr ? acc.name_ar : acc.name_en}
                            </p>
                            <p className="truncate text-[11px] text-ink-muted">
                              {isAr ? acc.name_en : acc.name_ar}
                            </p>
                          </div>
                          {acc.is_system && (
                            <Badge variant="default" className="text-[10px]">
                              {isAr ? 'نظامي' : 'System'}
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant="info">{getAccountTypeLabel(acc.type, appLocale)}</Badge>
                      </td>
                      <td className="px-4 py-2.5 text-end tabular-nums">
                        {acc.is_group ? (
                          <span className="text-xs text-ink-muted">—</span>
                        ) : (
                          <FinancialAmount
                            amount={acc.balance ?? '0.0000'}
                            currency={asGccCurrency(acc.currency || currency)}
                            locale={locale}
                          />
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-end">
                        {!acc.is_group && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              void openLedger(acc);
                            }}
                          >
                            <BookOpen className="h-3.5 w-3.5" />
                            <span>{isAr ? 'كشف حساب' : 'Ledger'}</span>
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Account Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>{isAr ? 'إضافة حساب جديد إلى الشجرة' : 'Add Account to COA'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateAccount} className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label>{isAr ? 'الحساب الأب (اختياري)' : 'Parent Group Account'}</Label>
                <SmartSelect
                  options={groupOptions}
                  value={parentId}
                  onChange={(val) => {
                    setParentId(val);
                    const found = accounts.find((a) => a.id === val);
                    if (found) setType(found.type);
                  }}
                  placeholder={isAr ? 'ابحث واختر الحساب الأب...' : 'Search parent group account...'}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="acc-code" required>
                  {isAr ? 'رمز الحساب' : 'Account Code'}
                </Label>
                <Input
                  id="acc-code"
                  dir="ltr"
                  placeholder="5220"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="acc-type" required>
                  {isAr ? 'نوع الحساب' : 'Account Type'}
                </Label>
                <StyledSelect
                  id="acc-type"
                  value={type}
                  onChange={(e) => setType(e.target.value as AccountType)}
                >
                  {TYPE_FILTERS.filter((f) => f.value !== 'all').map((f) => (
                    <option key={f.value} value={f.value}>
                      {isAr ? f.ar : f.en}
                    </option>
                  ))}
                </StyledSelect>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="acc-ar" required>
                  {isAr ? 'اسم الحساب (عربي)' : 'Account Name (Arabic)'}
                </Label>
                <Input id="acc-ar" value={nameAr} onChange={(e) => setNameAr(e.target.value)} required />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="acc-en" required>
                  {isAr ? 'اسم الحساب (إنجليزي)' : 'Account Name (English)'}
                </Label>
                <Input id="acc-en" dir="ltr" value={nameEn} onChange={(e) => setNameEn(e.target.value)} required />
              </div>

              <div className="sm:col-span-2">
                <SwitchCard
                  checked={isGroup}
                  onCheckedChange={setIsGroup}
                  title={
                    isAr
                      ? 'حساب رئيسي تجميعي'
                      : 'Group / parent header account'
                  }
                  description={
                    isAr
                      ? 'لا يُسمح بالترحيل المحاسبي المباشر على الحسابات التجميعية'
                      : 'Non-postable parent header account'
                  }
                />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" loading={saving}>
                {isAr ? 'حفظ الحساب' : 'Save Account'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Apply Template Dialog */}
      <Dialog open={templateOpen} onOpenChange={setTemplateOpen}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>{isAr ? 'تطبيق قالب شجرة حسابات ذكي' : 'Apply Sector COA Template'}</DialogTitle>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-3">
            <p className="text-xs text-ink-secondary">
              {isAr
                ? 'تطبيق القالب آمن تماماً: يضيف الحسابات التخصصية الناقصة فقط دون تعديل أو تكرار أي حسابات حالية.'
                : 'Applying a template is completely safe: it adds missing sector accounts without duplicating existing ones.'}
            </p>
            {TEMPLATES.map((tpl) => (
              <label
                key={tpl.value}
                className={cn(
                  'flex items-center gap-3 rounded-brand border p-3 text-sm cursor-pointer transition-colors',
                  selectedTemplate === tpl.value
                    ? 'border-brand-primary bg-brand-primary-soft/40'
                    : 'border-edge-subtle hover:bg-surface-muted/40'
                )}
              >
                <input
                  type="radio"
                  name="coa-template"
                  checked={selectedTemplate === tpl.value}
                  onChange={() => setSelectedTemplate(tpl.value)}
                  className="h-4 w-4 accent-brand-primary"
                />
                <span className="font-medium text-ink-primary">{isAr ? tpl.ar : tpl.en}</span>
              </label>
            ))}
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTemplateOpen(false)}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button loading={applyingTemplate} onClick={() => void handleApplyTemplate()}>
              {isAr ? 'تطبيق القالب الآن' : 'Apply Template'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Account Ledger Sheet */}
      <Sheet open={ledgerAccount !== null} onOpenChange={(o) => !o && setLedgerAccount(null)}>
        <SheetContent side="end" size="xl">
          {ledgerAccount && (
            <>
              <SheetHeader>
                <SheetTitle>
                  {ledgerAccount.code} — {isAr ? ledgerAccount.name_ar : ledgerAccount.name_en}
                </SheetTitle>
                <SheetDescription>
                  {isAr ? 'كشف حساب تفصيلي بالرصيد التراكمي من دفتر الأستاذ المرحّل' : 'Account Ledger with exact running balance'}
                </SheetDescription>
              </SheetHeader>

              <SheetBody className="flex flex-col gap-4">
                <div className="flex flex-wrap items-end gap-2">
                  <div className="flex flex-col gap-1">
                    <Label className="text-xs">{isAr ? 'من تاريخ' : 'From'}</Label>
                    <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label className="text-xs">{isAr ? 'إلى تاريخ' : 'To'}</Label>
                    <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void openLedger(ledgerAccount, fromDate, toDate)}
                  >
                    {isAr ? 'تصفية' : 'Filter'}
                  </Button>
                </div>

                {ledgerLoading || !ledgerData ? (
                  <Skeleton className="h-48 w-full" />
                ) : (
                  <>
                    <div className="grid grid-cols-3 gap-3 rounded-brand border border-edge-subtle bg-surface-muted/40 p-3 text-start text-xs">
                      <div>
                        <p className="text-ink-muted">{isAr ? 'الرصيد الافتتاحي' : 'Opening'}</p>
                        <FinancialAmount amount={ledgerData.opening_balance} currency={currency} locale={locale} />
                      </div>
                      <div>
                        <p className="text-ink-muted">{isAr ? 'مدين / دائن' : 'Dr / Cr'}</p>
                        <span className="font-semibold tabular-nums">
                          {ledgerData.total_debit} / {ledgerData.total_credit}
                        </span>
                      </div>
                      <div>
                        <p className="text-ink-muted">{isAr ? 'الرصيد الختامي' : 'Closing'}</p>
                        <FinancialAmount amount={ledgerData.closing_balance} currency={currency} locale={locale} />
                      </div>
                    </div>

                    <div className="overflow-auto rounded-brand border border-edge-subtle">
                      <table className="w-full border-collapse text-xs">
                        <thead className="bg-surface-muted text-ink-secondary">
                          <tr>
                            <th className="px-3 py-2 text-start">{isAr ? 'التاريخ / القيد' : 'Date / Entry'}</th>
                            <th className="px-3 py-2 text-start">{isAr ? 'البيان' : 'Description'}</th>
                            <th className="px-3 py-2 text-end">{isAr ? 'مدين' : 'Debit'}</th>
                            <th className="px-3 py-2 text-end">{isAr ? 'دائن' : 'Credit'}</th>
                            <th className="px-3 py-2 text-end">{isAr ? 'الرصيد' : 'Balance'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-edge-subtle">
                          {ledgerData.movements.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="px-3 py-6 text-center text-ink-muted">
                                {isAr ? 'لا توجد حركات مرحّلة على هذا الحساب.' : 'No posted movements on this account.'}
                              </td>
                            </tr>
                          ) : (
                            ledgerData.movements.map((m) => (
                              <tr key={m.id}>
                                <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                                  <p className="font-mono font-semibold">{m.entry_number}</p>
                                  <p className="text-ink-muted">{m.entry_date}</p>
                                </td>
                                <td className="px-3 py-2 text-start">{m.description}</td>
                                <td className="px-3 py-2 text-end tabular-nums">{m.debit}</td>
                                <td className="px-3 py-2 text-end tabular-nums">{m.credit}</td>
                                <td className="px-3 py-2 text-end font-semibold tabular-nums">
                                  {m.running_balance}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </SheetBody>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
