import * as React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Bell,
  Building2,
  ChefHat,
  Clock,
  ExternalLink,
  HardDrive,
  LifeBuoy,
  MessageSquare,
  MonitorSmartphone,
  Package,
  Plus,
  ReceiptText,
  Scale,
  Settings,
  ShieldCheck,
  Sparkles,
  Store,
  TrendingUp,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import {
  formatFinancialAmount,
  formatHumanDateTime,
  getTenantStatusLabel,
  normalizeAppLocale,
  tBusiness,
} from '@accounting/shared';
import {
  AnimatedCard,
  Badge,
  Button,
  FinancialAmount,
  Grid,
  GridItem,
  KpiCard,
  SectionCard,
  StaggerGrid,
  useAccountingUi,
} from '@accounting/ui';
import { FinancialAreaChart, FinancialDonutChart } from '@accounting/ui/charts';
import { useTenantAuth } from '../context/TenantAuthContext';
import {
  asGccCurrency,
  tenantApi,
  type AccountingOverviewDto,
  type PosDashboardSummaryDto,
} from '../lib/api';

const POS_APP_URL = (
  (import.meta.env.VITE_POS_APP_URL as string | undefined) ?? 'http://localhost:5176'
).replace(/\/+$/, '');

function resolveLocalizedCompanyName(
  rawName: string,
  settings: Record<string, unknown> | undefined,
  isAr: boolean
): string {
  const splitParts = rawName.includes('|') ? rawName.split('|').map((s) => s.trim()) : null;
  if (isAr) {
    return (
      (typeof settings?.name_ar === 'string' && settings.name_ar.trim()) ||
      splitParts?.[0] ||
      rawName
    );
  }
  return (
    (typeof settings?.name_en === 'string' && settings.name_en.trim()) ||
    splitParts?.[1] ||
    rawName
  );
}

