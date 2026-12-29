import * as React from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Barcode,
  Bell,
  BookOpen,
  Boxes,
  Briefcase,
  Building2,
  Calculator,
  CheckCheck,
  ClipboardCheck,
  ContactRound,
  CreditCard,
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
  PackageCheck,
  Receipt,
  ReceiptText,
  RotateCcw,
  Scale,
  Settings,
  ShoppingBag,
  SlidersHorizontal,
  Sun,
  Tags,
  Truck,
  UserCircle2,
  Users,
} from 'lucide-react';
import { formatHumanDateTime, normalizeAppLocale, tBusiness } from '@accounting/shared';
import {
  AppShell,
  Badge,
  BrandMark,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  PageTransition,
  StyledSelect,
  cn,
  useAccountingUi,
  usePlatformBranding,
} from '@accounting/ui';
import { useTenantAuth } from '../context/TenantAuthContext';
import { API_BASE_URL } from '../lib/api';

type NavGroupId = 'overview' | 'operations' | 'purchasing' | 'inventory' | 'accounting' | 'tools' | 'organization';

interface NavItemDef {
  to: string;
  group: NavGroupId;
  labelAr: string;
  labelEn: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: string;
  anyPermission?: string[];
  feature?: string;
  anyFeature?: string[];
  allFeatures?: string[];
  accountantOnly?: boolean;
  end?: boolean;
}

const NAV_GROUPS: ReadonlyArray<{ id: NavGroupId; labelAr: string; labelEn: string }> = [
  { id: 'overview', labelAr: 'الرئيسية', labelEn: 'Overview' },
  { id: 'operations', labelAr: 'المبيعات والعمليات', labelEn: 'Sales & Operations' },
  { id: 'purchasing', labelAr: 'المشتريات والموردون', labelEn: 'Purchasing & Suppliers' },
  { id: 'inventory', labelAr: 'المخزون والمستودعات', labelEn: 'Inventory & Warehouses' },
  { id: 'accounting', labelAr: 'المالية والمحاسبة', labelEn: 'Finance & Accounting' },
  { id: 'tools', labelAr: 'التقارير والأدوات', labelEn: 'Reports & Tools' },
  { id: 'organization', labelAr: 'إدارة المنشأة', labelEn: 'Organization' },
];

