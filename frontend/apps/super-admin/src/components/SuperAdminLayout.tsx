import * as React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Building2,
  Globe,
  Languages,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Mail,
  Moon,
  Package,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { AppShell, Badge, Button, useAccountingUi } from '@accounting/ui';
import { useAuth } from '../context/AuthContext';

export function SuperAdminLayout(): React.JSX.Element {
  const { admin, logout } = useAuth();
  const navigate = useNavigate();
  const { direction, toggleDirection, resolvedTheme, setThemeMode } = useAccountingUi();
  const isAr = direction === 'rtl';

  const navItems = [
    { to: '/', labelAr: 'لوحة المؤشرات', labelEn: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/tenants', labelAr: 'إدارة الشركات', labelEn: 'Tenants', icon: Building2, end: false },
    { to: '/plans', labelAr: 'الباقات والوحدات', labelEn: 'Plans & Modules', icon: Package, end: false },
    { to: '/cms', labelAr: 'الهوية والموقع التعريفي', labelEn: 'Branding & CMS', icon: Globe, end: false },
    { to: '/tickets', labelAr: 'مركز الدعم الفني', labelEn: 'Support Desk', icon: LifeBuoy, end: false },
    { to: '/campaigns', labelAr: 'الحملات البريدية', labelEn: 'Email Campaigns', icon: Mail, end: false },
  ];

  const handleLogout = async (): Promise<void> => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <AppShell
      sidebarHeader={
        <div className="flex items-center gap-2 font-bold text-ink-primary">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-brand bg-brand-primary text-xs text-brand-primary-foreground">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <span className="truncate text-sm">
            {isAr ? 'بوابة السوبر أدمن' : 'Super Admin'}
          </span>
        </div>
      }
      sidebar={
        <div className="flex flex-col gap-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex w-full items-center gap-2.5 rounded-brand px-3 py-2 text-start text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-brand-primary-soft text-brand-primary-soft-foreground'
                    : 'text-ink-secondary hover:bg-surface-muted hover:text-ink-primary'
                }`
              }
            >
              <item.icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{isAr ? item.labelAr : item.labelEn}</span>
            </NavLink>
          ))}
        </div>
      }
      sidebarFooter={
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="min-w-0 flex-1 text-start">
            <div className="truncate text-xs font-semibold text-ink-primary">{admin?.name}</div>
            <div className="truncate text-[11px] text-ink-muted">{admin?.email}</div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => void handleLogout()}
            aria-label={isAr ? 'تسجيل الخروج' : 'Sign out'}
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      }
      topbar={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge variant="brand">{isAr ? 'حارس المنصة المعزول' : 'Platform Guard'}</Badge>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={toggleDirection}>
              <Languages className="h-3.5 w-3.5" />
              {isAr ? 'EN' : 'عربي'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setThemeMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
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
      <Outlet />
    </AppShell>
  );
}