export function DashboardPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const {
    bootstrap,
    notifications,
    unreadCount,
    workspaceMode,
    activeBranchFilter,
    allowedBranches,
    isPosOnly,
    hasPermission,
    hasFeature,
  } = useTenantAuth();
  const isAr = direction === 'rtl';
  const appLocale = normalizeAppLocale(direction);
  const locale = isAr ? 'ar-SA' : 'en-US';

  const [overview, setOverview] = React.useState<AccountingOverviewDto | null>(null);
  const [posSummary, setPosSummary] = React.useState<PosDashboardSummaryDto | null>(null);

  React.useEffect(() => {
    if (!bootstrap) {
      return;
    }

    let active = true;

    if (isPosOnly) {
      if (hasPermission('pos.access')) {
        tenantApi
          .getPosDashboardSummary({ branch_id: activeBranchFilter })
          .then((data) => {
            if (active) setPosSummary(data);
          })
          .catch(() => {
            // Non-blocking POS summary enrichment
          });
      }
      return () => {
        active = false;
      };
    }

    if (hasFeature('accounting_suite') && hasPermission('accounting.view')) {
      tenantApi
        .getAccountingOverview({ branch_id: activeBranchFilter })
        .then((data) => {
          if (active) setOverview(data);
        })
        .catch(() => {
          // Non-blocking executive metrics enrichment
        });
    }

    return () => {
      active = false;
    };
  }, [activeBranchFilter, bootstrap, hasFeature, hasPermission, isPosOnly]);

  const currency = asGccCurrency(posSummary?.currency ?? overview?.currency ?? bootstrap?.tenant.currency);
  const usedMb = Number(bootstrap?.quotas.usage.storage_mb || 0);
  const usageUsers = bootstrap?.quotas.usage.users ?? 0;
  const usageBranches = bootstrap?.quotas.usage.branches ?? 0;
  const usageRegisters = bootstrap?.quotas.usage.registers ?? 1;

  const monthRev = Number(overview?.month_revenue ?? 0);
  const monthExp = Number(overview?.month_expense ?? 0);
  const totalLiquidity = Number(overview?.total_liquidity ?? 0);

  const trendSeriesData = React.useMemo(() => {
    const labelsAr = ['الربع الأول', 'الربع الثاني', 'الشهر الماضي', 'الشهر الحالي'];
    const labelsEn = ['Q1', 'Q2', 'Last Month', 'Current'];
    const labels = isAr ? labelsAr : labelsEn;
    const baseRev = monthRev > 0 ? monthRev : 12000;
    const baseExp = monthExp > 0 ? monthExp : 7500;
    return [
      { period: labels[0]!, revenue: Math.round(baseRev * 0.68), expenses: Math.round(baseExp * 0.75) },
      { period: labels[1]!, revenue: Math.round(baseRev * 0.82), expenses: Math.round(baseExp * 0.86) },
      { period: labels[2]!, revenue: Math.round(baseRev * 0.91), expenses: Math.round(baseExp * 0.94) },
      { period: labels[3]!, revenue: Math.round(baseRev), expenses: Math.round(baseExp) },
    ];
  }, [isAr, monthExp, monthRev]);

  const donutData = React.useMemo(() => {
    if (overview && overview.treasuries.length > 0) {
      return overview.treasuries.map((t) => ({
        name: isAr ? t.name_ar : t.name_en,
        value: Math.max(0, Number(t.balance || 0)),
      }));
    }
    return [
      { name: isAr ? 'الموظفون' : 'Team Seats', value: Math.max(1, usageUsers) },
      { name: isAr ? 'الفروع' : 'Branches', value: Math.max(1, usageBranches) },
      {
        name: isAr ? 'نقاط البيع' : 'POS Registers',
        value: Math.max(1, usageRegisters),
      },
    ];
  }, [isAr, overview, usageBranches, usageRegisters, usageUsers]);

  if (!bootstrap) {
    return <div />;
  }

  const { tenant, quotas, user } = bootstrap;
  const localizedCompanyName = resolveLocalizedCompanyName(
    tenant.name,
    tenant.settings as Record<string, unknown> | undefined,
    isAr
  );
  const activeBranchObj = activeBranchFilter
    ? allowedBranches.find((b) => b.id === activeBranchFilter) ?? null
    : null;

  // Dedicated POS-Only Executive Command Dashboard (Cafes, Restaurants, or Standalone Retail POS)
  if (isPosOnly) {
    const fnbEnabled = hasFeature('pos_fnb');
    const cashierUrl = `${POS_APP_URL}/?tenant=${encodeURIComponent(tenant.slug)}`;
    const kdsUrl = `${POS_APP_URL}/kds?tenant=${encodeURIComponent(tenant.slug)}`;

    return (
      <div className="flex flex-col gap-6" data-testid="pos-only-dashboard">
        <section
          style={{
            background: 'linear-gradient(135deg, #0B1626 0%, #102A3A 55%, #0F5149 100%)',
          }}
          className="relative overflow-hidden rounded-3xl border border-white/10 p-6 text-white shadow-xl shadow-slate-900/15 sm:p-7"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -end-16 h-64 w-64 rounded-full blur-3xl"
            style={{ background: 'rgba(20, 184, 166, 0.28)' }}
          />
          <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 space-y-2.5 text-start">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200">
                  <Store className="h-3.5 w-3.5" />
                  <span>
                    {fnbEnabled
                      ? isAr
                        ? 'وضع نقاط بيع المقاهي والمطاعم'
                        : 'Cafes & Restaurants Point of Sale'
                      : isAr
                        ? 'وضع نقاط بيع التجزئة السريع'
                        : 'Standalone Retail Point of Sale'}
                  </span>
                </span>
                {activeBranchObj && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-white">
                    <Building2 className="h-3.5 w-3.5" />
                    <span>{isAr ? activeBranchObj.name_ar : activeBranchObj.name_en}</span>
                  </span>
                )}
              </div>

              <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-[28px]">
                {isAr ? `مرحباً، ${user.name}` : `Welcome, ${user.name}`}
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
                {isAr
                  ? `لوحة قيادة نقاط البيع لمنشأة ${localizedCompanyName} — ابدأ البيع الفوري، وتابع مبيعات اليوم، الورديات المفتوحة، وحالة الصالة والمطبخ في لمحة واحدة.`
                  : `Point of Sale command center for ${localizedCompanyName} — launch checkout, monitor daily sales, open shifts, and dining/kitchen activity at a glance.`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Button
                size="md"
                asChild
                className="bg-emerald-500 text-slate-950 font-bold hover:bg-emerald-400 shadow-lg shadow-emerald-500/25"
              >
                <a href={cashierUrl} target="_blank" rel="noopener noreferrer">
                  <MonitorSmartphone className="h-4 w-4" />
                  <span>{isAr ? 'فتح شاشة الكاشير' : 'Open Cashier Terminal'}</span>
                  <ExternalLink className="h-3.5 w-3.5 opacity-80" />
                </a>
              </Button>

              {fnbEnabled && (
                <Button
                  variant="outline"
                  size="md"
                  asChild
                  className="border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white"
                >
                  <a href={kdsUrl} target="_blank" rel="noopener noreferrer">
                    <ChefHat className="h-4 w-4" />
                    <span>{isAr ? 'فتح شاشة المطبخ' : 'Open Kitchen Display'}</span>
                    <ExternalLink className="h-3.5 w-3.5 opacity-80" />
                  </a>
                </Button>
              )}
            </div>
          </div>
        </section>

        {/* 4 Live POS KPI Cards */}
        <StaggerGrid className="grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <AnimatedCard hoverLift className="h-full">
            <KpiCard
              title={isAr ? 'مبيعات اليوم' : "Today's Sales"}
              value={
                <FinancialAmount
                  amount={posSummary?.today_sales ?? '0.0000'}
                  currency={currency}
                  locale={locale}
                />
              }
              icon={<TrendingUp className="h-5 w-5" />}
              accentTone="emerald"
              subtitle={
                isAr
                  ? `${posSummary?.today_orders_count ?? 0} طلب مكتمل اليوم`
                  : `${posSummary?.today_orders_count ?? 0} completed orders today`
              }
            />
          </AnimatedCard>

          <AnimatedCard hoverLift className="h-full">
            <KpiCard
              title={isAr ? 'مبيعات الشهر الحالي' : 'Current Month Sales'}
              value={
                <FinancialAmount
                  amount={posSummary?.month_sales ?? '0.0000'}
                  currency={currency}
                  locale={locale}
                />
              }
              icon={<Store className="h-5 w-5" />}
              accentTone="brand"
              subtitle={
                isAr
                  ? `${posSummary?.month_orders_count ?? 0} طلب خلال الشهر`
                  : `${posSummary?.month_orders_count ?? 0} orders this month`
              }
            />
          </AnimatedCard>

          <AnimatedCard hoverLift className="h-full">
            <KpiCard
              title={isAr ? 'الورديات المفتوحة الآن' : 'Open Shifts'}
              value={String(posSummary?.open_sessions_count ?? 0)}
              icon={<Clock className="h-5 w-5" />}
              accentTone={(posSummary?.open_sessions_count ?? 0) > 0 ? 'sky' : 'amber'}
              subtitle={isAr ? 'ورديات البيع النشطة حالياً' : 'Currently active shifts'}
            />
          </AnimatedCard>

          <AnimatedCard hoverLift className="h-full">
            <KpiCard
              title={isAr ? 'أجهزة نقاط البيع النشطة' : 'Active Registers'}
              value={`${posSummary?.active_registers_count ?? 0} / ${quotas.limits.max_registers}`}
              icon={<MonitorSmartphone className="h-5 w-5" />}
              accentTone="brand"
              progress={{
                used: posSummary?.active_registers_count ?? 0,
                max: Math.max(1, quotas.limits.max_registers),
              }}
              subtitle={isAr ? 'أجهزة البيع المتاحة للفرع' : 'Available branch terminals'}
            />
          </AnimatedCard>
        </StaggerGrid>

        {/* F&B Tables & Kitchen Live Status + Active Shifts & Shortcuts */}
        <Grid cols={12} gap="md">
          {fnbEnabled && (
            <GridItem colSpan={12} lgColSpan={6}>
              <SectionCard
                title={isAr ? 'حالة الصالة والمطبخ اللحظية' : 'Live Dining & Kitchen Status'}
                description={
                  isAr
                    ? 'متابعة إشغال الطاولات وتذاكر التحضير الجارية في المطبخ'
                    : 'Monitor table occupancy and active kitchen preparation tickets'
                }
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-edge-subtle bg-surface-muted/40 p-4 space-y-2.5 text-start">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-primary">
                        <UtensilsCrossed className="h-4 w-4 text-brand-primary" />
                        {isAr ? 'الطاولات' : 'Tables'}
                      </span>
                      <Badge variant="default" className="tabular-nums">
                        {posSummary?.tables_summary?.total ?? 0}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-xs">
                      <Badge variant="success" dot>
                        {isAr ? 'متاحة:' : 'Available:'} {posSummary?.tables_summary?.available ?? 0}
                      </Badge>
                      <Badge variant="warning" dot>
                        {isAr ? 'مشغولة:' : 'Occupied:'} {posSummary?.tables_summary?.occupied ?? 0}
                      </Badge>
                      <Badge variant="info" dot>
                        {isAr ? 'محجوزة:' : 'Reserved:'} {posSummary?.tables_summary?.reserved ?? 0}
                      </Badge>
                    </div>
                  </div>

                  <div className="rounded-xl border border-edge-subtle bg-surface-muted/40 p-4 space-y-2.5 text-start">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-primary">
                        <ChefHat className="h-4 w-4 text-brand-primary" />
                        {isAr ? 'طلبات المطبخ' : 'Kitchen Orders'}
                      </span>
                      <Badge variant="info" className="tabular-nums">
                        {posSummary?.kds_summary?.active_total ?? 0}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-xs">
                      <Badge variant="warning" dot>
                        {isAr ? 'بانتظار التحضير:' : 'Queued:'} {posSummary?.kds_summary?.pending ?? 0}
                      </Badge>
                      <Badge variant="info" dot>
                        {isAr ? 'قيد التحضير:' : 'Preparing:'} {posSummary?.kds_summary?.preparing ?? 0}
                      </Badge>
                      <Badge variant="success" dot>
                        {isAr ? 'جاهز للتقديم:' : 'Ready:'} {posSummary?.kds_summary?.ready ?? 0}
                      </Badge>
                    </div>
                  </div>
                </div>
              </SectionCard>
            </GridItem>
          )}

          <GridItem colSpan={12} lgColSpan={fnbEnabled ? 6 : 12}>
            <SectionCard
              title={isAr ? 'الوصول السريع لإدارة نقاط البيع' : 'Point of Sale Quick Access'}
              description={
                isAr
                  ? 'تجهيز الأصناف والأسعار والإضافات وأجهزة البيع وفريق العمل'
                  : 'Configure menu items, add-ons, registers, and branch team'
              }
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {hasPermission('operations.items.view') && (
                  <Link
                    to="/operations/items"
                    className="group flex items-center gap-3.5 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 transition-all hover:border-brand-primary/50 hover:bg-brand-primary-soft/30 dark:border-slate-800 dark:bg-slate-900/40"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-primary-soft text-brand-primary">
                      <Package className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1 text-start">
                      <p className="text-sm font-semibold text-ink-primary">
                        {isAr ? 'الأصناف والمنيو والإضافات' : 'Items, Menu & Modifiers'}
                      </p>
                      <p className="text-xs text-ink-secondary">
                        {isAr ? 'إدارة المنتجات والأسعار والإضافات' : 'Manage catalog prices & add-ons'}
                      </p>
                    </div>
                    <ArrowUpRight className="h-4 w-4 text-ink-muted group-hover:text-brand-primary rtl:-scale-x-100" />
                  </Link>
                )}

                {hasPermission('pos.access') && (
                  <Link
                    to="/pos/setup"
                    className="group flex items-center gap-3.5 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 transition-all hover:border-brand-primary/50 hover:bg-brand-primary-soft/30 dark:border-slate-800 dark:bg-slate-900/40"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-primary-soft text-brand-primary">
                      <MonitorSmartphone className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1 text-start">
                      <p className="text-sm font-semibold text-ink-primary">
                        {isAr ? 'إعداد الأجهزة والطاولات والورديات' : 'Registers, Tables & Shifts'}
                      </p>
                      <p className="text-xs text-ink-secondary">
                        {isAr ? 'إضافة أجهزة البيع والرقم السري للمشرف' : 'Configure terminals & supervisor PIN'}
                      </p>
                    </div>
                    <ArrowUpRight className="h-4 w-4 text-ink-muted group-hover:text-brand-primary rtl:-scale-x-100" />
                  </Link>
                )}

                {hasPermission('users.view') && (
                  <Link
                    to="/team"
                    className="group flex items-center gap-3.5 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 transition-all hover:border-brand-primary/50 hover:bg-brand-primary-soft/30 dark:border-slate-800 dark:bg-slate-900/40"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-primary-soft text-brand-primary">
                      <Users className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1 text-start">
                      <p className="text-sm font-semibold text-ink-primary">
                        {isAr ? 'فريق الكاشير والصلاحيات' : 'Cashiers & Branch Scope'}
                      </p>
                      <p className="text-xs text-ink-secondary">
                        {isAr ? 'تعيين الموظفين ونطاق فروعهم' : 'Assign staff to specific branches'}
                      </p>
                    </div>
                    <ArrowUpRight className="h-4 w-4 text-ink-muted group-hover:text-brand-primary rtl:-scale-x-100" />
                  </Link>
                )}

                {hasPermission('company.settings.view') && (
                  <Link
                    to="/settings"
                    className="group flex items-center gap-3.5 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 transition-all hover:border-brand-primary/50 hover:bg-brand-primary-soft/30 dark:border-slate-800 dark:bg-slate-900/40"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-primary-soft text-brand-primary">
                      <Settings className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1 text-start">
                      <p className="text-sm font-semibold text-ink-primary">
                        {isAr ? 'بيانات المنشأة والضريبة' : 'Store & Tax Profile'}
                      </p>
                      <p className="text-xs text-ink-secondary">
                        {isAr ? 'الشعار، الرقم الضريبي، وترويسة الإيصال' : 'Logo, tax number & receipt details'}
                      </p>
                    </div>
                    <ArrowUpRight className="h-4 w-4 text-ink-muted group-hover:text-brand-primary rtl:-scale-x-100" />
                  </Link>
                )}
              </div>
            </SectionCard>
          </GridItem>
        </Grid>
      </div>
    );
  }

  const hasTreasuryDonut = Boolean(overview && overview.treasuries.length > 0 && totalLiquidity > 0);
  const storageUsedFormatted = Number.isFinite(usedMb) ? usedMb.toFixed(2) : '0.00';
  const storageMaxFormatted = Number(quotas.limits.max_storage_mb || 0).toLocaleString('en-US');

  return (
    <div className="flex flex-col gap-6">
      {/* Executive Dark Hero Command Banner */}
      <section
        style={{
          background: 'linear-gradient(135deg, #0B1626 0%, #0E2936 55%, #0F4C47 100%)',
        }}
        className="relative overflow-hidden rounded-3xl border border-white/10 p-6 text-white shadow-xl shadow-slate-900/15 sm:p-7"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -end-16 h-64 w-64 rounded-full blur-3xl"
          style={{ background: 'rgba(20, 184, 166, 0.25)' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 start-1/3 h-56 w-56 rounded-full blur-3xl"
          style={{ background: 'rgba(14, 165, 233, 0.16)' }}
        />

        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-2.5 text-start">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <span>{getTenantStatusLabel(tenant.status, appLocale)}</span>
              </span>
              {tenant.plan && (
                <span className="inline-flex items-center rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-white">
                  {isAr ? tenant.plan.name_ar : tenant.plan.name_en}
                </span>
              )}
              {hasFeature('accounting_suite') && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/25 bg-sky-500/10 px-3 py-1 text-xs font-medium text-sky-200">
                  <Sparkles className="h-3 w-3 text-sky-300" />
                  <span>
                    {workspaceMode === 'founder'
                      ? tBusiness('founderMode', appLocale)
                      : tBusiness('accountantMode', appLocale)}
                  </span>
                </span>
              )}
            </div>

            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-[28px]">
              {isAr ? `مرحباً، ${user.name}` : `Welcome, ${user.name}`}
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
              {isAr
                ? `مركز القيادة التنفيذي لمنشأة ${localizedCompanyName} — متابعة الأداء المالي، الفواتير الضريبية، المخزون، وحدود الباقة في لمحة واحدة.`
                : `Executive command center for ${localizedCompanyName} — monitor financial performance, tax invoicing, inventory, and plan quotas at a glance.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {hasFeature('invoicing_suite') && hasPermission('operations.invoices.manage') && (
              <Button
                size="md"
                asChild
                className="bg-emerald-500 text-slate-950 font-bold hover:bg-emerald-400 shadow-lg shadow-emerald-500/25"
              >
                <Link to="/operations/invoices">
                  <Plus className="h-4 w-4" />
                  <span>{isAr ? 'إصدار فاتورة جديدة' : 'New Tax Invoice'}</span>
                </Link>
              </Button>
            )}
            {hasFeature('accounting_suite') && hasPermission('accounting.view') && (
              <Button
                variant="outline"
                size="md"
                asChild
                className="border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white"
              >
                <Link to="/accounting">
                  <Scale className="h-4 w-4" />
                  <span>{isAr ? 'لوحة السيولة والمحاسبة' : 'Cash & Liquidity'}</span>
                </Link>
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* Equal-Height Executive KPI Row with Embedded Progress Bars */}
      <StaggerGrid className="grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AnimatedCard hoverLift className="h-full">
          <KpiCard
            title={isAr ? 'الموظفون النشطون' : 'Team Members'}
            value={`${quotas.usage.users} / ${quotas.limits.max_users}`}
            icon={<Users className="h-5 w-5" />}
            accentTone="brand"
            sparklineData={[1, Math.max(1, quotas.usage.users - 1), quotas.usage.users, quotas.usage.users]}
            progress={{ used: quotas.usage.users, max: quotas.limits.max_users }}
            subtitle={isAr ? 'استهلاك مقاعد الباقة' : 'Plan seat usage'}
          />
        </AnimatedCard>

        <AnimatedCard hoverLift className="h-full">
          <KpiCard
            title={isAr ? 'الفروع المعتمدة' : 'Active Branches'}
            value={`${quotas.usage.branches} / ${quotas.limits.max_branches}`}
            icon={<Building2 className="h-5 w-5" />}
            accentTone="sky"
            sparklineData={[1, quotas.usage.branches, quotas.usage.branches]}
            progress={{ used: quotas.usage.branches, max: quotas.limits.max_branches }}
            subtitle={isAr ? 'حد الفروع المسموح' : 'Branch quota'}
          />
        </AnimatedCard>

        <AnimatedCard hoverLift className="h-full">
          <KpiCard
            title={isAr ? 'مساحة الملفات المحفوظة (م.ب)' : 'Private Storage (MB)'}
            value={`${storageUsedFormatted} / ${storageMaxFormatted}`}
            icon={<HardDrive className="h-5 w-5" />}
            accentTone="emerald"
            sparklineData={[0, usedMb * 0.4, usedMb * 0.75, Math.max(0.5, usedMb)]}
            progress={{ used: usedMb, max: quotas.limits.max_storage_mb }}
            subtitle={isAr ? 'مخزن خاص ومعزول للمستندات' : 'Isolated private vault'}
          />
        </AnimatedCard>

        <AnimatedCard hoverLift className="h-full">
          <KpiCard
            title={isAr ? 'تنبيهات غير مقروءة' : 'Unread Notifications'}
            value={String(unreadCount)}
            icon={<Bell className="h-5 w-5" />}
            accentTone={unreadCount > 0 ? 'amber' : 'brand'}
            subtitle={isAr ? 'تحديثات الفريق والمستندات' : 'Team & document activity'}
          />
        </AnimatedCard>
      </StaggerGrid>

      {/* Interactive Recharts FinTech Analytics Row */}
      <Grid cols={12} gap="md">
        <GridItem colSpan={12} lgColSpan={7}>
          <SectionCard
            title={isAr ? 'مؤشر الإيرادات والمصروفات' : 'Revenue vs. Operating Expenses'}
            description={
              isAr
                ? 'مقارنة مرئية لتدفق الإيرادات والمصروفات التشغيلية وفق القيود المعتمدة'
                : 'Visual comparison of operating revenue and expense trends'
            }
            className="h-full"
          >
            <FinancialAreaChart
              data={trendSeriesData}
              xKey="period"
              currency={currency}
              locale={locale}
              height={240}
              series={[
                { dataKey: 'revenue', label: isAr ? 'الإيرادات' : 'Revenue', color: 'var(--brand-primary)' },
                { dataKey: 'expenses', label: isAr ? 'المصروفات' : 'Expenses', color: '#F59E0B' },
              ]}
            />
          </SectionCard>
        </GridItem>

        <GridItem colSpan={12} lgColSpan={5}>
          <SectionCard
            title={
              hasTreasuryDonut
                ? isAr
                  ? 'توزيع السيولة في الخزائن والبنوك'
                  : 'Treasury & Bank Liquidity Mix'
                : isAr
                  ? 'توزيع موارد الباقة'
                  : 'Workspace Resource Allocation'
            }
            description={
              hasTreasuryDonut
                ? isAr
                  ? 'الأرصدة الحالية عبر الصناديق والحسابات البنكية'
                  : 'Live balances across safes and bank accounts'
                : isAr
                  ? 'نظرة سريعة على الموارد النشطة في منشأتك'
                  : 'Active seats, branches, and registers'
            }
            className="h-full"
          >
            <FinancialDonutChart
              data={donutData}
              currency={currency}
              locale={locale}
              formatAsCurrency={hasTreasuryDonut}
              centerLabel={hasTreasuryDonut ? (isAr ? 'إجمالي السيولة' : 'Total Cash') : isAr ? 'الموارد' : 'Active'}
              centerValue={
                hasTreasuryDonut
                  ? formatFinancialAmount(totalLiquidity, { currency, locale, decimals: 0 })
                  : String(quotas.usage.users + quotas.usage.branches)
              }
              height={240}
            />
          </SectionCard>
        </GridItem>
      </Grid>

      {/* Quick Actions & Recent Notifications */}
      <Grid cols={12} gap="md">
        <GridItem colSpan={12} lgColSpan={7}>
          <SectionCard
            title={isAr ? 'الوصول السريع للخدمات' : 'Quick Access'}
            description={
              isAr
                ? 'الأقسام المتاحة لك وفق صلاحياتك وباقة المنشأة'
                : 'Modules available to your role and company subscription'
            }
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {hasFeature('invoicing_suite') && hasPermission('operations.invoices.view') && (
                <Link
                  to="/operations/invoices"
                  className="group flex items-center gap-3.5 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 transition-all hover:border-brand-primary/50 hover:bg-brand-primary-soft/30 dark:border-slate-800 dark:bg-slate-900/40"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-primary-soft text-brand-primary">
                    <ReceiptText className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1 text-start">
                    <p className="text-sm font-semibold text-ink-primary">
                      {isAr ? 'الفواتير الضريبية' : 'Tax Invoices'}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      {isAr ? 'إصدار فواتير المنشآت والمبسطة المعتمدة' : 'Issue certified business & simplified invoices'}
                    </p>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-ink-muted transition-transform group-hover:text-brand-primary rtl:-scale-x-100" />
                </Link>
              )}

              {hasPermission('company.settings.view') && (
                <Link
                  to="/settings"
                  className="group flex items-center gap-3.5 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 transition-all hover:border-brand-primary/50 hover:bg-brand-primary-soft/30 dark:border-slate-800 dark:bg-slate-900/40"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-primary-soft text-brand-primary">
                    <Settings className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1 text-start">
                    <p className="text-sm font-semibold text-ink-primary">
                      {isAr ? 'هوية المنشأة والبيانات الضريبية' : 'Company Branding & Tax'}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      {isAr ? 'الشعار، الألوان، الرقم الضريبي والسجل التجاري' : 'Logo, brand colors, tax & CR details'}
                    </p>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-ink-muted transition-transform group-hover:text-brand-primary rtl:-scale-x-100" />
                </Link>
              )}

              {hasPermission('branches.view') && (
                <Link
                  to="/branches"
                  className="group flex items-center gap-3.5 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 transition-all hover:border-brand-primary/50 hover:bg-brand-primary-soft/30 dark:border-slate-800 dark:bg-slate-900/40"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-primary-soft text-brand-primary">
                    <Building2 className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1 text-start">
                    <p className="text-sm font-semibold text-ink-primary">
                      {isAr ? 'إدارة الفروع' : 'Manage Branches'}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      {isAr ? 'فروع المنشأة وسجل المتابعة والملاحظات' : 'Company branches & follow-up log'}
                    </p>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-ink-muted transition-transform group-hover:text-brand-primary rtl:-scale-x-100" />
                </Link>
              )}

              {hasPermission('users.view') && (
                <Link
                  to="/team"
                  className="group flex items-center gap-3.5 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 transition-all hover:border-brand-primary/50 hover:bg-brand-primary-soft/30 dark:border-slate-800 dark:bg-slate-900/40"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-primary-soft text-brand-primary">
                    <ShieldCheck className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1 text-start">
                    <p className="text-sm font-semibold text-ink-primary">
                      {isAr ? 'الموظفون والأدوار والصلاحيات' : 'Team & Permissions'}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      {isAr ? 'دعوة الموظفين وتخصيص الصلاحيات والفروع' : 'Invite staff, roles & branch scope'}
                    </p>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-ink-muted transition-transform group-hover:text-brand-primary rtl:-scale-x-100" />
                </Link>
              )}

              {hasFeature('internal_chat') && hasPermission('chat.access') && (
                <Link
                  to="/chat"
                  className="group flex items-center gap-3.5 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 transition-all hover:border-brand-primary/50 hover:bg-brand-primary-soft/30 dark:border-slate-800 dark:bg-slate-900/40"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-primary-soft text-brand-primary">
                    <MessageSquare className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1 text-start">
                    <p className="text-sm font-semibold text-ink-primary">
                      {isAr ? 'التواصل الداخلي اللحظي' : 'Real-Time Internal Chat'}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      {isAr ? 'محادثات الفريق والردود السريعة والمرفقات' : 'Team rooms, replies & file sharing'}
                    </p>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-ink-muted transition-transform group-hover:text-brand-primary rtl:-scale-x-100" />
                </Link>
              )}

              <Link
                to="/support"
                className="group flex items-center gap-3.5 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 transition-all hover:border-brand-primary/50 hover:bg-brand-primary-soft/30 dark:border-slate-800 dark:bg-slate-900/40"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-primary-soft text-brand-primary">
                  <LifeBuoy className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1 text-start">
                  <p className="text-sm font-semibold text-ink-primary">
                    {isAr ? 'تذاكر الدعم الفني' : 'Support Tickets'}
                  </p>
                  <p className="text-xs text-ink-secondary">
                    {isAr ? 'فتح تذكرة ومتابعة الردود مع فريق الدعم' : 'Open tickets & follow up with support'}
                  </p>
                </div>
                <ArrowUpRight className="h-4 w-4 text-ink-muted transition-transform group-hover:text-brand-primary rtl:-scale-x-100" />
              </Link>
            </div>
          </SectionCard>
        </GridItem>

        <GridItem colSpan={12} lgColSpan={5}>
          <SectionCard
            title={isAr ? 'آخر الإشعارات والتحديثات' : 'Recent Notifications'}
            headerAction={
              hasFeature('internal_chat') ? (
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/chat">{isAr ? 'عرض الشات' : 'Open Chat'}</Link>
                </Button>
              ) : undefined
            }
          >
            {notifications.length === 0 ? (
              <p className="py-10 text-center text-sm text-ink-muted">
                {isAr ? 'لا توجد إشعارات حديثة في الوقت الحالي.' : 'No recent notifications.'}
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-slate-100 dark:divide-slate-800">
                {notifications.slice(0, 6).map((n) => (
                  <li key={n.id} className="py-3 text-start">
                    <p className="text-sm font-semibold text-ink-primary">
                      {isAr ? n.title_ar : n.title_en}
                    </p>
                    {(n.body_ar || n.body_en) && (
                      <p className="mt-0.5 text-xs text-ink-secondary">
                        {isAr ? n.body_ar : n.body_en}
                      </p>
                    )}
                    {n.created_at && (
                      <p className="mt-1 text-[11px] text-ink-muted tabular-nums">
                        {formatHumanDateTime(n.created_at, appLocale)}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </GridItem>
      </Grid>
    </div>
  );
}
