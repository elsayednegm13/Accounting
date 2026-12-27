import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, ChefHat, LogOut, Play, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { getPosRegisterModeLabel } from '@accounting/shared';
import {
  Badge,
  BrandMark,
  Button,
  FinancialAmount,
  Input,
  Label,
  notify,
  useAccountingUi,
} from '@accounting/ui';
import { usePosAuth } from '../context/PosAuthContext';
import { asGccCurrency, posApi } from '../lib/api';

export function ShiftPage(): React.JSX.Element {
  const navigate = useNavigate();
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const locale = isAr ? 'ar-SA' : 'en-US';
  const {
    bootstrap,
    registers,
    activeRegister,
    openSession,
    isOnline,
    pendingCount,
    hasFeature,
    selectRegister,
    setOpenSessionState,
    refreshSnapshot,
    logout,
  } = usePosAuth();

  const currency = asGccCurrency(bootstrap?.tenant.currency);
  const [openingCash, setOpeningCash] = React.useState('0');
  const [opening, setOpening] = React.useState(false);

  const handleOpenShift = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!activeRegister) return;
    setOpening(true);
    try {
      const res = await posApi.openSession({
        register_id: activeRegister.id,
        opening_cash: openingCash || '0',
      });
      await setOpenSessionState(res.session);
      await refreshSnapshot(activeRegister.id);
      notify.success(isAr ? `تم فتح الوردية ${res.session.session_number}` : `Shift ${res.session.session_number} opened`);
      navigate('/pos');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to open shift');
    } finally {
      setOpening(false);
    }
  };

  const localizedTenantName = React.useMemo(() => {
    const raw = bootstrap?.tenant.name ?? '';
    const settings = (bootstrap?.tenant.settings ?? {}) as Record<string, unknown>;
    const splitParts = raw.includes('|') ? raw.split('|').map((s) => s.trim()) : null;
    if (isAr) {
      return (typeof settings.name_ar === 'string' && settings.name_ar.trim()) || splitParts?.[0] || raw;
    }
    return (typeof settings.name_en === 'string' && settings.name_en.trim()) || splitParts?.[1] || raw;
  }, [bootstrap?.tenant.name, bootstrap?.tenant.settings, isAr]);

  return (
    <div className="min-h-screen bg-[var(--ui-canvas)] p-4 sm:p-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-[var(--ui-surface)] p-4 shadow-[var(--ui-shadow-card)] dark:border-slate-800">
          <div className="flex items-center gap-3 text-start">
            <BrandMark variant="pos" size="md" name={localizedTenantName} />
            <div>
              <h1 className="text-base font-bold text-ink-primary">{localizedTenantName}</h1>
              <p className="text-xs text-ink-secondary">{bootstrap?.user.name}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {bootstrap?.user.branch_access_mode === 'assigned' &&
              (bootstrap.user.allowed_branches?.length ?? 0) > 0 && (
                <Badge variant="brand" data-testid="pos-branch-scope-badge">
                  <Building2 className="me-1 h-3.5 w-3.5" />
                  {bootstrap.user.allowed_branches!
                    .map((b) => (isAr ? b.name_ar : b.name_en))
                    .join(' · ')}
                </Badge>
              )}
            <Badge variant={isOnline ? 'success' : 'warning'}>
              {isOnline ? <Wifi className="me-1 h-3.5 w-3.5" /> : <WifiOff className="me-1 h-3.5 w-3.5" />}
              {isOnline ? (isAr ? 'متصل' : 'Online') : isAr ? 'غير متصل' : 'Offline'}
            </Badge>
            {pendingCount > 0 && <Badge variant="warning">{pendingCount} {isAr ? 'معلقة' : 'pending'}</Badge>}
            {hasFeature('pos_fnb') && (
              <Button size="sm" variant="outline" onClick={() => navigate('/kds')}>
                <ChefHat className="h-4 w-4" />
                <span>{isAr ? 'شاشة المطبخ' : 'Kitchen Display'}</span>
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => void refreshSnapshot()}>
              <RefreshCw className="h-4 w-4" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-red-600"
              onClick={async () => {
                await logout();
                navigate('/login', { replace: true });
              }}
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </header>

        <section className="rounded-2xl border border-edge-subtle bg-surface-card p-5 space-y-4 shadow-[var(--shadow-card)]">
          <h2 className="text-sm font-bold text-ink-primary text-start">
            {isAr ? '1. اختر جهاز نقطة البيع' : '1. Select Point of Sale Register'}
          </h2>
          {registers.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-muted">
              {isAr
                ? 'لا توجد أجهزة نقطة بيع مهيّأة بعد. قم بإضافة جهاز من إعدادات نقاط البيع في بوابة المنشأة.'
                : 'No registers configured yet. Add one from Point of Sale Setup in the Company Portal.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {registers.map((reg) => {
                const selected = activeRegister?.id === reg.id;
                return (
                  <button
                    key={reg.id}
                    type="button"
                    onClick={() => void selectRegister(reg)}
                    className={`flex flex-col gap-1.5 rounded-xl border p-4 text-start transition-colors cursor-pointer ${
                      selected
                        ? 'border-brand-primary bg-brand-primary-soft/50'
                        : 'border-edge-subtle bg-surface-card hover:bg-surface-muted'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-brand-primary">{reg.code}</span>
                      <Badge variant="info">{getPosRegisterModeLabel(reg.mode, isAr ? 'ar' : 'en')}</Badge>
                    </div>
                    <p className="text-sm font-semibold text-ink-primary">{isAr ? reg.name_ar : reg.name_en}</p>
                    <p className="text-xs text-ink-muted">
                      {reg.branch ? (isAr ? reg.branch.name_ar : reg.branch.name_en) : ''} · {reg.thermal_width_mm} {isAr ? 'مم' : 'mm'}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {activeRegister && (
          <section className="rounded-2xl border border-edge-subtle bg-surface-card p-5 space-y-4 shadow-[var(--shadow-card)]">
            <h2 className="text-sm font-bold text-ink-primary text-start">
              {isAr ? '2. حالة الوردية الحالية' : '2. Shift Session'}
            </h2>

            {openSession ? (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-brand border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 p-4">
                <div className="text-start">
                  <Badge variant="success">{isAr ? 'وردية مفتوحة' : 'Open Shift'}</Badge>
                  <p className="mt-1 font-mono text-sm font-bold text-ink-primary">{openSession.session_number}</p>
                  <p className="text-xs text-ink-secondary">
                    {isAr ? 'العهدة الافتتاحية:' : 'Opening cash:'}{' '}
                    <FinancialAmount amount={openSession.opening_cash} currency={currency} locale={locale} />
                  </p>
                </div>
                <Button size="lg" onClick={() => navigate('/pos')}>
                  <Play className="h-4 w-4" />
                  <span>{isAr ? 'متابعة البيع في الكاشير' : 'Resume POS Selling'}</span>
                </Button>
              </div>
            ) : (
              <form onSubmit={handleOpenShift} className="flex flex-col gap-4 sm:flex-row sm:items-end">
                <div className="flex-1 space-y-1.5 text-start">
                  <Label required>{isAr ? 'الرصيد الافتتاحي للدرج (العهدة)' : 'Opening Cash Float'}</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    dir="ltr"
                    value={openingCash}
                    onChange={(e) => setOpeningCash(e.target.value)}
                    required
                    className="h-11 text-lg tabular-nums"
                  />
                </div>
                <Button type="submit" size="lg" loading={opening} disabled={!isOnline}>
                  <Play className="h-4 w-4" />
                  <span>{isAr ? 'فتح وردية جديدة والبدء' : 'Open Shift & Start Selling'}</span>
                </Button>
              </form>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
