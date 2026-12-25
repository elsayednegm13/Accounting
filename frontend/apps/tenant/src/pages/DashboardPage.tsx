import * as React from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  Building2,
  HardDrive,
  LifeBuoy,
  MessageSquare,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  Badge,
  Button,
  Grid,
  GridItem,
  KpiCard,
  PageHeader,
  SectionCard,
  useAccountingUi,
} from '@accounting/ui';
import { useTenantAuth } from '../context/TenantAuthContext';

function QuotaBar({ used, max }: { used: number; max: number }): React.JSX.Element {
  const pct = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
  return (
    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-surface-muted">
      <div
        className="h-full rounded-full bg-brand-primary transition-all"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function DashboardPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const { bootstrap, notifications, unreadCount, hasPermission, hasFeature } = useTenantAuth();
  const isAr = direction === 'rtl';

  if (!bootstrap) {
    return <div />;
  }

  const { tenant, quotas, user } = bootstrap;
  const usedMb = Number(quotas.usage.storage_mb || 0);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={isAr ? `مرحباً، ${user.name}` : `Welcome, ${user.name}`}
        subtitle={
          isAr
            ? `المركز الرئيسي لشركة ${tenant.name} — حالة الاشتراك والحدود التشغيلية`
            : `${tenant.name} workspace hub — subscription status and operational quotas`
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={tenant.status === 'active' ? 'success' : tenant.status === 'readonly' ? 'warning' : 'info'}>
              {tenant.status.toUpperCase()}
            </Badge>
            {tenant.plan && (
              <Badge variant="default">
                {isAr ? tenant.plan.name_ar : tenant.plan.name_en}
              </Badge>
            )}
          </div>
        }
      />

      <Grid cols={12} gap="md">
        <GridItem colSpan={12} smColSpan={6} lgColSpan={3}>
          <KpiCard
            title={isAr ? 'الموظفون النشطون' : 'Team Members'}
            value={`${quotas.usage.users} / ${quotas.limits.max_users}`}
            icon={<Users className="h-5 w-5" />}
            subtitle={isAr ? 'استهلاك مقاعد الباقة' : 'Plan seat usage'}
          />
          <QuotaBar used={quotas.usage.users} max={quotas.limits.max_users} />
        </GridItem>

        <GridItem colSpan={12} smColSpan={6} lgColSpan={3}>
          <KpiCard
            title={isAr ? 'الفروع' : 'Branches'}
            value={`${quotas.usage.branches} / ${quotas.limits.max_branches}`}
            icon={<Building2 className="h-5 w-5" />}
            subtitle={isAr ? 'حد الفروع المسموح' : 'Branch quota'}
          />
          <QuotaBar used={quotas.usage.branches} max={quotas.limits.max_branches} />
        </GridItem>

        <GridItem colSpan={12} smColSpan={6} lgColSpan={3}>
          <KpiCard
            title={isAr ? 'مساحة الملفات (MB)' : 'Private Storage (MB)'}
            value={`${quotas.usage.storage_mb} / ${quotas.limits.max_storage_mb}`}
            icon={<HardDrive className="h-5 w-5" />}
            subtitle={isAr ? 'مخزن معزول وموقّع' : 'Isolated signed vault'}
          />
          <QuotaBar used={usedMb} max={quotas.limits.max_storage_mb} />
        </GridItem>

        <GridItem colSpan={12} smColSpan={6} lgColSpan={3}>
          <KpiCard
            title={isAr ? 'إشعارات غير مقروءة' : 'Unread Notifications'}
            value={String(unreadCount)}
            icon={<Bell className="h-5 w-5" />}
            subtitle={isAr ? 'تنبيهات الشات والفريق' : 'Chat & team activity'}
          />
        </GridItem>
      </Grid>

      <Grid cols={12} gap="md">
        <GridItem colSpan={12} lgColSpan={7}>
          <SectionCard
            title={isAr ? 'اختصارات سريعة' : 'Quick Actions'}
            description={
              isAr
                ? 'الوحدات المتاحة لك بناءً على صلاحياتك وميزات باقة الشركة'
                : 'Available modules filtered by your RBAC permissions and plan features'
            }
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {hasPermission('company.settings.view') && (
                <Link
                  to="/settings"
                  className="flex items-center gap-3 rounded-brand border border-edge-subtle p-3.5 transition-colors hover:border-brand-primary hover:bg-brand-primary-soft/40"
                >
                  <Settings className="h-5 w-5 text-brand-primary shrink-0" />
                  <div className="min-w-0 text-start">
                    <p className="text-sm font-semibold text-ink-primary">
                      {isAr ? 'هوية الشركة وإعدادات ZATCA' : 'Company Branding & Tax'}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      {isAr ? 'الشعار، الألوان، الرقم الضريبي' : 'Logo, WCAG colors, VAT & CR'}
                    </p>
                  </div>
                </Link>
              )}

              {hasPermission('branches.view') && (
                <Link
                  to="/branches"
                  className="flex items-center gap-3 rounded-brand border border-edge-subtle p-3.5 transition-colors hover:border-brand-primary hover:bg-brand-primary-soft/40"
                >
                  <Building2 className="h-5 w-5 text-brand-primary shrink-0" />
                  <div className="min-w-0 text-start">
                    <p className="text-sm font-semibold text-ink-primary">
                      {isAr ? 'إدارة الفروع' : 'Manage Branches'}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      {isAr ? 'الفروع وسجل الملاحظات Chatter' : 'Branches & Odoo Chatter log'}
                    </p>
                  </div>
                </Link>
              )}

              {hasPermission('users.view') && (
                <Link
                  to="/team"
                  className="flex items-center gap-3 rounded-brand border border-edge-subtle p-3.5 transition-colors hover:border-brand-primary hover:bg-brand-primary-soft/40"
                >
                  <ShieldCheck className="h-5 w-5 text-brand-primary shrink-0" />
                  <div className="min-w-0 text-start">
                    <p className="text-sm font-semibold text-ink-primary">
                      {isAr ? 'الموظفون والأدوار (RBAC)' : 'Team & RBAC Roles'}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      {isAr ? 'دعوة الموظفين ومصفوفة الصلاحيات' : 'Invite staff & permissions matrix'}
                    </p>
                  </div>
                </Link>
              )}

              {hasFeature('internal_chat') && hasPermission('chat.access') && (
                <Link
                  to="/chat"
                  className="flex items-center gap-3 rounded-brand border border-edge-subtle p-3.5 transition-colors hover:border-brand-primary hover:bg-brand-primary-soft/40"
                >
                  <MessageSquare className="h-5 w-5 text-brand-primary shrink-0" />
                  <div className="min-w-0 text-start">
                    <p className="text-sm font-semibold text-ink-primary">
                      {isAr ? 'التواصل الداخلي اللحظي' : 'Real-Time Internal Chat'}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      {isAr ? 'غرف معزولة، ردود بالتمرير، تفاعلات' : 'Reverb chat, swipe-reply & files'}
                    </p>
                  </div>
                </Link>
              )}

              <Link
                to="/support"
                className="flex items-center gap-3 rounded-brand border border-edge-subtle p-3.5 transition-colors hover:border-brand-primary hover:bg-brand-primary-soft/40"
              >
                <LifeBuoy className="h-5 w-5 text-brand-primary shrink-0" />
                <div className="min-w-0 text-start">
                  <p className="text-sm font-semibold text-ink-primary">
                    {isAr ? 'تذاكر الدعم الفني' : 'Support Tickets'}
                  </p>
                  <p className="text-xs text-ink-secondary">
                    {isAr ? 'فتح تذكرة ومتابعة الردود' : 'Open tickets & team Chatter'}
                  </p>
                </div>
              </Link>
            </div>
          </SectionCard>
        </GridItem>

        <GridItem colSpan={12} lgColSpan={5}>
          <SectionCard
            title={isAr ? 'آخر الإشعارات' : 'Recent Notifications'}
            headerAction={
              <Button variant="ghost" size="sm" asChild>
                <Link to="/chat">{isAr ? 'عرض الشات' : 'Open Chat'}</Link>
              </Button>
            }
          >
            {notifications.length === 0 ? (
              <p className="py-6 text-center text-sm text-ink-muted">
                {isAr ? 'لا توجد إشعارات حديثة.' : 'No recent notifications.'}
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-edge-subtle">
                {notifications.slice(0, 6).map((n) => (
                  <li key={n.id} className="py-2.5 text-start">
                    <p className="text-sm font-medium text-ink-primary">
                      {isAr ? n.title_ar : n.title_en}
                    </p>
                    {(n.body_ar || n.body_en) && (
                      <p className="mt-0.5 text-xs text-ink-secondary">
                        {isAr ? n.body_ar : n.body_en}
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
