import * as React from 'react';
import {
  ChefHat,
  ExternalLink,
  KeyRound,
  MonitorSmartphone,
  Plus,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { getPosRegisterModeLabel, normalizeAppLocale } from '@accounting/shared';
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
  SectionCard,
  SmartCombobox,
  StyledSelect,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  notify,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import { useTenantAuth } from '../context/TenantAuthContext';
import {
  asGccCurrency,
  tenantApi,
  type PosDiningAreaSetupDto,
  type PosRegisterSetupDto,
  type PosSessionSetupDto,
  type TenantBranch,
  type TreasuryAccountDto,
} from '../lib/api';

const POS_APP_URL = (
  (import.meta.env.VITE_POS_APP_URL as string | undefined) ?? 'http://localhost:5176'
).replace(/\/+$/, '');

export function PosSetupPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const appLocale = normalizeAppLocale(direction);
  const locale = isAr ? 'ar-SA' : 'en-US';
  const { bootstrap, activeBranchFilter, lockedBranchId, hasFeature, hasPermission, isReadOnly } = useTenantAuth();
  const currency = asGccCurrency(bootstrap?.tenant.currency);
  const slug = bootstrap?.tenant.slug ?? 'ofoq-trading';

  const fnbEnabled = hasFeature('pos_fnb');
  const canManageRegisters = hasPermission('pos.registers.manage') && !isReadOnly;
  const canManageTables = hasPermission('pos.tables.manage') && !isReadOnly;
  const canSetPin = hasPermission('pos.override') && !isReadOnly;

  const [registers, setRegisters] = React.useState<PosRegisterSetupDto[]>([]);
  const [sessions, setSessions] = React.useState<PosSessionSetupDto[]>([]);
  const [diningAreas, setDiningAreas] = React.useState<PosDiningAreaSetupDto[]>([]);
  const [branches, setBranches] = React.useState<TenantBranch[]>([]);
  const [treasuries, setTreasuries] = React.useState<TreasuryAccountDto[]>([]);
  const [loading, setLoading] = React.useState(true);

  // Create Register Dialog
  const [regOpen, setRegOpen] = React.useState(false);
  const [regBranchId, setRegBranchId] = React.useState('');
  const [regCode, setRegCode] = React.useState('');
  const [regNameAr, setRegNameAr] = React.useState('');
  const [regNameEn, setRegNameEn] = React.useState('');
  const [regMode, setRegMode] = React.useState<'retail' | 'fnb' | 'hybrid'>(fnbEnabled ? 'fnb' : 'retail');
  const [regCashTreasuryId, setRegCashTreasuryId] = React.useState('');
  const [regMadaTreasuryId, setRegMadaTreasuryId] = React.useState('');
  const [regWidth, setRegWidth] = React.useState<58 | 80>(80);
  const [regMaxDisc, setRegMaxDisc] = React.useState('5');
  const [saving, setSaving] = React.useState(false);

  // Dining Area & Table Forms
  const [areaNameAr, setAreaNameAr] = React.useState('');
  const [tableAreaId, setTableAreaId] = React.useState('');
  const [tableCode, setTableCode] = React.useState('');
  const [tableNameAr, setTableNameAr] = React.useState('');
  const [tableCap, setTableCap] = React.useState('4');

  // Manager PIN
  const [pinValue, setPinValue] = React.useState('');
  const [savingPin, setSavingPin] = React.useState(false);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [regRes, sessRes, brRes] = await Promise.all([
        tenantApi.listPosRegisters({ branch_id: activeBranchFilter }),
        tenantApi.listPosSessions({ branch_id: activeBranchFilter }),
        tenantApi.listBranches().catch(() => ({ branches: [] })),
      ]);
      setRegisters(regRes.registers);
      setSessions(sessRes.sessions);
      setBranches(brRes.branches);
      const defaultBrId = lockedBranchId ?? activeBranchFilter ?? brRes.branches[0]?.id ?? '';
      if (defaultBrId) {
        setRegBranchId(defaultBrId);
      }

      if (regRes.treasury_options && regRes.treasury_options.length > 0) {
        setTreasuries(regRes.treasury_options);
        const defaultCash = regRes.treasury_options.find((t) => t.type === 'cash') ?? regRes.treasury_options[0];
        if (defaultCash) setRegCashTreasuryId((prev) => prev || defaultCash.id);
      } else if (hasPermission('accounting.view') && hasFeature('accounting_suite')) {
        const trRes = await tenantApi.listTreasuries().catch(() => ({ treasuries: [] }));
        setTreasuries(trRes.treasuries);
        const defaultCash = trRes.treasuries.find((t) => t.type === 'cash') ?? trRes.treasuries[0];
        if (defaultCash) setRegCashTreasuryId((prev) => prev || defaultCash.id);
      }

      if (fnbEnabled) {
        const areasRes = await tenantApi
          .listPosDiningAreas({ branch_id: activeBranchFilter })
          .catch(() => ({ dining_areas: [] }));
        setDiningAreas(areasRes.dining_areas);
        if (areasRes.dining_areas[0]) {
          setTableAreaId((prev) => prev || areasRes.dining_areas[0]!.id);
        }
      }
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to load POS setup');
    } finally {
      setLoading(false);
    }
  }, [activeBranchFilter, fnbEnabled, hasFeature, hasPermission, lockedBranchId]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateRegister = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSaving(true);
    try {
      await tenantApi.createPosRegister({
        branch_id: regBranchId,
        code: regCode.trim(),
        name_ar: regNameAr.trim(),
        name_en: regNameEn.trim() || regNameAr.trim(),
        mode: regMode,
        cash_treasury_account_id: regCashTreasuryId,
        mada_treasury_account_id: regMadaTreasuryId || null,
        thermal_width_mm: regWidth,
        max_cashier_discount_percent: regMaxDisc || '5',
      });
      notify.success(isAr ? 'تم إضافة جهاز الكاشير بنجاح' : 'POS register created');
      setRegOpen(false);
      setRegCode('');
      setRegNameAr('');
      setRegNameEn('');
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Register creation failed');
    } finally {
      setSaving(false);
    }
  };

  const handleSetPin = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSavingPin(true);
    try {
      await tenantApi.setPosPin(pinValue.trim());
      notify.success(isAr ? 'تم حفظ وتشفير الرقم السري للمشرف بنجاح' : 'Manager PIN saved securely');
      setPinValue('');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to save PIN');
    } finally {
      setSavingPin(false);
    }
  };

  const sessionColumns: DataTableColumn<PosSessionSetupDto>[] = [
    {
      key: 'session_number',
      header: isAr ? 'رقم الوردية' : 'Shift #',
      accessor: (r) => r.session_number,
      cell: (r) => <span className="font-mono text-xs font-semibold">{r.session_number}</span>,
    },
    {
      key: 'register',
      header: isAr ? 'الجهاز' : 'Register',
      cell: (r) => (r.register ? (isAr ? r.register.name_ar : r.register.name_en) : '—'),
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (r) => (
        <Badge variant={r.status === 'open' ? 'info' : 'success'}>
          {r.status === 'open' ? (isAr ? 'مفتوحة' : 'Open') : isAr ? 'مغلقة' : 'Closed'}
        </Badge>
      ),
    },
    {
      key: 'net_sales',
      header: isAr ? 'صافي المبيعات' : 'Net Sales',
      numeric: true,
      cell: (r) => <FinancialAmount amount={r.net_sales} currency={currency} locale={locale} />,
    },
    {
      key: 'cash_difference',
      header: isAr ? 'فرق الصندوق' : 'Cash Variance',
      numeric: true,
      cell: (r) => (
        <Badge variant={Number(r.cash_difference) === 0 ? 'success' : Number(r.cash_difference) < 0 ? 'danger' : 'warning'}>
          <FinancialAmount amount={r.cash_difference} currency={currency} locale={locale} />
        </Badge>
      ),
    },
    {
      key: 'journal',
      header: isAr ? 'قيد الإغلاق المجمّع' : 'Closing Journal',
      cell: (r) => (
        <span className="font-mono text-xs text-brand-primary">
          {r.closing_journal_entry?.entry_number ?? '—'}
        </span>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={isAr ? 'إعداد ومتابعة نقاط البيع وشاشة المطبخ' : 'Point of Sale & Kitchen Setup'}
        subtitle={
          isAr
            ? 'تهيئة أجهزة نقاط البيع، ربط الخزائن، الصالات والطاولات، تقارير إغلاق الورديات، والرقم السري للمشرف.'
            : 'Configure registers, treasury mapping, dining tables, shift close reports, and supervisor PIN.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`${POS_APP_URL}/shift?tenant=${encodeURIComponent(slug)}`}
              target="_blank"
              rel="noreferrer"
              data-testid="launch-pos-link"
              className="inline-flex h-9 items-center gap-1.5 rounded-brand bg-brand-primary px-3.5 text-xs font-semibold text-brand-primary-foreground shadow-xs hover:bg-brand-primary-hover"
            >
              <MonitorSmartphone className="h-4 w-4" />
              <span>{isAr ? 'فتح شاشة نقاط البيع' : 'Launch Point of Sale'}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>

            {fnbEnabled && (
              <a
                href={`${POS_APP_URL}/kds?tenant=${encodeURIComponent(slug)}`}
                target="_blank"
                rel="noreferrer"
                data-testid="launch-kds-link"
                className="inline-flex h-9 items-center gap-1.5 rounded-brand border border-edge-strong bg-surface-card px-3.5 text-xs font-semibold text-ink-primary hover:bg-surface-muted"
              >
                <ChefHat className="h-4 w-4" />
                <span>{isAr ? 'فتح شاشة المطبخ' : 'Launch Kitchen Display'}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        }
      />

      <Tabs defaultValue="registers">
        <TabsList>
          <TabsTrigger value="registers">
            {isAr ? 'أجهزة نقاط البيع' : 'Registers'} ({registers.length})
          </TabsTrigger>
          {fnbEnabled && (
            <TabsTrigger value="tables">
              <UtensilsCrossed className="me-1.5 h-3.5 w-3.5" />
              {isAr ? 'الصالات والطاولات' : 'Dining Tables'}
            </TabsTrigger>
          )}
          <TabsTrigger value="sessions">
            {isAr ? 'الورديات وتقارير الإغلاق' : 'Shifts & Close Reports'} ({sessions.length})
          </TabsTrigger>
          <TabsTrigger value="pin">
            <KeyRound className="me-1.5 h-3.5 w-3.5" />
            {isAr ? 'إعداد الرقم السري للمشرف' : 'Supervisor PIN Settings'}
          </TabsTrigger>
        </TabsList>

        {/* Registers Tab */}
        <TabsContent value="registers" className="mt-4">
          <SectionCard
            title={isAr ? 'أجهزة ونقاط البيع المسجلة' : 'Configured POS Registers'}
            headerAction={
              canManageRegisters ? (
                <Button size="sm" onClick={() => setRegOpen(true)}>
                  <Plus className="h-4 w-4" />
                  <span>{isAr ? 'إضافة جهاز كاشير' : 'Add Register'}</span>
                </Button>
              ) : undefined
            }
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {registers.map((reg) => (
                <div key={reg.id} className="rounded-brand border border-edge-subtle bg-surface-card p-4 text-start space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-brand-primary">{reg.code}</span>
                    <div className="flex items-center gap-1.5">
                      <Badge variant="info">{getPosRegisterModeLabel(reg.mode, appLocale)}</Badge>
                      <Badge variant="default">{reg.thermal_width_mm} {isAr ? 'مم' : 'mm'}</Badge>
                    </div>
                  </div>
                  <p className="text-sm font-bold text-ink-primary">{isAr ? reg.name_ar : reg.name_en}</p>
                  <p className="text-xs text-ink-secondary">
                    {reg.branch ? (isAr ? reg.branch.name_ar : reg.branch.name_en) : ''}
                    {' · '}
                    {isAr ? `سقف خصم الكاشير: ${reg.max_cashier_discount_percent}%` : `Max discount: ${reg.max_cashier_discount_percent}%`}
                  </p>
                  {canManageRegisters && (
                    <div className="pt-2 flex justify-end">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-red-600"
                        onClick={async () => {
                          try {
                            await tenantApi.deletePosRegister(reg.id);
                            notify.success(isAr ? 'تم حذف الجهاز' : 'Register deleted');
                            await loadAll();
                          } catch (err) {
                            notify.error(err instanceof Error ? err.message : 'Delete failed');
                          }
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </SectionCard>
        </TabsContent>

        {/* Dining Areas & Tables Tab (F&B only) */}
        {fnbEnabled && (
          <TabsContent value="tables" className="mt-4 space-y-4">
            {canManageTables && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <SectionCard title={isAr ? 'إضافة صالة جديدة' : 'Add Dining Area'}>
                  <form
                    className="flex items-end gap-2"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!regBranchId || !areaNameAr.trim()) return;
                      await tenantApi.createPosDiningArea({ branch_id: regBranchId, name_ar: areaNameAr.trim() });
                      notify.success(isAr ? 'تمت إضافة الصالة' : 'Dining area added');
                      setAreaNameAr('');
                      await loadAll();
                    }}
                  >
                    <div className="flex-1 space-y-1">
                      <Label>{isAr ? 'اسم الصالة' : 'Area Name'}</Label>
                      <Input value={areaNameAr} onChange={(e) => setAreaNameAr(e.target.value)} required placeholder="الصالة العائلية" />
                    </div>
                    <Button type="submit" size="sm">{isAr ? 'إضافة' : 'Add'}</Button>
                  </form>
                </SectionCard>

                <SectionCard title={isAr ? 'إضافة طاولة جديدة' : 'Add Table'}>
                  <form
                    className="grid grid-cols-12 items-end gap-2"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!tableAreaId || !tableCode.trim() || !tableNameAr.trim()) return;
                      await tenantApi.createPosTable({
                        dining_area_id: tableAreaId,
                        code: tableCode.trim(),
                        name_ar: tableNameAr.trim(),
                        capacity: Number(tableCap) || 4,
                      });
                      notify.success(isAr ? 'تمت إضافة الطاولة' : 'Table added');
                      setTableCode('');
                      setTableNameAr('');
                      await loadAll();
                    }}
                  >
                    <div className="col-span-4 space-y-1">
                      <Label>{isAr ? 'الصالة' : 'Area'}</Label>
                      <SmartCombobox
                        size="sm"
                        clearable={false}
                        aria-label={isAr ? 'الصالة' : 'Area'}
                        value={tableAreaId}
                        options={diningAreas.map((a) => ({
                          value: a.id,
                          label: isAr ? a.name_ar : a.name_en,
                        }))}
                        onChange={(val) => {
                          if (val) setTableAreaId(val);
                        }}
                      />
                    </div>
                    <div className="col-span-3 space-y-1">
                      <Label>{isAr ? 'الرمز' : 'Code'}</Label>
                      <Input value={tableCode} onChange={(e) => setTableCode(e.target.value)} required placeholder="T-05" dir="ltr" />
                    </div>
                    <div className="col-span-3 space-y-1">
                      <Label>{isAr ? 'الاسم' : 'Name'}</Label>
                      <Input value={tableNameAr} onChange={(e) => setTableNameAr(e.target.value)} required placeholder="طاولة 5" />
                    </div>
                    <div className="col-span-2">
                      <Button type="submit" size="sm" className="w-full">{isAr ? 'حفظ' : 'Save'}</Button>
                    </div>
                  </form>
                </SectionCard>
              </div>
            )}

            <SectionCard title={isAr ? 'خريطة الصالات والطاولات' : 'Dining Areas & Tables'}>
              <div className="space-y-4">
                {diningAreas.map((area) => (
                  <div key={area.id} className="space-y-2">
                    <h4 className="text-sm font-bold text-ink-primary text-start">{isAr ? area.name_ar : area.name_en}</h4>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-6">
                      {(area.tables ?? []).map((t) => (
                        <div key={t.id} className="rounded-brand border border-edge-subtle bg-surface-muted/40 p-2.5 text-start">
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-xs font-bold">{t.code}</span>
                            <Badge variant={t.status === 'available' ? 'success' : 'warning'}>
                              {t.status === 'available'
                                ? isAr
                                  ? 'متاحة'
                                  : 'Available'
                                : t.status === 'occupied'
                                  ? isAr
                                    ? 'مشغولة'
                                    : 'Occupied'
                                  : t.status === 'reserved'
                                    ? isAr
                                      ? 'محجوزة'
                                      : 'Reserved'
                                    : isAr
                                      ? 'تنظيف'
                                      : 'Cleaning'}
                            </Badge>
                          </div>
                          <p className="mt-1 text-xs">{isAr ? t.name_ar : t.name_en}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>
          </TabsContent>
        )}

        {/* Sessions & Z-Reports Tab */}
        <TabsContent value="sessions" className="mt-4">
          <SectionCard title={isAr ? 'سجل الورديات وتقارير الإغلاق والقيود المجمّعة' : 'POS Sessions & Close Reports'}>
            <DataTable
              data={sessions}
              columns={sessionColumns}
              getRowKey={(r) => r.id}
              loading={loading}
            />
          </SectionCard>
        </TabsContent>

        {/* Manager PIN Tab */}
        <TabsContent value="pin" className="mt-4">
          <SectionCard
            title={isAr ? 'تعيين الرقم السري للمشرف' : 'Set Supervisor PIN'}
            description={
              isAr
                ? 'يُحفظ الرقم السري مشفّراً بشكل آمن ويُطلب لاعتماد المرتجعات وتجاوز سقف الخصم في شاشة نقاط البيع.'
                : 'Stored securely hashed; required for refunds and cashier discount overrides.'
            }
          >
            <form onSubmit={handleSetPin} className="flex max-w-md flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1 space-y-1.5 text-start">
                <Label required>{isAr ? 'الرقم السري (4 إلى 6 أرقام)' : 'Manager PIN (4–6 digits)'}</Label>
                <Input
                  type="password"
                  inputMode="numeric"
                  dir="ltr"
                  maxLength={6}
                  aria-label={isAr ? 'الرقم السري للمشرف' : 'Manager PIN'}
                  value={pinValue}
                  onChange={(e) => setPinValue(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="1234"
                  required
                />
              </div>
              <Button type="submit" loading={savingPin} disabled={!canSetPin || pinValue.length < 4} data-testid="save-pin-btn">
                {isAr ? 'حفظ الرقم السري' : 'Save PIN'}
              </Button>
            </form>
          </SectionCard>
        </TabsContent>
      </Tabs>

      {/* Create Register Dialog */}
      <Dialog open={regOpen} onOpenChange={setRegOpen}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>{isAr ? 'إضافة جهاز كاشير جديد' : 'Add POS Register'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateRegister} className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label required>{isAr ? 'الفرع' : 'Branch'}</Label>
                  <StyledSelect
                    size="sm"
                    value={regBranchId}
                    onChange={(e) => setRegBranchId(e.target.value)}
                    required
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>{isAr ? b.name_ar : b.name_en}</option>
                    ))}
                  </StyledSelect>
                </div>
                <div className="space-y-1.5">
                  <Label required>{isAr ? 'رمز الجهاز' : 'Register Code'}</Label>
                  <Input value={regCode} onChange={(e) => setRegCode(e.target.value)} required dir="ltr" placeholder="POS-02" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label required>{isAr ? 'الاسم بالعربية' : 'Arabic Name'}</Label>
                  <Input value={regNameAr} onChange={(e) => setRegNameAr(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'الاسم بالإنجليزية' : 'English Name'}</Label>
                  <Input value={regNameEn} onChange={(e) => setRegNameEn(e.target.value)} dir="ltr" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'الوضع' : 'Mode'}</Label>
                  <StyledSelect
                    size="sm"
                    value={regMode}
                    onChange={(e) => setRegMode(e.target.value as 'retail' | 'fnb' | 'hybrid')}
                  >
                    <option value="retail">{isAr ? 'تجزئة' : 'Retail'}</option>
                    <option value="fnb">{isAr ? 'مطاعم' : 'F&B'}</option>
                    <option value="hybrid">{isAr ? 'مختلط' : 'Hybrid'}</option>
                  </StyledSelect>
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'ورق الطابعة' : 'Thermal Paper'}</Label>
                  <StyledSelect
                    size="sm"
                    value={regWidth}
                    onChange={(e) => setRegWidth(Number(e.target.value) as 58 | 80)}
                  >
                    <option value={80}>80mm</option>
                    <option value={58}>58mm</option>
                  </StyledSelect>
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'سقف خصم %' : 'Max Disc %'}</Label>
                  <Input type="number" min="0" max="100" value={regMaxDisc} onChange={(e) => setRegMaxDisc(e.target.value)} dir="ltr" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label required>{isAr ? 'خزينة النقد' : 'Cash Treasury'}</Label>
                  <SmartCombobox
                    size="sm"
                    clearable={false}
                    aria-label={isAr ? 'خزينة النقد' : 'Cash Treasury'}
                    value={regCashTreasuryId}
                    options={treasuries.map((t) => ({
                      value: t.id,
                      label: isAr ? t.name_ar : t.name_en,
                      sublabel: t.account?.code,
                    }))}
                    onChange={(val) => {
                      if (val) setRegCashTreasuryId(val);
                    }}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'حساب مدى (اختياري)' : 'Mada Account'}</Label>
                  <SmartCombobox
                    size="sm"
                    clearable
                    aria-label={isAr ? 'حساب مدى' : 'Mada Account'}
                    placeholder={isAr ? 'نفس خزينة النقد' : 'Default Cash'}
                    value={regMadaTreasuryId}
                    options={treasuries.map((t) => ({
                      value: t.id,
                      label: isAr ? t.name_ar : t.name_en,
                      sublabel: t.account?.code,
                    }))}
                    onChange={(val) => setRegMadaTreasuryId(val)}
                  />
                </div>
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRegOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" loading={saving}>{isAr ? 'حفظ الجهاز' : 'Save Register'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
