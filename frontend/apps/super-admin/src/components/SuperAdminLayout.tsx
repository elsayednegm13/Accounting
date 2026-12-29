import * as React from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Building2,
  CheckCheck,
  CreditCard,
  Globe,
  Inbox,
  Languages,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Mail,
  Moon,
  Package,
  Receipt,
  Repeat,
  Sun,
  UserCircle2,
} from 'lucide-react';
import { formatHumanDateTime } from '@accounting/shared';
import { AppShell, Badge, BrandMark, Button, notify, PageTransition, useAccountingUi, usePlatformBranding } from '@accounting/ui';
import { useAuth } from '../context/AuthContext';
import { getApiBaseUrl, superAdminApi, type SuperAdminNotificationRecord } from '../lib/api';

interface NavGroup {
  titleAr: string;
  titleEn: string;
  items: Array<{
    to: string;
    labelAr: string;
    labelEn: string;
    icon: React.ComponentType<{ className?: string }>;
    end?: boolean;
  }>;
}

export function SuperAdminLayout(): React.JSX.Element {
  const { admin, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { direction, toggleDirection, resolvedTheme, setThemeMode } = useAccountingUi();
  const isAr = direction === 'rtl';
  const locale = isAr ? 'ar' : 'en';

  const { branding: platformBranding } = usePlatformBranding({
    apiBaseUrl: getApiBaseUrl(),
  });
  const platformName = isAr ? platformBranding.name_ar : platformBranding.name_en;
  const sidebarLogoUrl = platformBranding.logo_dark_url || platformBranding.logo_light_url;

  React.useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = isAr
        ? `${platformBranding.name_ar} — لوحة إدارة المنصة`
        : `${platformBranding.name_en} — Platform Admin`;
    }
  }, [isAr, platformBranding.name_ar, platformBranding.name_en]);

  const [notifications, setNotifications] = React.useState<SuperAdminNotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = React.useState(0);
  const [notifOpen, setNotifOpen] = React.useState(false);
  const bellRef = React.useRef<HTMLDivElement | null>(null);

  const loadNotifications = React.useCallback(async (): Promise<void> => {
    try {
      const res = await superAdminApi.listNotifications();
      setNotifications(res.notifications);
      setUnreadCount(res.unread_count);
    } catch {
      // Non-blocking in layout chrome
    }
  }, []);

  React.useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  React.useEffect(() => {
    const handleOutside = (event: MouseEvent): void => {
      if (bellRef.current && !bellRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const navGroups: NavGroup[] = [
    {
      titleAr: 'الرئيسية',
      titleEn: 'Overview',
      items: [
        { to: '/', labelAr: 'لوحة المؤشرات', labelEn: 'Dashboard', icon: LayoutDashboard, end: true },
      ],
    },
    {
      titleAr: 'الاشتراكات والفواتير',
      titleEn: 'Subscriptions & Billing',
      items: [
        { to: '/tenants', labelAr: 'الشركات المشتركة', labelEn: 'Companies', icon: Building2 },
        { to: '/plans', labelAr: 'الباقات والوحدات', labelEn: 'Plans & Modules', icon: Package },
        { to: '/subscriptions', labelAr: 'الاشتراكات والتحويلات', labelEn: 'Subscriptions', icon: Repeat },
        { to: '/billing', labelAr: 'فواتير الشركات', labelEn: 'Company Invoices', icon: Receipt },
      ],
    },
    {
      titleAr: 'التواصل والدعم',
      titleEn: 'Communications & Support',
      items: [
        { to: '/leads', labelAr: 'رسائل التواصل وعروض الأسعار', labelEn: 'Inquiries & Quotes', icon: Inbox },
        { to: '/tickets', labelAr: 'تذاكر الدعم الفني', labelEn: 'Support Desk', icon: LifeBuoy },
        { to: '/campaigns', labelAr: 'الحملات البريدية', labelEn: 'Email Campaigns', icon: Mail },
      ],
    },
    {
      titleAr: 'المنصة والتكاملات',
      titleEn: 'Platform & Integrations',
      items: [
        { to: '/cms', labelAr: 'الموقع التعريفي والهوية', labelEn: 'Website & Branding', icon: Globe },
        { to: '/integrations', labelAr: 'بوابات الدفع والبريد', labelEn: 'Payments & Mail', icon: CreditCard },
        { to: '/profile', labelAr: 'الملف الشخصي والأمان', labelEn: 'Profile & Security', icon: UserCircle2 },
      ],
    },
  ];

  const handleLogout = async (): Promise<void> => {
    await logout();
    navigate('/login', { replace: true });
  };

  const handleClickNotification = async (item: SuperAdminNotificationRecord): Promise<void> => {
    try {
      if (!item.read_at) {
        await superAdminApi.markNotificationRead(item.id);
        setNotifications((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, read_at: new Date().toISOString() } : n))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      }
    } catch {
      // Non-blocking
    }
    setNotifOpen(false);
    if (item.action_url) {
      navigate(item.action_url);
    }
  };

  const handleMarkAllRead = async (): Promise<void> => {
    try {
      await superAdminApi.markAllNotificationsRead();
      const now = new Date().toISOString();
      setNotifications((prev) => prev.map((n) => ({ ...n, read_at: n.read_at ?? now })));
      setUnreadCount(0);
      notify.success(isAr ? 'تم تحديد جميع الإشعارات كمقروءة' : 'All notifications marked as read');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to mark notifications');
    }
  };

  return (
    <AppShell
      sidebarHeader={
        <div className="flex items-center gap-3">
          <BrandMark variant="admin" size="md" name={platformName} logoUrl={sidebarLogoUrl} />
          <div className="min-w-0 text-start">
            <div className="truncate text-sm font-bold text-white" data-testid="sa-brand-name">
              {platformName}
            </div>
            <div className="truncate text-[11px] font-normal text-slate-400">
              {isAr ? 'لوحة إدارة المنصة' : 'Platform Admin'}
            </div>
          </div>
        </div>
      }
      sidebar={({ isCollapsed }) => (
        <div className={`flex flex-col ${isCollapsed ? 'gap-3' : 'gap-5'} py-1`}>
          {navGroups.map((group) => (
            <div key={group.titleEn} className="space-y-1">
              {!isCollapsed ? (
                <div className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {isAr ? group.titleAr : group.titleEn}
                </div>
              ) : (
                <div className="mx-auto my-1 h-px w-6 bg-white/10" aria-hidden="true" />
              )}
              <div className="flex flex-col gap-0.5">
                {group.items.map((item) => {
                  const label = isAr ? item.labelAr : item.labelEn;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      title={isCollapsed ? label : undefined}
                      aria-label={label}
                      className={({ isActive }) =>
                        `group relative flex w-full items-center rounded-xl py-2 text-start text-[13px] font-medium transition-all ${
                          isCollapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
                        } ${
                          isActive
                            ? 'bg-emerald-500/15 text-emerald-300 font-semibold ring-1 ring-emerald-400/25 shadow-sm'
                            : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && !isCollapsed && (
                            <span className="absolute inset-y-1.5 start-0 w-1 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]" />
                          )}
                          <item.icon
                            className={`h-4 w-4 shrink-0 ${isActive ? 'text-emerald-300' : 'text-slate-400'}`}
                          />
                          {!isCollapsed && <span className="truncate">{label}</span>}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
      sidebarFooter={({ isCollapsed }) => (
        <div className={isCollapsed ? 'flex flex-col items-center gap-2' : 'flex items-center justify-between gap-2'}>
          <button
            type="button"
            onClick={() => navigate('/profile')}
            title={isCollapsed ? admin?.name ?? '' : undefined}
            aria-label={isAr ? 'الملف الشخصي' : 'Profile'}
            className={`flex items-center rounded-xl border border-white/[0.08] bg-white/[0.04] transition-colors hover:bg-white/[0.09] cursor-pointer ${
              isCollapsed ? 'justify-center p-1.5' : 'min-w-0 flex-1 gap-2.5 p-2 text-start'
            }`}
          >
            {admin?.avatar_url ? (
              <img
                src={admin.avatar_url}
                alt={admin.name}
                className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-white/20"
              />
            ) : (
              <div
                style={{ background: 'linear-gradient(135deg, #0F766E, #1D4ED8)' }}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow-sm"
              >
                {(admin?.name ?? 'A').trim().charAt(0).toUpperCase()}
              </div>
            )}
            {!isCollapsed && (
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-white">{admin?.name}</div>
                <div className="truncate text-[11px] text-slate-400" dir="ltr">
                  {admin?.email}
                </div>
              </div>
            )}
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            title={isAr ? 'تسجيل الخروج' : 'Sign out'}
            aria-label={isAr ? 'تسجيل الخروج' : 'Sign out'}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-rose-300 transition-colors hover:bg-rose-500/15 hover:text-rose-200 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      )}
      topbar={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge variant="brand" dot>
              {isAr ? `${platformBranding.name_ar} · المشرف العام` : `${platformBranding.name_en} · Super Admin`}
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            {/* Super Admin Notifications Bell */}
            <div ref={bellRef} className="relative">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const next = !notifOpen;
                  setNotifOpen(next);
                  if (next) {
                    void loadNotifications();
                  }
                }}
                aria-label={isAr ? 'إشعارات المنصة' : 'Platform Notifications'}
                className="relative"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span
                    data-testid="sa-unread-badge"
                    className="ms-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white tabular-nums"
                  >
                    {unreadCount}
                  </span>
                )}
              </Button>

              {notifOpen && (
                <div
                  role="region"
                  aria-label={isAr ? 'قائمة الإشعارات' : 'Notifications List'}
                  className="absolute end-0 top-full z-50 mt-2 w-80 sm:w-96 overflow-hidden rounded-2xl border border-border-default bg-surface-card shadow-xl ring-1 ring-slate-900/5"
                >
                  <div className="flex items-center justify-between border-b border-border-default px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-ink-primary">
                        {isAr ? 'إشعارات المنصة' : 'Notifications'}
                      </span>
                      {unreadCount > 0 && (
                        <Badge variant="brand">{unreadCount}</Badge>
                      )}
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={unreadCount === 0}
                      onClick={() => void handleMarkAllRead()}
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      {isAr ? 'تمت القراءة للكل' : 'Mark all read'}
                    </Button>
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-border-subtle">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-8 text-center text-xs text-ink-muted">
                        {isAr ? 'لا توجد إشعارات حالياً' : 'No notifications yet'}
                      </div>
                    ) : (
                      notifications.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => void handleClickNotification(item)}
                          className={`flex w-full flex-col gap-1 px-4 py-3 text-start transition-colors hover:bg-surface-muted ${
                            !item.read_at ? 'bg-brand-primary-soft/30' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-semibold text-ink-primary">
                              {isAr ? item.title_ar : item.title_en}
                            </span>
                            {!item.read_at && (
                              <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-brand-primary" />
                            )}
                          </div>
                          {(isAr ? item.body_ar : item.body_en) && (
                            <p className="line-clamp-2 text-xs text-ink-secondary">
                              {isAr ? item.body_ar : item.body_en}
                            </p>
                          )}
                          <span className="text-[11px] text-ink-muted">
                            {formatHumanDateTime(item.created_at, locale)}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/profile')}
              aria-label={isAr ? 'الملف الشخصي' : 'Profile'}
            >
              {admin?.avatar_url ? (
                <img src={admin.avatar_url} alt={admin.name} className="h-5 w-5 rounded-full object-cover" />
              ) : (
                <UserCircle2 className="h-4 w-4" />
              )}
              <span className="hidden md:inline">{isAr ? 'الملف الشخصي' : 'Profile'}</span>
            </Button>
            <Button variant="outline" size="sm" onClick={toggleDirection}>
              <Languages className="h-3.5 w-3.5" />
              {isAr ? 'EN' : 'عربي'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setThemeMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
              aria-label={isAr ? 'تبديل المظهر' : 'Toggle theme'}
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => void handleLogout()}>
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{isAr ? 'خروج' : 'Logout'}</span>
            </Button>
          </div>
        </div>
      }
    >
      <PageTransition key={location.pathname}>
        <Outlet />
      </PageTransition>
    </AppShell>
  );
}