const NAV_ITEMS: NavItemDef[] = [
  { to: '/', group: 'overview', labelAr: 'لوحة التحكم', labelEn: 'Dashboard', icon: LayoutDashboard, end: true },
  {
    to: '/operations/invoices',
    group: 'operations',
    labelAr: 'الفواتير الضريبية',
    labelEn: 'Tax Invoices',
    icon: ReceiptText,
    feature: 'invoicing_suite',
    permission: 'operations.invoices.view',
  },
  {
    to: '/operations/quotes',
    group: 'operations',
    labelAr: 'عروض الأسعار',
    labelEn: 'Sales Quotes',
    icon: FileCheck2,
    feature: 'invoicing_suite',
    permission: 'operations.quotes.view',
  },
  {
    to: '/purchasing/orders',
    group: 'purchasing',
    labelAr: 'أوامر الشراء',
    labelEn: 'Purchase Orders',
    icon: ShoppingBag,
    allFeatures: ['inventory', 'purchasing_suite'],
    permission: 'purchasing.view',
  },
  {
    to: '/purchasing/bills',
    group: 'purchasing',
    labelAr: 'فواتير المشتريات',
    labelEn: 'Purchase Bills',
    icon: PackageCheck,
    allFeatures: ['inventory', 'purchasing_suite'],
    permission: 'purchasing.view',
  },
  {
    to: '/purchasing/returns',
    group: 'purchasing',
    labelAr: 'مرتجعات المشتريات',
    labelEn: 'Purchase Returns',
    icon: RotateCcw,
    allFeatures: ['inventory', 'purchasing_suite'],
    permission: 'purchasing.view',
  },
  {
    to: '/operations/expenses',
    group: 'purchasing',
    labelAr: 'المصروفات التشغيلية',
    labelEn: 'Operating Expenses',
    icon: Receipt,
    feature: 'invoicing_suite',
    permission: 'operations.expenses.view',
  },
  {
    to: '/operations/payments',
    group: 'operations',
    labelAr: 'سندات القبض والصرف',
    labelEn: 'Receipts & Payments',
    icon: ArrowLeftRight,
    feature: 'invoicing_suite',
    permission: 'operations.payments.view',
  },
  {
    to: '/operations/contacts',
    group: 'operations',
    labelAr: 'العملاء والموردون',
    labelEn: 'Customers & Suppliers',
    icon: ContactRound,
    anyFeature: ['invoicing_suite', 'pos_retail', 'pos_fnb', 'inventory'],
    permission: 'operations.contacts.view',
  },
  {
    to: '/operations/items',
    group: 'operations',
    labelAr: 'الأصناف والخدمات',
    labelEn: 'Items & Services',
    icon: Package,
    anyFeature: ['invoicing_suite', 'pos_retail', 'pos_fnb', 'inventory'],
    permission: 'operations.items.view',
  },
  {
    to: '/pos/setup',
    group: 'operations',
    labelAr: 'الكاشير ونقاط البيع',
    labelEn: 'Point of Sale Setup',
    icon: MonitorSmartphone,
    anyFeature: ['pos_retail', 'pos_fnb'],
    permission: 'pos.access',
  },
  {
    to: '/inventory',
    group: 'inventory',
    labelAr: 'مركز المخزون والتنبيهات',
    labelEn: 'Inventory & Alerts Hub',
    icon: Boxes,
    feature: 'inventory',
    permission: 'inventory.view',
    end: true,
  },
  {
    to: '/inventory/transfers',
    group: 'inventory',
    labelAr: 'التحويلات بين الفروع',
    labelEn: 'Branch Transfers',
    icon: Truck,
    feature: 'inventory',
    permission: 'inventory.view',
  },
  {
    to: '/inventory/stocktakes',
    group: 'inventory',
    labelAr: 'الجرد المخزني',
    labelEn: 'Inventory Counts',
    icon: ClipboardCheck,
    feature: 'inventory',
    permission: 'inventory.view',
  },
  {
    to: '/inventory/barcodes',
    group: 'inventory',
    labelAr: 'ملصقات الباركود',
    labelEn: 'Barcode Labels',
    icon: Barcode,
    feature: 'inventory',
    permission: 'inventory.view',
  },
  {
    to: '/accounting',
    group: 'accounting',
    labelAr: 'السيولة والمحاسبة',
    labelEn: 'Cash & Accounting',
    icon: Scale,
    feature: 'accounting_suite',
    permission: 'accounting.view',
    end: true,
  },
  {
    to: '/accounting/treasury',
    group: 'accounting',
    labelAr: 'الخزائن والبنوك',
    labelEn: 'Treasury & Banks',
    icon: Landmark,
    feature: 'accounting_suite',
    permission: 'accounting.view',
  },
  {
    to: '/accounting/partners',
    group: 'accounting',
    labelAr: 'جاري الشركاء',
    labelEn: 'Partners Current',
    icon: Handshake,
    feature: 'accounting_suite',
    permission: 'accounting.view',
  },
  {
    to: '/accounting/cost-centers',
    group: 'accounting',
    labelAr: 'مراكز التكلفة',
    labelEn: 'Cost Centers',
    icon: Tags,
    feature: 'accounting_suite',
    permission: 'accounting.view',
  },
  {
    to: '/accounting/coa',
    group: 'accounting',
    labelAr: 'شجرة الحسابات',
    labelEn: 'Chart of Accounts',
    icon: FolderTree,
    feature: 'accounting_suite',
    permission: 'accounting.view',
    accountantOnly: true,
  },
  {
    to: '/accounting/journals',
    group: 'accounting',
    labelAr: 'القيود وميزان المراجعة',
    labelEn: 'Journals & Trial Balance',
    icon: BookOpen,
    feature: 'accounting_suite',
    permission: 'accounting.view',
    accountantOnly: true,
  },
  {
    to: '/accounting/settings',
    group: 'accounting',
    labelAr: 'الضرائب وإقفال الفترات',
    labelEn: 'Taxes & Period Locks',
    icon: SlidersHorizontal,
    feature: 'accounting_suite',
    permission: 'accounting.view',
    accountantOnly: true,
  },
  {
    to: '/reports',
    group: 'tools',
    labelAr: 'التقارير والإقرار الضريبي',
    labelEn: 'Financial Reports & Tax',
    icon: BarChart3,
    permission: 'reports.view',
  },
  {
    to: '/settings/print-templates',
    group: 'tools',
    labelAr: 'استوديو قوالب الطباعة',
    labelEn: 'Print Templates Studio',
    icon: LayoutTemplate,
    feature: 'custom_print_templates',
    permission: 'print_templates.view',
  },
  {
    to: '/settings/excel',
    group: 'tools',
    labelAr: 'استيراد وتصدير إكسل',
    labelEn: 'Excel Import & Export',
    icon: FileSpreadsheet,
    feature: 'excel_io',
    anyPermission: ['excel.import', 'excel.export'],
  },
  {
    to: '/branches',
    group: 'organization',
    labelAr: 'الفروع',
    labelEn: 'Branches',
    icon: Building2,
    permission: 'branches.view',
  },
  {
    to: '/team',
    group: 'organization',
    labelAr: 'الموظفون والأدوار',
    labelEn: 'Team & Permissions',
    icon: Users,
    permission: 'users.view',
  },
  {
    to: '/chat',
    group: 'organization',
    labelAr: 'التواصل الداخلي',
    labelEn: 'Internal Chat',
    icon: MessageSquare,
    anyFeature: ['internal_chat', 'chat'],
    permission: 'chat.access',
  },
  {
    to: '/support',
    group: 'organization',
    labelAr: 'الدعم الفني',
    labelEn: 'Support Tickets',
    icon: LifeBuoy,
  },
  {
    to: '/billing',
    group: 'organization',
    labelAr: 'الاشتراك والفواتير',
    labelEn: 'Subscription & Invoices',
    icon: CreditCard,
    permission: 'company.settings.view',
  },
  {
    to: '/settings',
    group: 'organization',
    labelAr: 'الهوية والإعدادات',
    labelEn: 'Company & Branding',
    icon: Settings,
    permission: 'company.settings.view',
  },
  {
    to: '/profile',
    group: 'organization',
    labelAr: 'الملف الشخصي والأمان',
    labelEn: 'Profile & Security',
    icon: UserCircle2,
  },
];

