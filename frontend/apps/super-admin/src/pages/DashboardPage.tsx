import * as React from 'react';
import {
  Building2,
  CheckCircle2,
  Inbox,
  Landmark,
  LifeBuoy,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import {
  Badge,
  Button,
  DataTable,
  FinancialAmount,
  Grid,
  GridItem,
  KpiCard,
  notify,
  SectionCard,
  StaggerGrid,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import { FinancialAreaChart, FinancialDonutChart } from '@accounting/ui/charts';
import {
  asGccCurrency,
  superAdminApi,
  type DashboardResponse,
  type SupportTicketRecord,
  type TenantRecord,
} from '../lib/api';

function translateTenantStatus(status: string, isAr: boolean): string {
  const map: Record<string, [string, string]> = {
    active: ['نشطة', 'Active'],
    trial: ['فترة تجريبية', 'Trial'],
    grace: ['فترة سماح', 'Grace Period'],
    readonly: ['قراءة فقط', 'Read Only'],
    suspended: ['موقوفة', 'Suspended'],
  };
  return (map[status] ?? [status, status])[isAr ? 0 : 1];
}

function translateTicketStatus(status: string, isAr: boolean): string {
  const map: Record<string, [string, string]> = {
    open: ['مفتوحة', 'Open'],
    in_progress: ['قيد المعالجة', 'In Progress'],
    waiting_customer: ['بانتظار العميل', 'Waiting Customer'],
    resolved: ['محلولة', 'Resolved'],
    closed: ['مغلقة', 'Closed'],
  };
  return (map[status] ?? [status, status])[isAr ? 0 : 1];
}

export function DashboardPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const isArRef = React.useRef(isAr);
  isArRef.current = isAr;
  const locale = isAr ? 'ar-SA' : 'en-US';

  const [data, setData] = React.useState<DashboardResponse | null>(null);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const res = await superAdminApi.dashboard();
      setData(res);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isArRef.current ? 'تعذر تحميل لوحة المؤشرات' : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const statusDonutData = React.useMemo(() => {
    const map = data?.tenants_by_status ?? {};
    return [
      { name: isAr ? 'شركات نشطة' : 'Active', value: Number(map.active ?? 0), color: '#10b981' },
      { name: isAr ? 'فترة تجريبية' : 'Trial', value: Number(map.trial ?? 0), color: '#0284c7' },
      { name: isAr ? 'موقوفة' : 'Suspended', value: Number(map.suspended ?? 0), color: '#ef4444' },
    ].filter((entry) => entry.value > 0);
  }, [data?.tenants_by_status, isAr]);

  const revenueTrendData = React.useMemo(() => {
    const trend = data?.monthly_revenue_trend ?? [];
    return trend.map((pt) => ({
      label: isAr ? pt.label_ar : pt.label_en,
      revenue: Number(pt.revenue || 0),
      new_tenants: pt.new_tenants,
    }));
  }, [data?.monthly_revenue_trend, isAr]);

  const tenantColumns: DataTableColumn<TenantRecord>[] = [
    { key: 'name', header: isAr ? 'الشركة' : 'Company', sortable: true },
    {
      key: 'slug',
      header: isAr ? 'النطاق الفرعي' : 'Subdomain',
      cell: (row) => <span className="font-mono text-xs text-ink-secondary">{row.slug}</span>,
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (row) => (
        <Badge
          dot
          variant={
            row.status === 'active'
              ? 'success'
              : row.status === 'trial'
                ? 'info'
                : row.status === 'suspended'
                  ? 'danger'
                  : 'warning'
          }
        >
          {translateTenantStatus(row.status, isAr)}
        </Badge>
      ),
    },
  ];

  const ticketColumns: DataTableColumn<SupportTicketRecord>[] = [
    {
      key: 'ticket_number',
      header: isAr ? 'رقم التذكرة' : 'Ticket #',
      cell: (row) => <span className="font-semibold tabular-nums">{row.ticket_number}</span>,
    },
    { key: 'subject', header: isAr ? 'الموضوع' : 'Subject' },
    {
      key: 'source',
      header: isAr ? 'المصدر' : 'Source',
      cell: (row) => (
        <Badge variant={row.source === 'website' ? 'info' : 'brand'}>
          {row.source === 'website'
            ? isAr
              ? 'الموقع العام'
              : 'Website'
            : isAr
              ? 'شركة مشتركة'
              : 'Company'}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (row) => <Badge variant="outline">{translateTicketStatus(row.status, isAr)}</Badge>,
    },
  ];

  const m = data?.metrics;

  return (
    <div className="space-y-6">
      {/* Executive Platform Command Banner */}
      <section
        style={{
          background: 'linear-gradient(135deg, #060D1A 0%, #0E2240 55%, #0F4B4A 100%)',
        }}
        className="relative overflow-hidden rounded-3xl border border-white/10 p-6 text-white shadow-xl shadow-slate-900/15 sm:p-7"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -end-16 h-60 w-60 rounded-full blur-3xl"
          style={{ background: 'rgba(14, 165, 233, 0.24)' }}
        />
        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5 text-start">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span>{isAr ? 'مركز القيادة التجارية والمالية' : 'Commercial & Financial Command'}</span>
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-[28px]">
              {isAr ? 'لوحة مؤشرات المنصة' : 'Platform Overview'}
            </h1>
            <p className="max-w-2xl text-sm text-slate-300">
              {isAr
                ? 'ملخص حي للشركات المشتركة، الإيرادات الشهرية المتكررة، التحصيل، وطلبات الدعم وعروض الأسعار.'
                : 'Live overview of subscribed companies, recurring revenue, collections, and support inquiries.'}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void load()}
            loading={loading}
            className="shrink-0 border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{isAr ? 'تحديث البيانات' : 'Refresh'}</span>
          </Button>
        </div>
      </section>

      <StaggerGrid className="grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title={isAr ? 'إجمالي الشركات' : 'Total Companies'}
          value={m?.total_tenants ?? 0}
          subtitle={isAr ? `${m?.plans_active ?? 0} باقات نشطة` : `${m?.plans_active ?? 0} active plans`}
          icon={<Building2 className="h-4 w-4" />}
          accentTone="brand"
        />

        <KpiCard
          title={isAr ? 'النشطة / التجريبية' : 'Active / Trial'}
          value={`${m?.active_tenants ?? 0} / ${m?.trial_tenants ?? 0}`}
          subtitle={isAr ? `${m?.suspended_tenants ?? 0} موقوفة` : `${m?.suspended_tenants ?? 0} suspended`}
          icon={<CheckCircle2 className="h-4 w-4" />}
          accentTone="emerald"
        />

        <KpiCard
          title={isAr ? 'الإيراد الشهري المتكرر' : 'Monthly Recurring Revenue'}
          value={
            <FinancialAmount
              amount={m?.mrr ?? '0'}
              currency={asGccCurrency(m?.mrr_currency)}
              locale={locale}
            />
          }
          subtitle={isAr ? 'من الاشتراكات النشطة' : 'From active subscriptions'}
          icon={<TrendingUp className="h-4 w-4" />}
          accentTone="sky"
        />

        <KpiCard
          title={isAr ? 'الإيرادات المحصّلة' : 'Collected Revenue'}
          value={
            <FinancialAmount
              amount={m?.collected_revenue ?? '0'}
              currency={asGccCurrency(m?.mrr_currency)}
              locale={locale}
            />
          }
          subtitle={
            isAr
              ? `${m?.pending_bank_transfers ?? 0} تحويلات بانتظار الاعتماد`
              : `${m?.pending_bank_transfers ?? 0} pending bank transfers`
          }
          icon={<Landmark className="h-4 w-4" />}
          accentTone="amber"
        />
      </StaggerGrid>

      <Grid cols={12} gap="lg">
        <GridItem colSpan={12} lgColSpan={8}>
          <SectionCard
            title={isAr ? 'نمو الإيرادات الشهرية المحصّلة' : 'Monthly Collected Revenue Growth'}
            description={
              isAr
                ? 'تطور الإيرادات المدفوعة من اشتراكات الشركات خلال آخر 6 أشهر'
                : 'Paid subscription revenue trend across the last 6 months'
            }
          >
            <FinancialAreaChart
              data={
                revenueTrendData.length > 0
                  ? revenueTrendData
                  : [{ label: isAr ? 'الشهر الحالي' : 'Current', revenue: Number(m?.collected_revenue ?? 0) }]
              }
              xKey="label"
              series={[
                {
                  dataKey: 'revenue',
                  label: isAr ? 'الإيرادات المحصّلة' : 'Collected Revenue',
                  color: 'var(--brand-primary)',
                },
              ]}
              currency={asGccCurrency(m?.mrr_currency)}
              locale={locale}
              height={240}
            />
          </SectionCard>
        </GridItem>

        <GridItem colSpan={12} lgColSpan={4}>
          <SectionCard
            title={isAr ? 'توزيع حالات الشركات' : 'Company Status Breakdown'}
            description={
              isAr
                ? 'نسب الشركات النشطة والتجريبية والموقوفة'
                : 'Share of active, trial, and suspended companies'
            }
          >
            <FinancialDonutChart
              data={statusDonutData.length > 0 ? statusDonutData : [{ name: isAr ? 'لا بيانات' : 'No Data', value: 1, color: '#cbd5e1' }]}
              height={240}
              formatAsCurrency={false}
              centerLabel={isAr ? 'إجمالي الشركات' : 'Total Companies'}
              centerValue={String(m?.total_tenants ?? 0)}
            />
          </SectionCard>
        </GridItem>

        <GridItem colSpan={12} lgColSpan={6}>
          <KpiCard
            title={isAr ? 'التذاكر المفتوحة' : 'Open Support Tickets'}
            value={m?.open_tickets ?? 0}
            subtitle={isAr ? 'الموقع العام + الشركات' : 'Website + Companies'}
            icon={<LifeBuoy className="h-4 w-4" />}
            accentTone="sky"
          />
        </GridItem>

        <GridItem colSpan={12} lgColSpan={6}>
          <KpiCard
            title={isAr ? 'طلبات تواصل وعروض أسعار جديدة' : 'New Inquiries & Quotes'}
            value={m?.new_leads_count ?? 0}
            subtitle={isAr ? 'بانتظار الرد أو التحويل لفاتورة' : 'Awaiting follow-up or conversion'}
            icon={<Inbox className="h-4 w-4" />}
            accentTone="brand"
          />
        </GridItem>

        <GridItem colSpan={12} lgColSpan={6}>
          <SectionCard title={isAr ? 'أحدث الشركات المسجلة' : 'Recent Companies'}>
            <DataTable
              columns={tenantColumns}
              data={data?.recent_tenants ?? []}
              getRowKey={(r) => r.id}
              searchable={false}
              loading={loading}
              emptyTitle={isAr ? 'لا توجد شركات بعد' : 'No companies yet'}
            />
          </SectionCard>
        </GridItem>

        <GridItem colSpan={12} lgColSpan={6}>
          <SectionCard title={isAr ? 'أحدث تذاكر الدعم' : 'Recent Support Tickets'}>
            <DataTable
              columns={ticketColumns}
              data={data?.recent_tickets ?? []}
              getRowKey={(r) => r.id}
              searchable={false}
              loading={loading}
              emptyTitle={isAr ? 'لا توجد تذاكر بعد' : 'No tickets yet'}
            />
          </SectionCard>
        </GridItem>
      </Grid>
    </div>
  );
}
