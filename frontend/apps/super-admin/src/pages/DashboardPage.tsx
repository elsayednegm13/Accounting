import * as React from 'react';
import { Building2, CheckCircle2, LifeBuoy, RefreshCw, TrendingUp } from 'lucide-react';
import type { GccCurrency } from '@accounting/shared';
import {
  Badge,
  Button,
  DataTable,
  FinancialAmount,
  Grid,
  GridItem,
  KpiCard,
  notify,
  PageHeader,
  SectionCard,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import {
  superAdminApi,
  type DashboardResponse,
  type SupportTicketRecord,
  type TenantRecord,
} from '../lib/api';

export function DashboardPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const locale = isAr ? 'ar-SA' : 'en-US';

  const [data, setData] = React.useState<DashboardResponse | null>(null);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const res = await superAdminApi.dashboard();
      setData(res);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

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
          {row.status}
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
      cell: (row) => <Badge variant={row.source === 'website' ? 'info' : 'brand'}>{row.source}</Badge>,
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (row) => <Badge variant="outline">{row.status}</Badge>,
    },
  ];

  const m = data?.metrics;

  return (
    <div>
      <PageHeader
        title={isAr ? 'لوحة مؤشرات المنصة' : 'Platform Overview'}
        subtitle={
          isAr
            ? 'ملخص الشركات المشتركة، الإيرادات الشهرية المتكررة (MRR)، وتذاكر الدعم الفني.'
            : 'Live overview of subscribed tenants, estimated MRR, and open support tickets.'
        }
        actions={
          <Button variant="outline" size="sm" onClick={() => void load()} loading={loading}>
            <RefreshCw className="h-3.5 w-3.5" />
            {isAr ? 'تحديث' : 'Refresh'}
          </Button>
        }
      />

      <Grid cols={12} gap="lg">
        <GridItem colSpan={12} smColSpan={6} lgColSpan={3}>
          <KpiCard
            title={isAr ? 'إجمالي الشركات' : 'Total Tenants'}
            value={m?.total_tenants ?? 0}
            subtitle={isAr ? `${m?.plans_active ?? 0} باقات نشطة` : `${m?.plans_active ?? 0} active plans`}
            icon={<Building2 className="h-4 w-4" />}
          />
        </GridItem>

        <GridItem colSpan={12} smColSpan={6} lgColSpan={3}>
          <KpiCard
            title={isAr ? 'النشطة / التجريبية' : 'Active / Trial'}
            value={`${m?.active_tenants ?? 0} / ${m?.trial_tenants ?? 0}`}
            subtitle={isAr ? `${m?.suspended_tenants ?? 0} موقوفة` : `${m?.suspended_tenants ?? 0} suspended`}
            icon={<CheckCircle2 className="h-4 w-4" />}
          />
        </GridItem>

        <GridItem colSpan={12} smColSpan={6} lgColSpan={3}>
          <KpiCard
            title={isAr ? 'التذاكر المفتوحة' : 'Open Tickets'}
            value={m?.open_tickets ?? 0}
            subtitle={isAr ? 'الموقع + الشركات' : 'Website + Tenants'}
            icon={<LifeBuoy className="h-4 w-4" />}
          />
        </GridItem>

        <GridItem colSpan={12} smColSpan={6} lgColSpan={3}>
          <KpiCard
            title={isAr ? 'الإيراد الشهري المتوقع (MRR)' : 'Estimated MRR'}
            value={
              <FinancialAmount
                amount={m?.mrr ?? '0'}
                currency={(m?.mrr_currency as GccCurrency) ?? 'SAR'}
                locale={locale}
              />
            }
            subtitle={isAr ? 'من الشركات النشطة' : 'Active subscriptions'}
            icon={<TrendingUp className="h-4 w-4" />}
          />
        </GridItem>

        <GridItem colSpan={12} lgColSpan={6}>
          <SectionCard title={isAr ? 'أحدث الشركات المسجلة' : 'Recent Tenants'}>
            <DataTable
              columns={tenantColumns}
              data={data?.recent_tenants ?? []}
              getRowKey={(r) => r.id}
              searchable={false}
              loading={loading}
              emptyTitle={isAr ? 'لا توجد شركات بعد' : 'No tenants yet'}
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
