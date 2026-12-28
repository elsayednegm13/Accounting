import * as React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeftRight,
  BookOpen,
  CheckCircle2,
  Flame,
  FolderTree,
  Handshake,
  Hourglass,
  Landmark,
  Lock,
  Plus,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import { formatFinancialAmount, normalizeAppLocale, tBusiness } from '@accounting/shared';
import {
  AnimatedCard,
  Badge,
  Button,
  FinancialAmount,
  Grid,
  GridItem,
  KpiCard,
  PageHeader,
  SectionCard,
  Skeleton,
  StaggerGrid,
  notify,
  useAccountingUi,
} from '@accounting/ui';
import { FinancialBarChart, FinancialDonutChart } from '@accounting/ui/charts';
import { useTenantAuth } from '../../context/TenantAuthContext';
import { asGccCurrency, tenantApi, type AccountingOverviewDto } from '../../lib/api';

export function AccountingDashboardPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const { workspaceMode, setWorkspaceMode, hasPermission } = useTenantAuth();
  const isAr = direction === 'rtl';
  const isArRef = React.useRef(isAr);
  isArRef.current = isAr;
  const appLocale = normalizeAppLocale(direction);

  const [overview, setOverview] = React.useState<AccountingOverviewDto | null>(null);
  const [loading, setLoading] = React.useState(true);

  const loadOverview = React.useCallback(async () => {
    setLoading(true);
    try {
      const data = await tenantApi.getAccountingOverview();
      setOverview(data);
    } catch (err) {
      notify.error(
        err instanceof Error ? err.message : isArRef.current ? 'تعذر تحميل مؤشرات السيولة' : 'Failed to load metrics'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const currency = asGccCurrency(overview?.currency);
  const locale = isAr ? 'ar-SA' : 'en-US';

  const summaryBarData = React.useMemo(() => {
    if (!overview) return [];
    return [
      {
        label: isAr ? 'السيولة المتاحة' : 'Liquidity',
        value: Math.max(0, Number(overview.total_liquidity || 0)),
      },
      {
        label: isAr ? 'إيرادات الشهر' : 'Month Rev.',
        value: Math.max(0, Number(overview.month_revenue || 0)),
      },
      {
        label: isAr ? 'مصروفات الشهر' : 'Month Exp.',
        value: Math.max(0, Number(overview.month_expense || 0)),
      },
      {
        label: isAr ? 'جاري الشركاء' : 'Partners Net',
        value: Math.abs(Number(overview.partners_net_balance || 0)),
      },
    ];
  }, [isAr, overview]);

  const treasuryDonutData = React.useMemo(() => {
    if (!overview) return [];
    return overview.treasuries.map((t) => ({
      name: isAr ? t.name_ar : t.name_en,
      value: Math.max(0, Number(t.balance || 0)),
    }));
  }, [isAr, overview]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={isAr ? 'لوحة السيولة والمحاسبة الذكية' : 'Liquidity & Accounting Hub'}
        subtitle={
          workspaceMode === 'founder'
            ? isAr
              ? 'عرض تنفيذي للمؤسسين: السيولة المتاحة، معدل المصروف الشهري، عمر السيولة المتوقع، وجاري الشركاء'
              : 'Founder Mode: instant liquidity, monthly burn rate, projected cash runway, and partner balances'
            : isAr
              ? 'وضع المحاسب: متابعة السيولة وتوازن دفتر الأستاذ العام والوصول السريع للشجرة والقيود'
              : 'Accountant Mode: ledger health, liquidity monitoring, COA, and journal entries'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {overview && (
              <Badge variant={overview.ledger_balanced ? 'success' : 'danger'} dot>
                <CheckCircle2 className="h-3.5 w-3.5" />
                {overview.ledger_balanced
                  ? isAr
                    ? 'دفتر الأستاذ متوازن 100%'
                    : 'Ledger Balanced'
                  : isAr
                    ? 'تنبيه عدم توازن'
                    : 'Unbalanced Ledger'}
              </Badge>
            )}
            <Button variant="outline" size="sm" onClick={() => void loadOverview()}>
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{isAr ? 'تحديث الأرصدة' : 'Refresh'}</span>
            </Button>
          </div>
        }
      />

      {loading || !overview ? (
        <Grid cols={12} gap="md">
          {[1, 2, 3, 4].map((i) => (
            <GridItem key={i} colSpan={12} smColSpan={6} lgColSpan={3}>
              <Skeleton className="h-36 w-full rounded-xl" />
            </GridItem>
          ))}
        </Grid>
      ) : (
        <>
          <StaggerGrid className="grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <AnimatedCard hoverLift>
              <KpiCard
                title={tBusiness('totalLiquidity', appLocale)}
                value={
                  <FinancialAmount
                    amount={overview.total_liquidity}
                    currency={currency}
                    locale={locale}
                  />
                }
                icon={<Wallet className="h-5 w-5" />}
                accentTone="brand"
                sparklineData={[
                  Number(overview.total_liquidity) * 0.78,
                  Number(overview.total_liquidity) * 0.86,
                  Number(overview.total_liquidity) * 0.94,
                  Number(overview.total_liquidity),
                ]}
                subtitle={isAr ? 'إجمالي الخزائن والبنوك ومدى' : 'Cash, Banks & Mada'}
              />
            </AnimatedCard>

            <AnimatedCard hoverLift>
              <KpiCard
                title={tBusiness('burnRate', appLocale)}
                value={
                  <FinancialAmount
                    amount={overview.burn_rate}
                    currency={currency}
                    locale={locale}
                  />
                }
                icon={<Flame className="h-5 w-5" />}
                accentTone="rose"
                sparklineData={[
                  Number(overview.burn_rate) * 0.85,
                  Number(overview.burn_rate) * 1.05,
                  Number(overview.burn_rate) * 0.96,
                  Number(overview.burn_rate),
                ]}
                subtitle={isAr ? 'متوسط المصروفات التشغيلية لآخر 3 أشهر' : '3-month avg operating expenses'}
              />
            </AnimatedCard>

            <AnimatedCard hoverLift>
              <KpiCard
                title={tBusiness('cashRunway', appLocale)}
                value={
                  overview.runway_months !== null ? (
                    <span className="tabular-nums">
                      {overview.runway_months} {isAr ? 'شهر' : 'mos'}
                    </span>
                  ) : (
                    <span>{isAr ? 'مستقر ومستدام' : 'Sustainable'}</span>
                  )
                }
                icon={<Hourglass className="h-5 w-5" />}
                accentTone="sky"
                subtitle={
                  isAr
                    ? `مصروفات هذا الشهر: ${formatFinancialAmount(overview.month_expense, { currency, locale })}`
                    : `This month expenses: ${formatFinancialAmount(overview.month_expense, { currency, locale })}`
                }
              />
            </AnimatedCard>

            <AnimatedCard hoverLift>
              <KpiCard
                title={tBusiness('partnersNet', appLocale)}
                value={
                  <FinancialAmount
                    amount={overview.partners_net_balance}
                    currency={currency}
                    locale={locale}
                    highlightSign
                  />
                }
                icon={<Handshake className="h-5 w-5" />}
                accentTone="emerald"
                subtitle={
                  Number(overview.partners_net_balance) > 0
                    ? isAr
                      ? 'دائن للشركاء (التزام على المنشأة)'
                      : 'Owed to partners'
                    : Number(overview.partners_net_balance) < 0
                      ? isAr
                        ? 'مدين على الشركاء'
                        : 'Owed by partners'
                      : isAr
                        ? 'رصيد متعادل'
                        : 'Settled'
                }
              />
            </AnimatedCard>
          </StaggerGrid>

          {/* Interactive Liquidity & Treasury Charts */}
          <Grid cols={12} gap="md">
            <GridItem colSpan={12} lgColSpan={7}>
              <SectionCard
                title={isAr ? 'الملخص المالي البصري' : 'Financial Position Snapshot'}
                description={
                  isAr
                    ? 'مقارنة مباشرة بين السيولة المتاحة وإيرادات ومصروفات الشهر وجاري الشركاء'
                    : 'Direct view of liquidity, monthly revenue, expenses, and partner balances'
                }
              >
                <FinancialBarChart
                  data={summaryBarData}
                  xKey="label"
                  currency={currency}
                  locale={locale}
                  height={240}
                  series={[
                    { dataKey: 'value', label: isAr ? 'القيمة' : 'Amount', color: 'var(--brand-primary)' },
                  ]}
                />
              </SectionCard>
            </GridItem>

            <GridItem colSpan={12} lgColSpan={5}>
              <SectionCard
                title={isAr ? 'توزيع الأرصدة عبر الخزائن والبنوك' : 'Liquidity Distribution by Treasury'}
                description={
                  isAr
                    ? 'النسب والأرصدة الحالية في الصناديق والحسابات البنكية'
                    : 'Current share across cash safes and bank accounts'
                }
              >
                <FinancialDonutChart
                  data={treasuryDonutData}
                  currency={currency}
                  locale={locale}
                  centerLabel={isAr ? 'إجمالي السيولة' : 'Total Liquidity'}
                  centerValue={formatFinancialAmount(overview.total_liquidity, {
                    currency,
                    locale,
                    decimals: 0,
                  })}
                  height={220}
                />
              </SectionCard>
            </GridItem>
          </Grid>

          <Grid cols={12} gap="md">
            {/* Treasury Balances */}
            <GridItem colSpan={12} lgColSpan={7}>
              <SectionCard
                title={isAr ? 'أرصدة الخزائن والبنوك' : 'Treasury & Bank Balances'}
                description={
                  isAr
                    ? 'الأرصدة الفعلية المحسوبة من قيود دفتر الأستاذ المعتمدة بدقة مالية كاملة'
                    : 'Live balances computed from posted general ledger entries at 4-decimal precision'
                }
                headerAction={
                  <Button variant="outline" size="sm" asChild>
                    <Link to="/accounting/treasury">
                      <ArrowLeftRight className="h-3.5 w-3.5" />
                      <span>{isAr ? 'إدارة وتحويل' : 'Manage & Transfer'}</span>
                    </Link>
                  </Button>
                }
              >
                {overview.treasuries.length === 0 ? (
                  <p className="py-6 text-center text-sm text-ink-muted">
                    {isAr ? 'لا توجد خزائن أو بنوك مضافة بعد.' : 'No treasury accounts configured yet.'}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {overview.treasuries.map((t) => (
                      <div
                        key={t.id}
                        className="flex flex-col justify-between gap-2.5 rounded-xl border border-edge-subtle/90 bg-surface-muted/30 p-4 text-start transition-colors hover:border-brand-primary/35"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-ink-primary">
                              {isAr ? t.name_ar : t.name_en}
                            </p>
                            <p className="text-xs text-ink-muted tabular-nums">
                              {t.account_code} {t.bank_name ? `• ${t.bank_name}` : ''}
                            </p>
                          </div>
                          <Badge variant={t.type === 'bank' ? 'info' : 'brand'}>
                            {t.type === 'bank'
                              ? isAr
                                ? 'بنك'
                                : 'Bank'
                              : t.type === 'mada_wallet'
                                ? isAr
                                  ? 'مدى'
                                  : 'Mada'
                                : isAr
                                  ? 'خزينة'
                                  : 'Cash'}
                          </Badge>
                        </div>
                        <div className="pt-1 text-lg font-bold text-ink-primary">
                          <FinancialAmount
                            amount={t.balance}
                            currency={asGccCurrency(t.currency)}
                            locale={locale}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </SectionCard>
            </GridItem>

            {/* Quick Accounting Shortcuts + Period Status */}
            <GridItem colSpan={12} lgColSpan={5}>
              <SectionCard
                title={isAr ? 'إجراءات سريعة وحالة الفترات' : 'Quick Actions & Period Locks'}
                description={
                  isAr
                    ? `فترات مفتوحة: ${overview.periods.open} | فترات مقفلة: ${overview.periods.locked}`
                    : `Open periods: ${overview.periods.open} | Locked periods: ${overview.periods.locked}`
                }
              >
                <div className="flex flex-col gap-2.5">
                  <Button variant="primary" className="w-full justify-start" asChild>
                    <Link to="/accounting/treasury">
                      <Landmark className="h-4 w-4" />
                      <span>{isAr ? 'تحويل داخلي بين الخزائن والبنوك' : 'Internal Treasury Transfer'}</span>
                    </Link>
                  </Button>

                  <Button variant="secondary" className="w-full justify-start" asChild>
                    <Link to="/accounting/partners">
                      <Handshake className="h-4 w-4" />
                      <span>{isAr ? 'تسجيل تمويل أو سحب شريك' : 'Record Partner Funding / Withdrawal'}</span>
                    </Link>
                  </Button>

                  {hasPermission('accounting.journals.manage') && (
                    <Button
                      variant="outline"
                      className="w-full justify-start"
                      onClick={() => setWorkspaceMode('accountant')}
                      asChild
                    >
                      <Link to="/accounting/journals">
                        <Plus className="h-4 w-4" />
                        <span>{isAr ? 'إنشاء قيد يومي يدوي وميزان المراجعة' : 'Manual Journal & Trial Balance'}</span>
                      </Link>
                    </Button>
                  )}

                  <Button
                    variant="outline"
                    className="w-full justify-start"
                    onClick={() => setWorkspaceMode('accountant')}
                    asChild
                  >
                    <Link to="/accounting/coa">
                      <FolderTree className="h-4 w-4" />
                      <span>{isAr ? 'استعراض شجرة الحسابات الذكية' : 'Browse Smart Chart of Accounts'}</span>
                    </Link>
                  </Button>

                  <Button
                    variant="ghost"
                    className="w-full justify-start"
                    onClick={() => setWorkspaceMode('accountant')}
                    asChild
                  >
                    <Link to="/accounting/settings">
                      <Lock className="h-4 w-4" />
                      <span>{isAr ? 'الضرائب الخليجية وإقفال الفترات' : 'GCC Tax Rates & Period Locks'}</span>
                    </Link>
                  </Button>

                  <div className="mt-2 flex items-center justify-between rounded-xl border border-edge-subtle bg-surface-muted/40 px-3.5 py-2.5 text-xs">
                    <span className="flex items-center gap-1.5 text-ink-secondary">
                      <BookOpen className="h-3.5 w-3.5 text-brand-primary" />
                      <span>{isAr ? 'إجمالي دفتر الأستاذ (مدين = دائن)' : 'General Ledger Totals'}</span>
                    </span>
                    <FinancialAmount
                      amount={overview.ledger_total_debit}
                      currency={currency}
                      locale={locale}
                    />
                  </div>
                </div>
              </SectionCard>
            </GridItem>
          </Grid>
        </>
      )}
    </div>
  );
}