export function TenantLayout(): React.JSX.Element {
  const navigate = useNavigate();
  const location = useLocation();
  const { direction, toggleDirection, resolvedTheme, setThemeMode } = useAccountingUi();
  const {
    bootstrap,
    logoObjectUrl,
    avatarObjectUrl,
    notifications,
    unreadCount,
    workspaceMode,
    setWorkspaceMode,
    allowedBranches,
    activeBranchId,
    lockedBranchId,
    isBranchRestricted,
    setActiveBranchId,
    isPosOnly,
    isBillingOnly,
    unpaidInvoiceId,
    hasPermission,
    hasFeature,
    isReadOnly,
    logout,
    markNotificationRead,
    markAllNotificationsRead,
  } = useTenantAuth();

  const isAr = direction === 'rtl';
  const appLocale = normalizeAppLocale(direction);
  const { branding: platformBranding } = usePlatformBranding({
    apiBaseUrl: API_BASE_URL,
  });

  const visibleNavItems = React.useMemo(
    () =>
      NAV_ITEMS.filter((item) => {
        if (isBillingOnly) {
          return item.to === '/billing';
        }
        if (item.feature && !hasFeature(item.feature)) {
          return false;
        }
        if (item.anyFeature && !item.anyFeature.some((f) => hasFeature(f))) {
          return false;
        }
        if (item.allFeatures && !item.allFeatures.every((f) => hasFeature(f))) {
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
    [hasFeature, hasPermission, isBillingOnly, workspaceMode]
  );

  const groupedNav = React.useMemo(
    () =>
      NAV_GROUPS.map((group) => ({
        ...group,
        items: visibleNavItems.filter((item) => item.group === group.id),
      })).filter((g) => g.items.length > 0),
    [visibleNavItems]
  );

  const handleLogout = async (): Promise<void> => {
    await logout();
    navigate('/login', { replace: true });
  };

  const tenantSettings = (bootstrap?.tenant.settings ?? {}) as Record<string, unknown>;
  const rawName = bootstrap?.tenant.name ?? '';
  const splitParts = rawName.includes('|') ? rawName.split('|').map((s) => s.trim()) : null;
  const tenantName = isAr
    ? (typeof tenantSettings.name_ar === 'string' && tenantSettings.name_ar.trim()) ||
      splitParts?.[0] ||
      rawName ||
      'مساحة الشركة'
    : (typeof tenantSettings.name_en === 'string' && tenantSettings.name_en.trim()) ||
      splitParts?.[1] ||
      rawName ||
      'Company Workspace';
  const userInitial = (bootstrap?.user.name ?? 'U').trim().charAt(0).toUpperCase();

  const sidebarHeader = (
    <div className="flex items-center gap-3">
      <BrandMark logoUrl={logoObjectUrl} name={tenantName} size="md" />
      <div className="min-w-0 text-start">
        <p className="truncate text-sm font-bold tracking-tight text-white">{tenantName}</p>
        <p className="truncate font-mono text-[11px] text-slate-400" dir="ltr">
          {bootstrap?.tenant.slug}
        </p>
      </div>
    </div>
  );

  const renderSidebar = ({ isCollapsed }: { isCollapsed: boolean }): React.ReactNode => (
    <div className={cn('flex flex-col', isCollapsed ? 'gap-3' : 'gap-5')}>
      {groupedNav.map((group) => (
        <div key={group.id} className="flex flex-col gap-1">
          {!isCollapsed ? (
            <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 text-start">
              {isAr ? group.labelAr : group.labelEn}
            </p>
          ) : (
            <div className="mx-auto my-1 h-px w-6 bg-white/10" aria-hidden="true" />
          )}
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const label = isAr ? item.labelAr : item.labelEn;
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    title={isCollapsed ? label : undefined}
                    aria-label={label}
                    className={({ isActive }) =>
                      cn(
                        'relative flex items-center rounded-xl py-2 text-[13px] font-medium transition-all duration-150',
                        isCollapsed ? 'justify-center px-2' : 'gap-2.5 px-3',
                        isActive
                          ? 'bg-emerald-500/15 text-emerald-300 font-semibold ring-1 ring-emerald-400/25 shadow-sm'
                          : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && !isCollapsed && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-1.5 start-0 w-1 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]"
                          />
                        )}
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0 transition-colors',
                            isActive ? 'text-emerald-300' : 'text-slate-400'
                          )}
                        />
                        {!isCollapsed && <span className="truncate">{label}</span>}
                      </>
                    )}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );

  const renderSidebarFooter = ({ isCollapsed }: { isCollapsed: boolean }): React.ReactNode => (
    <div className="flex flex-col gap-2">
      {!isBillingOnly && (
        <button
          type="button"
          onClick={() => navigate('/profile')}
          title={isCollapsed ? bootstrap?.user.name ?? '' : undefined}
          aria-label={isAr ? 'الملف الشخصي' : 'Profile'}
          className={cn(
            'flex items-center rounded-xl border border-white/[0.08] bg-white/[0.04] transition-colors hover:bg-white/[0.09] cursor-pointer',
            isCollapsed ? 'justify-center p-1.5' : 'gap-2.5 px-2.5 py-2 text-start'
          )}
        >
          {avatarObjectUrl ? (
            <img
              src={avatarObjectUrl}
              alt={bootstrap?.user.name ?? ''}
              className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-white/20"
            />
          ) : (
            <div
              style={{ background: 'linear-gradient(135deg, var(--brand-primary, #0F766E), var(--brand-secondary, #0284C7))' }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow-sm"
            >
              {userInitial}
            </div>
          )}
          {!isCollapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white">{bootstrap?.user.name}</p>
              <p className="truncate text-[11px] text-slate-400" dir="ltr">
                {bootstrap?.user.email}
              </p>
            </div>
          )}
        </button>
      )}
      <button
        type="button"
        onClick={handleLogout}
        title={isCollapsed ? (isAr ? 'تسجيل الخروج' : 'Sign Out') : undefined}
        aria-label={isAr ? 'تسجيل الخروج' : 'Sign Out'}
        className={cn(
          'inline-flex h-8 w-full items-center rounded-lg text-xs font-medium text-rose-300 transition-colors hover:bg-rose-500/15 hover:text-rose-200 cursor-pointer',
          isCollapsed ? 'justify-center px-0' : 'justify-start gap-2 px-2.5'
        )}
      >
        <LogOut className="h-3.5 w-3.5 shrink-0" />
        {!isCollapsed && <span>{isAr ? 'تسجيل الخروج' : 'Sign Out'}</span>}
      </button>
      {!isCollapsed && (
        <div
          data-testid="tenant-sidebar-powered-by"
          className="px-2 pt-1 text-center text-[10px] text-slate-500"
        >
          {isAr
            ? `مدعوم من ${platformBranding.name_ar}`
            : `Powered by ${platformBranding.name_en}`}
        </div>
      )}
    </div>
  );

  const singleBranch = lockedBranchId ? allowedBranches[0] ?? null : null;

  const topbar = (
    <div className="flex w-full items-center justify-between gap-3">
      <div className="flex items-center gap-2 min-w-0">
        {bootstrap?.tenant.plan && (
          <Badge variant="brand" dot className="hidden sm:inline-flex">
            {isAr ? bootstrap.tenant.plan.name_ar : bootstrap.tenant.plan.name_en}
          </Badge>
        )}
        {bootstrap?.tenant.status === 'trial' && (
          <Badge variant="warning" dot>
            {isAr ? 'فترة تجريبية' : 'Trial'}
          </Badge>
        )}
        {isBillingOnly && (
          <Badge variant="danger" dot>
            {isAr ? 'بانتظار سداد الفاتورة' : 'Pending Payment'}
          </Badge>
        )}

        {/* Active Branch Switcher (hidden during suspended billing recovery) */}
        {!isBillingOnly && singleBranch ? (
          <div
            data-testid="locked-branch-badge"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-slate-50/90 px-3 py-1.5 text-xs font-semibold text-ink-primary dark:border-slate-700 dark:bg-slate-800/80"
          >
            <Building2 className="h-3.5 w-3.5 shrink-0 text-brand-primary" />
            <span className="truncate max-w-[160px]">
              {isAr ? singleBranch.name_ar : singleBranch.name_en}
            </span>
          </div>
        ) : !isBillingOnly && allowedBranches.length > 1 ? (
          <div className="flex items-center gap-1.5">
            <Building2 className="hidden sm:block h-4 w-4 shrink-0 text-brand-primary" />
            <StyledSelect
              size="sm"
              data-testid="topbar-branch-switcher"
              wrapperClassName="w-40 sm:w-48"
              value={activeBranchId}
              onChange={(e) => setActiveBranchId(e.target.value)}
              aria-label={isAr ? 'الفرع النشط' : 'Active Branch'}
            >
              <option value="all">
                {isBranchRestricted
                  ? isAr
                    ? 'كل فروعي المسموحة'
                    : 'All Allowed Branches'
                  : isAr
                    ? 'كل الفروع'
                    : 'All Branches'}
              </option>
              {allowedBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {isAr ? b.name_ar : b.name_en}
                </option>
              ))}
            </StyledSelect>
          </div>
        ) : null}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {/* Dual Founder / Accountant Mode Switcher (hidden in POS-only & suspended billing recovery) */}
        {!isBillingOnly && !isPosOnly && hasFeature('accounting_suite') && hasPermission('accounting.view') && (
          <div
            role="group"
            aria-label={isAr ? 'وضع العمل المحاسبي' : 'Accounting Workspace Mode'}
            className="inline-flex items-center rounded-xl border border-edge-subtle bg-surface-muted/80 p-1 text-xs"
          >
            <button
              type="button"
              data-testid="mode-btn-founder"
              aria-pressed={workspaceMode === 'founder'}
              onClick={() => setWorkspaceMode('founder')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold transition-all cursor-pointer',
                workspaceMode === 'founder'
                  ? 'bg-brand-primary text-brand-primary-foreground shadow-xs'
                  : 'text-ink-secondary hover:text-ink-primary'
              )}
            >
              <Briefcase className="h-3.5 w-3.5" />
              <span>{tBusiness('founderMode', appLocale)}</span>
            </button>
            <button
              type="button"
              data-testid="mode-btn-accountant"
              aria-pressed={workspaceMode === 'accountant'}
              onClick={() => setWorkspaceMode('accountant')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold transition-all cursor-pointer',
                workspaceMode === 'accountant'
                  ? 'bg-brand-primary text-brand-primary-foreground shadow-xs'
                  : 'text-ink-secondary hover:text-ink-primary'
              )}
            >
              <Calculator className="h-3.5 w-3.5" />
              <span>{tBusiness('accountantMode', appLocale)}</span>
            </button>
          </div>
        )}

        {/* Notifications Bell Dropdown (hidden during suspended billing recovery) */}
        {!isBillingOnly && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="relative"
              aria-label={isAr ? 'الإشعارات' : 'Notifications'}
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span
                  data-testid="unread-notifications-badge"
                  className="absolute -top-1 -end-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white tabular-nums shadow-xs"
                >
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80 max-h-96 overflow-y-auto">
            <div className="flex items-center justify-between px-2.5 py-2">
              <DropdownMenuLabel className="p-0">
                {isAr ? 'الإشعارات والتنبيهات' : 'Notifications'}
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
              <div className="px-3 py-8 text-center text-xs text-ink-muted">
                {isAr ? 'لا توجد إشعارات جديدة حالياً' : 'No notifications yet'}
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
                    'flex flex-col items-start gap-1 py-2.5 text-start',
                    !item.read_at && 'bg-brand-primary-soft/45'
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
                  {item.created_at && (
                    <span className="text-[10px] text-ink-muted tabular-nums">
                      {formatHumanDateTime(item.created_at, appLocale)}
                    </span>
                  )}
                </DropdownMenuItem>
              ))
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        )}

        {/* Profile Quick Shortcut (hidden during suspended billing recovery) */}
        {!isBillingOnly && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate('/profile')}
            aria-label={isAr ? 'الملف الشخصي' : 'Profile'}
          >
            {avatarObjectUrl ? (
              <img src={avatarObjectUrl} alt={bootstrap?.user.name ?? ''} className="h-5 w-5 rounded-full object-cover" />
            ) : (
              <UserCircle2 className="h-4 w-4" />
            )}
            <span className="hidden md:inline">{isAr ? 'حسابي' : 'Profile'}</span>
          </Button>
        )}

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
      sidebar={renderSidebar}
      sidebarHeader={sidebarHeader}
      sidebarFooter={renderSidebarFooter}
      topbar={topbar}
    >
      {isBillingOnly && (
        <div
          role="alert"
          data-testid="suspended-billing-banner"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/35 bg-rose-50/90 px-4 py-3.5 text-sm text-ink-primary shadow-xs dark:bg-rose-950/35"
        >
          <div className="flex items-start gap-3 text-start">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
            <div className="space-y-0.5">
              <p className="font-bold text-rose-950 dark:text-rose-200">
                {isAr
                  ? 'حساب منشأتك معلّق مؤقتاً لحين سداد الفاتورة المستحقة'
                  : 'Your company workspace is temporarily suspended pending payment'}
              </p>
              <p className="text-xs text-rose-800 dark:text-rose-300">
                {isAr
                  ? 'بمجرد إتمام السداد سيعود كامل النظام للعمل تلقائياً دون فقدان أي بيانات.'
                  : 'Full access will be restored automatically immediately once payment is settled.'}
              </p>
            </div>
          </div>
          {unpaidInvoiceId && !location.pathname.startsWith('/billing/pay/') && (
            <Button size="sm" variant="primary" onClick={() => navigate(`/billing/pay/${unpaidInvoiceId}`)}>
              <CreditCard className="h-4 w-4" />
              <span>{isAr ? 'سداد الفاتورة الآن' : 'Pay Invoice Now'}</span>
            </Button>
          )}
        </div>
      )}
      {!isBillingOnly && isReadOnly && (
        <div
          role="alert"
          data-testid="readonly-renewal-banner"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-amber-50/90 px-4 py-3 text-sm text-ink-primary shadow-xs dark:bg-amber-950/35"
        >
          <div className="flex items-center gap-3 text-start">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              {isAr
                ? 'انتهى اشتراك منشأتك والحساب حالياً في وضع القراءة فقط. جدّد اشتراكك للعودة إلى العمل الكامل فوراً.'
                : 'Your subscription has expired and your workspace is in Read-Only mode. Renew now to resume full operations.'}
            </span>
          </div>
          {location.pathname !== '/billing' && (
            <Button size="sm" variant="primary" onClick={() => navigate('/billing')}>
              <CreditCard className="h-4 w-4" />
              <span>{isAr ? 'تجديد الاشتراك الآن' : 'Renew Subscription Now'}</span>
            </Button>
          )}
        </div>
      )}
      <PageTransition key={location.pathname}>
        <Outlet />
      </PageTransition>
    </AppShell>
  );
}
