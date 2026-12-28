import * as React from 'react';
import { formatLocalIsoDate } from '@accounting/shared';
import { ArrowDownLeft, ArrowUpRight, BookOpen, Handshake, Plus } from 'lucide-react';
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
  Grid,
  GridItem,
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
  SmartCombobox,
  notify,
  useAccountingUi,
} from '@accounting/ui';
import { DocumentChatter } from '../../components/DocumentChatter';
import { useTenantAuth } from '../../context/TenantAuthContext';
import {
  asGccCurrency,
  tenantApi,
  type AccountLedgerDto,
  type CompanyPartnerDto,
  type TreasuryAccountDto,
} from '../../lib/api';

export function PartnersPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const { bootstrap, hasPermission, isReadOnly } = useTenantAuth();
  const isAr = direction === 'rtl';
  const isArRef = React.useRef(isAr);
  isArRef.current = isAr;
  const locale = isAr ? 'ar-SA' : 'en-US';
  const currency = asGccCurrency(bootstrap?.tenant.currency);
  const canManage = hasPermission('accounting.partners.manage') && !isReadOnly;

  const [partners, setPartners] = React.useState<CompanyPartnerDto[]>([]);
  const [treasuries, setTreasuries] = React.useState<TreasuryAccountDto[]>([]);
  const [loading, setLoading] = React.useState(true);

  // Add Partner Dialog
  const [createOpen, setCreateOpen] = React.useState(false);
  const [nameAr, setNameAr] = React.useState('');
  const [nameEn, setNameEn] = React.useState('');
  const [nationalId, setNationalId] = React.useState('');
  const [ownership, setOwnership] = React.useState('50');
  const [savingPartner, setSavingPartner] = React.useState(false);

  // Movement Dialog (Contribution / Withdrawal)
  const [movementPartner, setMovementPartner] = React.useState<CompanyPartnerDto | null>(null);
  const [directionType, setDirectionType] = React.useState<'contribution' | 'withdrawal'>('contribution');
  const [treasuryId, setTreasuryId] = React.useState('');
  const [amount, setAmount] = React.useState('');
  const [entryDate, setEntryDate] = React.useState(() => formatLocalIsoDate());
  const [description, setDescription] = React.useState('');
  const [recording, setRecording] = React.useState(false);

  // Partner Details + Ledger + Chatter Sheet
  const [selectedPartner, setSelectedPartner] = React.useState<CompanyPartnerDto | null>(null);
  const [partnerLedger, setPartnerLedger] = React.useState<AccountLedgerDto | null>(null);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, tRes] = await Promise.all([
        tenantApi.listPartners(),
        tenantApi.listTreasuries(),
      ]);
      setPartners(pRes.partners);
      setTreasuries(tRes.treasuries);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isArRef.current ? 'تعذر تحميل الشركاء' : 'Failed to load partners');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreatePartner = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSavingPartner(true);
    try {
      await tenantApi.createPartner({
        name_ar: nameAr.trim(),
        name_en: nameEn.trim(),
        national_id: nationalId.trim() || undefined,
        ownership_percentage: ownership.trim() || '0',
      });
      notify.success(
        isAr
          ? 'تمت إضافة الشريك وتوليد حساب جاري شريك فرعي تحت 2131 تلقائياً'
          : 'Partner added with dedicated 2131 sub-account'
      );
      setCreateOpen(false);
      setNameAr('');
      setNameEn('');
      setNationalId('');
      setOwnership('50');
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر إضافة الشريك' : 'Create failed');
    } finally {
      setSavingPartner(false);
    }
  };

  const openMovementDialog = (
    partner: CompanyPartnerDto,
    dir: 'contribution' | 'withdrawal'
  ): void => {
    setMovementPartner(partner);
    setDirectionType(dir);
    setTreasuryId(treasuries[0]?.id ?? '');
    setAmount('');
    setDescription('');
  };

  const handleRecordMovement = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!movementPartner || !treasuryId || !amount.trim()) return;
    setRecording(true);
    try {
      const res = await tenantApi.recordPartnerMovement(movementPartner.id, {
        direction: directionType,
        treasury_account_id: treasuryId,
        amount: amount.trim(),
        entry_date: entryDate,
        description: description.trim() || undefined,
      });
      notify.success(
        isAr
          ? `تم تسجيل الحركة وترحيل القيد ${res.journal.entry_number} — الرصيد الجديد: ${res.net_balance}`
          : `Movement posted (${res.journal.entry_number}) — New balance: ${res.net_balance}`
      );
      setMovementPartner(null);
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تسجيل الحركة' : 'Movement failed');
    } finally {
      setRecording(false);
    }
  };

  const openPartnerStatement = async (partner: CompanyPartnerDto): Promise<void> => {
    setSelectedPartner(partner);
    setPartnerLedger(null);
    try {
      const ledger = await tenantApi.getAccountLedger(partner.current_account_id);
      setPartnerLedger(ledger);
    } catch {
      // Non-blocking
    }
  };

  const positionLabel = (p: CompanyPartnerDto): { text: string; variant: 'success' | 'danger' | 'default' } => {
    if (p.balance_position === 'owed_to_partner') {
      return {
        text: isAr ? 'دائن للشريك (التزام على الشركة)' : 'Owed to Partner (Credit)',
        variant: 'success',
      };
    }
    if (p.balance_position === 'owed_by_partner') {
      return {
        text: isAr ? 'مدين على الشريك (مسحوبات زائدة)' : 'Owed by Partner (Debit)',
        variant: 'danger',
      };
    }
    return { text: isAr ? 'متعادل (0.00)' : 'Settled', variant: 'default' };
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={isAr ? 'جاري الشركاء والمؤسسين' : 'Partners Current Accounts'}
        subtitle={
          isAr
            ? 'تتبّع شفاف للتمويلات والمسحوبات الشخصية للشركاء بقيود مزدوجة تلقائية دون أي تعقيد محاسبي'
            : 'Clear tracking of founder funding and withdrawals with automated double-entry posting'
        }
        actions={
          canManage && (
            <Button onClick={() => setCreateOpen(true)} data-testid="add-partner-btn">
              <Plus className="h-4 w-4" />
              <span>{isAr ? 'إضافة شريك / مؤسس' : 'Add Partner'}</span>
            </Button>
          )
        }
      />

      {loading ? (
        <Grid cols={12} gap="md">
          {[1, 2].map((i) => (
            <GridItem key={i} colSpan={12} mdColSpan={6}>
              <Skeleton className="h-44 w-full rounded-brand" />
            </GridItem>
          ))}
        </Grid>
      ) : partners.length === 0 ? (
        <div className="rounded-brand border border-edge-subtle bg-surface-card p-10 text-center text-sm text-ink-muted">
          {isAr
            ? 'لم تتم إضافة شركاء بعد. أضف الشركاء والمؤسسين لمتابعة جاري الشركاء تلقائياً.'
            : 'No partners added yet. Add partners to track current accounts automatically.'}
        </div>
      ) : (
        <Grid cols={12} gap="md">
          {partners.map((partner) => {
            const pos = positionLabel(partner);
            return (
              <GridItem key={partner.id} colSpan={12} mdColSpan={6}>
                <div
                  data-testid={`partner-card-${partner.id}`}
                  className="flex flex-col justify-between gap-4 rounded-brand border border-edge-subtle bg-surface-card p-5 text-start shadow-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-brand bg-brand-primary-soft text-brand-primary-soft-foreground">
                        <Handshake className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-bold text-ink-primary">
                          {isAr ? partner.name_ar : partner.name_en}
                        </h3>
                        <p className="text-xs text-ink-muted tabular-nums">
                          {partner.current_account?.code} • {isAr ? 'نسبة الملكية:' : 'Ownership:'}{' '}
                          {Number(partner.ownership_percentage).toFixed(2)}%
                        </p>
                      </div>
                    </div>
                    <Badge variant={pos.variant}>{pos.text}</Badge>
                  </div>

                  <div className="rounded-brand bg-surface-muted/40 p-3">
                    <p className="text-xs text-ink-muted">
                      {isAr ? 'صافي رصيد جاري الشريك' : 'Net Current Account Balance'}
                    </p>
                    <div className="mt-1 text-2xl font-bold" data-testid={`partner-balance-${partner.id}`}>
                      <FinancialAmount
                        amount={partner.net_balance}
                        currency={currency}
                        locale={locale}
                        highlightSign
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {canManage && (
                      <>
                        <Button
                          size="sm"
                          variant="primary"
                          data-testid={`partner-contribute-${partner.id}`}
                          onClick={() => openMovementDialog(partner, 'contribution')}
                        >
                          <ArrowDownLeft className="h-4 w-4" />
                          <span>{isAr ? 'إيداع / تمويل من الشريك' : 'Contribution'}</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          data-testid={`partner-withdraw-${partner.id}`}
                          onClick={() => openMovementDialog(partner, 'withdrawal')}
                        >
                          <ArrowUpRight className="h-4 w-4" />
                          <span>{isAr ? 'سحب / سداد للشريك' : 'Withdrawal'}</span>
                        </Button>
                      </>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void openPartnerStatement(partner)}
                    >
                      <BookOpen className="h-4 w-4" />
                      <span>{isAr ? 'كشف الحساب وسجل المتابعة' : 'Statement & Activity'}</span>
                    </Button>
                  </div>
                </div>
              </GridItem>
            );
          })}
        </Grid>
      )}

      {/* Add Partner Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>{isAr ? 'إضافة شريك / مؤسس جديد' : 'Add Company Partner'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreatePartner} className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="p-ar" required>
                  {isAr ? 'اسم الشريك (عربي)' : 'Partner Name (Arabic)'}
                </Label>
                <Input id="p-ar" value={nameAr} onChange={(e) => setNameAr(e.target.value)} required />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="p-en" required>
                  {isAr ? 'اسم الشريك (إنجليزي)' : 'Partner Name (English)'}
                </Label>
                <Input id="p-en" dir="ltr" value={nameEn} onChange={(e) => setNameEn(e.target.value)} required />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="p-own">{isAr ? 'نسبة الملكية (%)' : 'Ownership (%)'}</Label>
                  <Input
                    id="p-own"
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    dir="ltr"
                    className="tabular-nums"
                    value={ownership}
                    onChange={(e) => setOwnership(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="p-nid">{isAr ? 'الهوية / الإقامة (اختياري)' : 'National ID'}</Label>
                  <Input id="p-nid" dir="ltr" value={nationalId} onChange={(e) => setNationalId(e.target.value)} />
                </div>
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" loading={savingPartner}>
                {isAr ? 'حفظ الشريك' : 'Save Partner'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Partner Movement Dialog */}
      <Dialog open={movementPartner !== null} onOpenChange={(o) => !o && setMovementPartner(null)}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>
              {directionType === 'contribution'
                ? isAr
                  ? `إيداع / تمويل من الشريك: ${movementPartner?.name_ar ?? ''}`
                  : `Partner Contribution: ${movementPartner?.name_en ?? ''}`
                : isAr
                  ? `سحب / سداد للشريك: ${movementPartner?.name_ar ?? ''}`
                  : `Partner Withdrawal: ${movementPartner?.name_en ?? ''}`}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleRecordMovement} className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="pm-tr" required>
                  {isAr ? 'الخزينة / البنك' : 'Treasury / Bank Account'}
                </Label>
                <SmartCombobox
                  id="pm-tr"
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
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="pm-amt" required>
                    {isAr ? 'المبلغ' : 'Amount'}
                  </Label>
                  <Input
                    id="pm-amt"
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
                  <Label htmlFor="pm-date" required>
                    {isAr ? 'التاريخ' : 'Date'}
                  </Label>
                  <Input
                    id="pm-date"
                    type="date"
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="pm-desc">{isAr ? 'البيان' : 'Description'}</Label>
                <Input
                  id="pm-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={isAr ? 'مثال: تمويل مؤقت لتغطية المشتريات' : 'e.g. Bridge funding'}
                />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setMovementPartner(null)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" data-testid="submit-partner-movement-btn" loading={recording}>
                {isAr ? 'تسجيل وترحيل الحركة' : 'Post Movement'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Partner Statement & Chatter Sheet */}
      <Sheet open={selectedPartner !== null} onOpenChange={(o) => !o && setSelectedPartner(null)}>
        <SheetContent side="end" size="xl">
          {selectedPartner && (
            <>
              <SheetHeader>
                <SheetTitle>{isAr ? selectedPartner.name_ar : selectedPartner.name_en}</SheetTitle>
                <SheetDescription>
                  {selectedPartner.current_account?.code} • {isAr ? 'كشف حركة جاري الشريك وسجل المتابعة' : 'Partner Current Statement & Activity'}
                </SheetDescription>
              </SheetHeader>
              <SheetBody className="flex flex-col gap-5">
                <div className="overflow-auto rounded-brand border border-edge-subtle">
                  <table className="w-full border-collapse text-xs">
                    <thead className="bg-surface-muted text-ink-secondary">
                      <tr>
                        <th className="px-3 py-2 text-start">{isAr ? 'التاريخ / القيد' : 'Date / Entry'}</th>
                        <th className="px-3 py-2 text-start">{isAr ? 'البيان' : 'Description'}</th>
                        <th className="px-3 py-2 text-end">{isAr ? 'سحب (مدين)' : 'Debit'}</th>
                        <th className="px-3 py-2 text-end">{isAr ? 'إيداع (دائن)' : 'Credit'}</th>
                        <th className="px-3 py-2 text-end">{isAr ? 'الرصيد' : 'Balance'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-edge-subtle">
                      {(partnerLedger?.movements ?? []).length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-3 py-6 text-center text-ink-muted">
                            {isAr ? 'لا توجد حركات مسجلة بعد.' : 'No movements yet.'}
                          </td>
                        </tr>
                      ) : (
                        partnerLedger!.movements.map((m) => (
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

                <DocumentChatter
                  entityType="company_partner"
                  entityId={selectedPartner.id}
                  isReadOnly={isReadOnly}
                  canUploadFiles={hasPermission('files.upload')}
                />
              </SheetBody>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
