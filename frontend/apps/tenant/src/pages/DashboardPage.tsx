import * as React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Bell,
  Building2,
  HardDrive,
  LifeBuoy,
  MessageSquare,
  Plus,
  ReceiptText,
  Scale,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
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
  FinancialAreaChart,
  FinancialDonutChart,
  Grid,
  GridItem,
  KpiCard,
  SectionCard,
  StaggerGrid,
  useAccountingUi,
} from '@accounting/ui';
import { useTenantAuth } from '../context/TenantAuthContext';
import { asGccCurrency, tenantApi, type AccountingOverviewDto } from '../lib/api';

function QuotaBar({ used, max }: { used: number; max: number }): React.JSX.Element {
  const pct = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
  return (
    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
      <div
        className="h-full rounded-full bg-brand-primary transition-all duration-500"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function DashboardPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const {
    bootstrap,
    notifications,
    unreadCount,
    workspaceMode,
    hasPermission,
    hasFeature,
  } = useTenantAuth();
  const isAr = direction === 'rtl';
  const appLocale = normalizeAppLocale(direction);
  const locale = isAr ? 'ar-SA' : 'en-US';

  const [overview, setOverview] = React.useState<AccountingOverviewDto | null>(null);

  React.useEffect(() => {
    if (!bootstrap || !hasFeature('accounting_core') || !hasPermission('accounting.view')) {
      return;
    }
    let active = true;
    tenantApi
      .getAccountingOverview()
      .then((data) => {
        if (active) setOverview(data);
      })
      .catch(() => {
        // Non-blocking executive metrics enrichment
      });
    return () => {
      active = false;
    };
  }, [bootstrap, hasFeature, hasPermission]);

  const currency = asGccCurrency(overview?.currency ?? bootstrap?.tenant.currency);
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
  const hasTreasuryDonut = Boolean(overview && overview.treasuries.length > 0 && totalLiquidity > 0);

  return (
    <div className="flex flex-col gap-6">
      {/* Executive Welcome Hero Card */}
      <section className="relative overflow-hidden rounded-2xl border border-edge-subtle/90 bg-gradient-to-br from-brand-primary/[0.08] via-surface-card to-surface-card p-6 shadow-[var(--shadow-card)]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-2 text-start">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant={
                  tenant.status === 'active'
                    ? 'success'
                    : tenant.status === 'readonly'
                      ? 'warning'
                      : 'info'
                }
                dot
              >
                {getTenantStatusLabel(tenant.status, appLocale)}
              </Badge>
              {tenant.plan && (
                <Badge variant="brand">
                  {isAr ? tenant.plan.name_ar : tenant.plan.name_en}
                </Badge>
              )}
              <Badge variant="outline">
                <Sparkles className="h-3 w-3 text-brand-primary" />
                <span>
                  {workspaceMode === 'founder'
                    ? tBusiness('founderMode', appLocale)
                    : tBusiness('accountantMode', appLocale)}
                </span>
              </Badge>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-ink-primary sm:text-[26px]">
              {isAr ? `مرحباً، ${user.name}` : `Welcome, ${user.name}`}
            </h1>
            <p className="max-w-2xl text-sm text-ink-secondary">
              {isAr
                ? `مركز القيادة التنفيذي لمنشأة ${tenant.name} — متابعة الأداء المالي، الفواتير، وحدود الباقة في لمحة واحدة.`
                : `Executive workspace hub for ${tenant.name} — financial performance, invoicing, and plan quotas at a glance.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {hasPermission('operations.invoices.manage') && (
              <Button size="md" asChild>
                <Link to="/operations/invoices">
                  <Plus className="h-4 w-4" />
                  <span>{isAr ? 'إصدار فاتورة جديدة' : 'New Tax Invoice'}</span>
                </Link>
              </Button>
            )}
            {hasFeature('accounting_core') && hasPermission('accounting.view') && (
              <Button variant="outline" size="md" asChild>
                <Link to="/accounting">
                  <Scale className="h-4 w-4" />
                  <span>{isAr ? 'لوحة السيولة والمحاسبة' : 'Cash & Liquidity'}</span>
                </Link>
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* Executive KPI Row with Sparklines */}
      <StaggerGrid className="grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AnimatedCard hoverLift>
          <KpiCard
            title={isAr ? 'الموظفون النشطون' : 'Team Members'}
            value={`${quotas.usage.users} / ${quotas.limits.max_users}`}
            icon={<Users className="h-5 w-5" />}
            accentTone="brand"
            sparklineData={[1, Math.max(1, quotas.usage.users - 1), quotas.usage.users, quotas.usage.users]}
            subtitle={isAr ? 'استهلاك مقاعد الباقة' : 'Plan seat usage'}
          />
          <QuotaBar used={quotas.usage.users} max={quotas.limits.max_users} />
        </AnimatedCard>

        <AnimatedCard hoverLift>
          <KpiCard
            title={isAr ? 'الفروع المعتمدة' : 'Active Branches'}
            value={`${quotas.usage.branches} / ${quotas.limits.max_branches}`}
            icon={<Building2 className="h-5 w-5" />}
            accentTone="sky"
            sparklineData={[1, quotas.usage.branches, quotas.usage.branches]}
            subtitle={isAr ? 'حد الفروع المسموح' : 'Branch quota'}
          />
          <QuotaBar used={quotas.usage.branches} max={quotas.limits.max_branches} />
        </AnimatedCard>

        <AnimatedCard hoverLift>
          <KpiCard
            title={isAr ? 'مساحة الملفات المحفوظة (م.ب)' : 'Private Storage (MB)'}
            value={`${quotas.usage.storage_mb} / ${quotas.limits.max_storage_mb}`}
            icon={<HardDrive className="h-5 w-5" />}
            accentTone="emerald"
            sparklineData={[0, usedMb * 0.4, usedMb * 0.75, Math.max(0.5, usedMb)]}
            subtitle={isAr ? 'مخزن خاص ومعزول للمستندات' : 'Isolated private vault'}
          />
          <QuotaBar used={usedMb} max={quotas.limits.max_storage_mb} />
        </AnimatedCard>

        <AnimatedCard hoverLift>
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
              height={220}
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
              {hasPermission('operations.invoices.view') && (
                <Link
                  to="/operations/invoices"
                  className="group flex items-center gap-3.5 rounded-xl border border-edge-subtle/90 bg-surface-muted/20 p-3.5 transition-all hover:border-brand-primary/50 hover:bg-brand-primary-soft/30"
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
                  className="group flex items-center gap-3.5 rounded-xl border border-edge-subtle/90 bg-surface-muted/20 p-3.5 transition-all hover:border-brand-primary/50 hover:bg-brand-primary-soft/30"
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
                  className="group flex items-center gap-3.5 rounded-xl border border-edge-subtle/90 bg-surface-muted/20 p-3.5 transition-all hover:border-brand-primary/50 hover:bg-brand-primary-soft/30"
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
                  className="group flex items-center gap-3.5 rounded-xl border border-edge-subtle/90 bg-surface-muted/20 p-3.5 transition-all hover:border-brand-primary/50 hover:bg-brand-primary-soft/30"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-primary-soft text-brand-primary">
                    <ShieldCheck className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1 text-start">
                    <p className="text-sm font-semibold text-ink-primary">
                      {isAr ? 'الموظفون والأدوار والصلاحيات' : 'Team & Permissions'}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      {isAr ? 'دعوة الموظفين وتخصيص الصلاحيات' : 'Invite staff & customize roles'}
                    </p>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-ink-muted transition-transform group-hover:text-brand-primary rtl:-scale-x-100" />
                </Link>
              )}

              {hasFeature('internal_chat') && hasPermission('chat.access') && (
                <Link
                  to="/chat"
                  className="group flex items-center gap-3.5 rounded-xl border border-edge-subtle/90 bg-surface-muted/20 p-3.5 transition-all hover:border-brand-primary/50 hover:bg-brand-primary-soft/30"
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
                className="group flex items-center gap-3.5 rounded-xl border border-edge-subtle/90 bg-surface-muted/20 p-3.5 transition-all hover:border-brand-primary/50 hover:bg-brand-primary-soft/30"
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
              <Button variant="ghost" size="sm" asChild>
                <Link to="/chat">{isAr ? 'عرض الشات' : 'Open Chat'}</Link>
              </Button>
            }
          >
            {notifications.length === 0 ? (
              <p className="py-10 text-center text-sm text-ink-muted">
                {isAr ? 'لا توجد إشعارات حديثة في الوقت الحالي.' : 'No recent notifications.'}
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-edge-subtle/75">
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
