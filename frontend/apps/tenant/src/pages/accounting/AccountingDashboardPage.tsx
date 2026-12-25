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
  Wallet,
} from 'lucide-react';
import {
  Badge,
  Button,
  FinancialAmount,
  Grid,
  GridItem,
  KpiCard,
  PageHeader,
  SectionCard,
  Skeleton,
  notify,
  useAccountingUi,
} from '@accounting/ui';
import { useTenantAuth } from '../../context/TenantAuthContext';
import { asGccCurrency, tenantApi, type AccountingOverviewDto } from '../../lib/api';

export function AccountingDashboardPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const { workspaceMode, setWorkspaceMode, hasPermission } = useTenantAuth();
  const isAr = direction === 'rtl';

  const [overview, setOverview] = React.useState<AccountingOverviewDto | null>(null);
  const [loading, setLoading] = React.useState(true);

  const loadOverview = React.useCallback(async () => {
    setLoading(true);
    try {
      const data = await tenantApi.getAccountingOverview();
      setOverview(data);
    } catch (err) {
      notify.error(
        err instanceof Error ? err.message : isAr ? 'تعذر تحميل مؤشرات السيولة' : 'Failed to load metrics'
      );
    } finally {
      setLoading(false);
    }
  }, [isAr]);

  React.useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const currency = asGccCurrency(overview?.currency);
  const locale = isAr ? 'ar-SA' : 'en-US';

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={isAr ? 'لوحة السيولة والمحاسبة الذكية' : 'Liquidity & Accounting Hub'}
        subtitle={
          workspaceMode === 'founder'
            ? isAr
              ? 'عرض مبسط للمؤسسين: السيولة المتاحة، معدل الحرق الشهري، عمر السيولة، وجاري الشركاء'
              : 'Founder Mode: instant liquidity, monthly burn rate, cash runway, and partner balances'
            : isAr
              ? 'وضع المحاسب: متابعة السيولة وتوازن دفتر الأستاذ العام والوصول السريع للشجرة والقيود'
              : 'Accountant Mode: ledger health, liquidity monitoring, COA, and journal entries'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {overview && (
              <Badge variant={overview.ledger_balanced ? 'success' : 'danger'}>
                <CheckCircle2 className="me-1 h-3.5 w-3.5" />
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
              {isAr ? 'تحديث الأرصدة' : 'Refresh'}
            </Button>
          </div>
        }
      />

      {loading || !overview ? (
        <Grid cols={12} gap="md">
          {[1, 2, 3, 4].map((i) => (
            <GridItem key={i} colSpan={12} smColSpan={6} lgColSpan={3}>
              <Skeleton className="h-32 w-full rounded-brand" />
            </GridItem>
          ))}
        </Grid>
      ) : (
        <>
          <Grid cols={12} gap="md">
            <GridItem colSpan={12} smColSpan={6} lgColSpan={3}>
              <KpiCard
                title={isAr ? 'إجمالي السيولة المتاحة' : 'Total Liquidity'}
                value={
                  <FinancialAmount
                    amount={overview.total_liquidity}
                    currency={currency}
                    locale={locale}
                  />
                }
                icon={<Wallet className="h-5 w-5" />}
                subtitle={isAr ? 'إجمالي الخزائن والبنوك ومدى' : 'Cash, Banks & Mada'}
              />
            </GridItem>

            <GridItem colSpan={12} smColSpan={6} lgColSpan={3}>
              <KpiCard
                title={isAr ? 'معدل الحرق الشهري (Burn Rate)' : 'Monthly Burn Rate'}
                value={
                  <FinancialAmount
                    amount={overview.burn_rate}
                    currency={currency}
                    locale={locale}
                  />
                }
                icon={<Flame className="h-5 w-5" />}
                subtitle={isAr ? 'متوسط المصروفات التشغيلية (3 أشهر)' : '3-month avg operating expenses'}
              />
            </GridItem>

            <GridItem colSpan={12} smColSpan={6} lgColSpan={3}>
              <KpiCard
                title={isAr ? 'عمر السيولة (Runway)' : 'Cash Runway'}
                value={
                  overview.runway_months !== null ? (
                    <span className="tabular-nums">
                      {overview.runway_months} {isAr ? 'شهر' : 'mos'}
                    </span>
                  ) : (
                    <span>{isAr ? 'مستقر ∞' : 'Sustainable ∞'}</span>
                  )
                }
                icon={<Hourglass className="h-5 w-5" />}
                subtitle={
                  isAr
                    ? `مصروفات هذا الشهر: ${overview.month_expense}`
                    : `This month expenses: ${overview.month_expense}`
                }
              />
            </GridItem>

            <GridItem colSpan={12} smColSpan={6} lgColSpan={3}>
              <KpiCard
                title={isAr ? 'صافي جاري الشركاء' : 'Partners Current Net'}
                value={
                  <FinancialAmount
                    amount={overview.partners_net_balance}
                    currency={currency}
                    locale={locale}
                    highlightSign
                  />
                }
                icon={<Handshake className="h-5 w-5" />}
                subtitle={
                  Number(overview.partners_net_balance) > 0
                    ? isAr
                      ? 'دائن للشركاء (التزام على الشركة)'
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
            </GridItem>
          </Grid>

          <Grid cols={12} gap="md">
            {/* Treasury Balances */}
            <GridItem colSpan={12} lgColSpan={7}>
              <SectionCard
                title={isAr ? 'أرصدة الخزائن والبنوك' : 'Treasury & Bank Balances'}
                description={
                  isAr
                    ? 'الأرصدة الفعلية المحسوبة من قيود دفتر الأستاذ المرحّلة بدقة 4 خانات عشرية'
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
                        className="flex flex-col justify-between gap-2 rounded-brand border border-edge-subtle bg-surface-muted/40 p-3.5 text-start"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-ink-primary">
                              {isAr ? t.name_ar : t.name_en}
                            </p>
                            <p className="text-xs text-ink-muted">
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
                          <FinancialAmount amount={t.balance} currency={asGccCurrency(t.currency)} locale={locale} />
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

                  <div className="mt-2 flex items-center justify-between rounded-brand border border-edge-subtle bg-surface-muted/40 px-3 py-2 text-xs">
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
