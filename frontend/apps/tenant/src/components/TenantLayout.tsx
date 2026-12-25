import * as React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  Calculator,
  CheckCheck,
  ContactRound,
  FileCheck2,
  FileSpreadsheet,
  FolderTree,
  Globe,
  Handshake,
  Landmark,
  LayoutDashboard,
  LayoutTemplate,
  LifeBuoy,
  LogOut,
  MessageSquare,
  MonitorSmartphone,
  Moon,
  Package,
  Receipt,
  ReceiptText,
  Scale,
  Settings,
  SlidersHorizontal,
  Sun,
  Users,
} from 'lucide-react';
import {
  AppShell,
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  cn,
  useAccountingUi,
} from '@accounting/ui';
import { useTenantAuth } from '../context/TenantAuthContext';

interface NavItemDef {
  to: string;
  labelAr: string;
  labelEn: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: string;
  anyPermission?: string[];
  feature?: string;
  anyFeature?: string[];
  accountantOnly?: boolean;
  end?: boolean;
}

const NAV_ITEMS: NavItemDef[] = [
  { to: '/', labelAr: 'لوحة التحكم', labelEn: 'Dashboard', icon: LayoutDashboard, end: true },
  {
    to: '/operations/invoices',
    labelAr: 'الفواتير الضريبية',
    labelEn: 'Tax Invoices',
    icon: ReceiptText,
    permission: 'operations.invoices.view',
  },
  {
    to: '/operations/quotes',
    labelAr: 'عروض الأسعار',
    labelEn: 'Sales Quotes',
    icon: FileCheck2,
    permission: 'operations.quotes.view',
  },
  {
    to: '/operations/expenses',
    labelAr: 'المصروفات والموردون',
    labelEn: 'Expenses & Bills',
    icon: Receipt,
    permission: 'operations.expenses.view',
  },
  {
    to: '/operations/payments',
    labelAr: 'سندات القبض والصرف',
    labelEn: 'Receipts & Payments',
    icon: ArrowLeftRight,
    permission: 'operations.payments.view',
  },
  {
    to: '/operations/contacts',
    labelAr: 'العملاء والموردون',
    labelEn: 'Contacts & Aging',
    icon: ContactRound,
    permission: 'operations.contacts.view',
  },
  {
    to: '/operations/items',
    labelAr: 'الأصناف والخدمات',
    labelEn: 'Items & Catalog',
    icon: Package,
    permission: 'operations.items.view',
  },
  {
    to: '/pos/setup',
    labelAr: 'الكاشير ونقاط البيع',
    labelEn: 'POS & KDS Setup',
    icon: MonitorSmartphone,
    anyFeature: ['pos_retail', 'pos_fnb'],
    permission: 'pos.access',
  },
  {
    to: '/accounting',
    labelAr: 'السيولة والمحاسبة',
    labelEn: 'Cash & Accounting',
    icon: Scale,
    feature: 'accounting_core',
    permission: 'accounting.view',
    end: true,
  },
  {
    to: '/accounting/treasury',
    labelAr: 'الخزائن والبنوك',
    labelEn: 'Treasury & Banks',
    icon: Landmark,
    feature: 'accounting_core',
    permission: 'accounting.view',
  },
  {
    to: '/accounting/partners',
    labelAr: 'جاري الشركاء',
    labelEn: 'Partners Current',
    icon: Handshake,
    feature: 'accounting_core',
    permission: 'accounting.view',
  },
  {
    to: '/accounting/coa',
    labelAr: 'شجرة الحسابات',
    labelEn: 'Chart of Accounts',
    icon: FolderTree,
    feature: 'accounting_core',
    permission: 'accounting.view',
    accountantOnly: true,
  },
  {
    to: '/accounting/journals',
    labelAr: 'القيود وميزان المراجعة',
    labelEn: 'Journals & Trial Balance',
    icon: BookOpen,
    feature: 'accounting_core',
    permission: 'accounting.view',
    accountantOnly: true,
  },
  {
    to: '/accounting/settings',
    labelAr: 'الضرائب وإقفال الفترات',
    labelEn: 'Taxes & Period Locks',
    icon: SlidersHorizontal,
    feature: 'accounting_core',
    permission: 'accounting.view',
    accountantOnly: true,
  },
  {
    to: '/reports',
    labelAr: 'التقارير والإقرار الضريبي',
    labelEn: 'Reports & ZATCA VAT',
    icon: BarChart3,
    permission: 'reports.view',
  },
  {
    to: '/settings/print-templates',
    labelAr: 'استوديو قوالب الطباعة',
    labelEn: 'Print Studio',
    icon: LayoutTemplate,
    feature: 'custom_print_templates',
    permission: 'print_templates.view',
  },
  {
    to: '/settings/excel',
    labelAr: 'الاستيراد والتصدير (Excel)',
    labelEn: 'Excel Import & Export',
    icon: FileSpreadsheet,
    feature: 'excel_io',
    anyPermission: ['excel.import', 'excel.export'],
  },
  {
    to: '/branches',
    labelAr: 'الفروع',
    labelEn: 'Branches',
    icon: Building2,
    permission: 'branches.view',
  },
  {
    to: '/team',
    labelAr: 'الموظفون والأدوار',
    labelEn: 'Team & Roles',
    icon: Users,
    permission: 'users.view',
  },
  {
    to: '/chat',
    labelAr: 'التواصل الداخلي',
    labelEn: 'Internal Chat',
    icon: MessageSquare,
    feature: 'internal_chat',
    permission: 'chat.access',
  },
  {
    to: '/support',
    labelAr: 'الدعم الفني',
    labelEn: 'Support Tickets',
    icon: LifeBuoy,
  },
  {
    to: '/settings',
    labelAr: 'الهوية والإعدادات',
    labelEn: 'Company & Branding',
    icon: Settings,
    permission: 'company.settings.view',
  },
];

export function TenantLayout(): React.JSX.Element {
  const navigate = useNavigate();
  const { direction, toggleDirection, resolvedTheme, setThemeMode } = useAccountingUi();
  const {
    bootstrap,
    logoObjectUrl,
    notifications,
    unreadCount,
    workspaceMode,
    setWorkspaceMode,
    hasPermission,
    hasFeature,
    isReadOnly,
    logout,
    markNotificationRead,
    markAllNotificationsRead,
  } = useTenantAuth();

  const isAr = direction === 'rtl';

  const visibleNavItems = React.useMemo(
    () =>
      NAV_ITEMS.filter((item) => {
        if (item.feature && !hasFeature(item.feature)) {
          return false;
        }
        if (item.anyFeature && !item.anyFeature.some((f) => hasFeature(f))) {
          return false;
        }
        if (item.permission && !hasPermission(item.permission)) {
          return false;
        }
        if (item.anyPermission && !item.anyPermission.some((p) => hasPermission(p))) {
          return false;
        }
        if (item.accountantOnly && workspaceMode !== 'accountant') {
          return false;
        }
        return true;
      }),
    [hasFeature, hasPermission, workspaceMode]
  );

  const handleLogout = async (): Promise<void> => {
    await logout();
    navigate('/login', { replace: true });
  };

  const tenantName = bootstrap?.tenant.name ?? 'Accounting';
  const tenantInitial = tenantName.trim().charAt(0).toUpperCase() || 'A';

  const sidebarHeader = (
    <div className="flex items-center gap-2.5">
      {logoObjectUrl ? (
        <img
          src={logoObjectUrl}
          alt={tenantName}
          className="h-8 w-8 rounded-brand object-cover border border-edge-subtle shrink-0"
        />
      ) : (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-brand bg-brand-primary text-sm font-bold text-brand-primary-foreground">
          {tenantInitial}
        </div>
      )}
      <div className="min-w-0 text-start">
        <p className="truncate text-sm font-bold text-ink-primary">{tenantName}</p>
        <p className="truncate text-[11px] text-ink-muted">{bootstrap?.tenant.slug}</p>
      </div>
    </div>
  );

  const sidebar = (
    <ul className="flex flex-col gap-1">
      {visibleNavItems.map((item) => {
        const Icon = item.icon;
        return (
          <li key={item.to}>
            <NavLink
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2.5 rounded-brand px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-brand-primary-soft text-brand-primary-soft-foreground'
                    : 'text-ink-secondary hover:bg-surface-muted hover:text-ink-primary'
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{isAr ? item.labelAr : item.labelEn}</span>
            </NavLink>
          </li>
        );
      })}
    </ul>
  );

  const sidebarFooter = (
    <div className="flex flex-col gap-1.5">
      <div className="rounded-brand bg-surface-muted/70 px-2.5 py-2 text-start">
        <p className="truncate text-xs font-semibold text-ink-primary">{bootstrap?.user.name}</p>
        <p className="truncate text-[11px] text-ink-muted">{bootstrap?.user.email}</p>
      </div>
      <Button variant="ghost" size="sm" onClick={handleLogout} className="w-full justify-start text-red-600 dark:text-red-400">
        <LogOut className="h-4 w-4" />
        <span>{isAr ? 'تسجيل الخروج' : 'Sign Out'}</span>
      </Button>
    </div>
  );

  const topbar = (
    <div className="flex w-full items-center justify-between gap-3">
      <div className="flex items-center gap-2 min-w-0">
        {bootstrap?.tenant.plan && (
          <Badge variant="info" className="hidden sm:inline-flex">
            {isAr ? bootstrap.tenant.plan.name_ar : bootstrap.tenant.plan.name_en}
          </Badge>
        )}
        {bootstrap?.tenant.status === 'trial' && (
          <Badge variant="warning">{isAr ? 'فترة تجريبية' : 'Trial'}</Badge>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {/* Dual Founder / Accountant Mode Switcher */}
        {hasFeature('accounting_core') && hasPermission('accounting.view') && (
          <div
            role="group"
            aria-label={isAr ? 'وضع العمل المحاسبي' : 'Accounting Workspace Mode'}
            className="inline-flex items-center rounded-brand border border-edge-subtle bg-surface-muted p-0.5 text-xs"
          >
            <button
              type="button"
              data-testid="mode-btn-founder"
              aria-pressed={workspaceMode === 'founder'}
              onClick={() => setWorkspaceMode('founder')}
              className={cn(
                'inline-flex items-center gap-1 rounded-[calc(var(--radius)-2px)] px-2.5 py-1 font-medium transition-colors cursor-pointer',
                workspaceMode === 'founder'
                  ? 'bg-brand-primary text-brand-primary-foreground shadow-xs'
                  : 'text-ink-secondary hover:text-ink-primary'
              )}
            >
              <Briefcase className="h-3.5 w-3.5" />
              <span>{isAr ? 'وضع المؤسس' : 'Founder'}</span>
            </button>
            <button
              type="button"
              data-testid="mode-btn-accountant"
              aria-pressed={workspaceMode === 'accountant'}
              onClick={() => setWorkspaceMode('accountant')}
              className={cn(
                'inline-flex items-center gap-1 rounded-[calc(var(--radius)-2px)] px-2.5 py-1 font-medium transition-colors cursor-pointer',
                workspaceMode === 'accountant'
                  ? 'bg-brand-primary text-brand-primary-foreground shadow-xs'
                  : 'text-ink-secondary hover:text-ink-primary'
              )}
            >
              <Calculator className="h-3.5 w-3.5" />
              <span>{isAr ? 'وضع المحاسب' : 'Accountant'}</span>
            </button>
          </div>
        )}

        {/* Notifications Bell Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="relative"
              aria-label={isAr ? 'الإشعارات' : 'Notifications'}
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span
                  data-testid="unread-notifications-badge"
                  className="absolute -top-0.5 -end-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white tabular-nums"
                >
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80 max-h-96 overflow-y-auto">
            <div className="flex items-center justify-between px-2 py-1.5">
              <DropdownMenuLabel className="p-0">
                {isAr ? 'الإشعارات' : 'Notifications'}
              </DropdownMenuLabel>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void markAllNotificationsRead()}
                  className="inline-flex items-center gap-1 text-xs font-medium text-brand-primary hover:underline cursor-pointer"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span>{isAr ? 'تعليم الكل كمقروء' : 'Mark all read'}</span>
                </button>
              )}
            </div>
            <DropdownMenuSeparator />
            {notifications.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-ink-muted">
                {isAr ? 'لا توجد إشعارات جديدة' : 'No notifications yet'}
              </div>
            ) : (
              notifications.slice(0, 10).map((item) => (
                <DropdownMenuItem
                  key={item.id}
                  onSelect={() => {
                    if (!item.read_at) {
                      void markNotificationRead(item.id);
                    }
                    if (item.action_url) {
                      navigate(item.action_url);
                    }
                  }}
                  className={cn(
                    'flex flex-col items-start gap-0.5 py-2 text-start',
                    !item.read_at && 'bg-brand-primary-soft/50'
                  )}
                >
                  <span className="text-xs font-semibold text-ink-primary">
                    {isAr ? item.title_ar : item.title_en}
                  </span>
                  {(item.body_ar || item.body_en) && (
                    <span className="line-clamp-2 text-[11px] text-ink-secondary">
                      {isAr ? item.body_ar : item.body_en}
                    </span>
                  )}
                </DropdownMenuItem>
              ))
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* RTL / LTR Switcher */}
        <Button
          variant="outline"
          size="sm"
          onClick={toggleDirection}
          aria-label={isAr ? 'تبديل اللغة إلى الإنجليزية' : 'Switch to Arabic'}
        >
          <Globe className="h-4 w-4" />
          <span>{isAr ? 'EN' : 'عربي'}</span>
        </Button>

        {/* Dark / Light Mode Toggle */}
        <Button
          variant="outline"
          size="sm"
          onClick={() => setThemeMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
          aria-label={isAr ? 'تبديل الوضع الليلي' : 'Toggle theme'}
        >
          {resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>
      </div>
    </div>
  );

  return (
    <AppShell
      sidebar={sidebar}
      sidebarHeader={sidebarHeader}
      sidebarFooter={sidebarFooter}
      topbar={topbar}
    >
      {isReadOnly && (
        <div
          role="alert"
          className="mb-4 flex items-center gap-2.5 rounded-brand border border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-sm text-ink-primary"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            {isAr
              ? 'حساب شركتك حالياً في وضع القراءة فقط (Read-Only). يمكنك استعراض البيانات دون إضافة أو تعديل.'
              : 'Your company workspace is currently in Read-Only mode. Viewing is enabled, but modifications are disabled.'}
          </span>
        </div>
      )}
      <Outlet />
    </AppShell>
  );
}
