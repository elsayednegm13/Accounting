import * as React from 'react';
import { Menu, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useOptionalAccountingUi } from '../../providers/AccountingUiProvider';

export interface AppShellContextValue {
  isCollapsed: boolean;
  isMobileMenuOpen: boolean;
  openMobileMenu: () => void;
  closeMobileMenu: () => void;
}

const AppShellContext = React.createContext<AppShellContextValue>({
  isCollapsed: false,
  isMobileMenuOpen: false,
  openMobileMenu: () => {},
  closeMobileMenu: () => {},
});

export function useAppShell(): AppShellContextValue {
  return React.useContext(AppShellContext);
}

export type AppShellSlot =
  | React.ReactNode
  | ((state: { isCollapsed: boolean; closeMobileMenu: () => void }) => React.ReactNode);

export interface AppShellProps {
  sidebar?: AppShellSlot;
  sidebarHeader?: AppShellSlot;
  sidebarFooter?: AppShellSlot;
  topbar?: React.ReactNode;
  children: React.ReactNode;
  defaultCollapsed?: boolean;
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  className?: string;
}

function resolveSlot(
  slot: AppShellSlot | undefined,
  state: { isCollapsed: boolean; closeMobileMenu: () => void }
): React.ReactNode {
  if (typeof slot === 'function') {
    return slot(state);
  }
  return slot;
}

/**
 * Executive Dark-Sidebar FinTech AppShell enforcing a strict zero-breakage Flex-Scroll chain:
 * outer h-dvh overflow-hidden flex -> inner min-h-0 flex-1 overflow-y-auto,
 * with clean collapsed icon-rail support and a responsive Mobile Drawer below 768px (`md`).
 */
export function AppShell({
  sidebar,
  sidebarHeader,
  sidebarFooter,
  topbar,
  children,
  defaultCollapsed = false,
  collapsed: controlledCollapsed,
  onCollapsedChange,
  className,
}: AppShellProps): React.JSX.Element {
  const ui = useOptionalAccountingUi();
  const isAr = ui ? ui.direction === 'rtl' : true;

  const [internalCollapsed, setInternalCollapsed] = React.useState(defaultCollapsed);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = React.useState(false);
  const isCollapsed = controlledCollapsed ?? internalCollapsed;

  const toggleCollapsed = (): void => {
    const next = !isCollapsed;
    if (controlledCollapsed === undefined) {
      setInternalCollapsed(next);
    }
    onCollapsedChange?.(next);
  };

  const openMobileMenu = React.useCallback(() => setIsMobileMenuOpen(true), []);
  const closeMobileMenu = React.useCallback(() => setIsMobileMenuOpen(false), []);

  React.useEffect(() => {
    if (!isMobileMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setIsMobileMenuOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isMobileMenuOpen]);

  const desktopContext = React.useMemo<AppShellContextValue>(
    () => ({ isCollapsed, isMobileMenuOpen, openMobileMenu, closeMobileMenu }),
    [closeMobileMenu, isCollapsed, isMobileMenuOpen, openMobileMenu]
  );

  const mobileContext = React.useMemo<AppShellContextValue>(
    () => ({ isCollapsed: false, isMobileMenuOpen, openMobileMenu, closeMobileMenu }),
    [closeMobileMenu, isMobileMenuOpen, openMobileMenu]
  );

  return (
    <AppShellContext.Provider value={desktopContext}>
      <div className={cn('flex h-dvh w-full overflow-hidden bg-[var(--ui-canvas)] text-ink-primary', className)}>
        {sidebar !== undefined && (
          <aside
            aria-label={isAr ? 'القائمة الجانبية' : 'Sidebar navigation'}
            data-collapsed={isCollapsed ? 'true' : 'false'}
            className={cn(
              'hidden md:flex shrink-0 flex-col overflow-x-hidden border-e border-white/[0.08] bg-[#0B1220] text-slate-200 dark:bg-[#050811] shadow-[4px_0_24px_-12px_rgba(2,6,23,0.45)] transition-[width] duration-200 ease-out',
              isCollapsed ? 'w-[4.5rem]' : 'w-[17.5rem]'
            )}
          >
            <div
              className={cn(
                'flex h-16 shrink-0 items-center border-b border-white/[0.08]',
                isCollapsed ? 'justify-center px-2' : 'justify-between px-3.5'
              )}
            >
              {!isCollapsed && (
                <div className="min-w-0 flex-1 truncate">
                  {resolveSlot(sidebarHeader, { isCollapsed: false, closeMobileMenu })}
                </div>
              )}
              <button
                type="button"
                onClick={toggleCollapsed}
                aria-label={
                  isCollapsed
                    ? isAr
                      ? 'توسيع القائمة الجانبية'
                      : 'Expand sidebar'
                    : isAr
                      ? 'طي القائمة الجانبية'
                      : 'Collapse sidebar'
                }
                title={
                  isCollapsed
                    ? isAr
                      ? 'توسيع القائمة'
                      : 'Expand sidebar'
                    : isAr
                      ? 'طي القائمة'
                      : 'Collapse sidebar'
                }
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 cursor-pointer"
              >
                {isCollapsed ? (
                  <PanelLeftOpen className="h-4 w-4 rtl:rotate-180" />
                ) : (
                  <PanelLeftClose className="h-4 w-4 rtl:rotate-180" />
                )}
              </button>
            </div>
            <nav
              aria-label={isAr ? 'التنقل الرئيسي' : 'Main Navigation'}
              className={cn(
                'min-h-0 flex-1 overflow-y-auto overflow-x-hidden py-4',
                isCollapsed ? 'px-2' : 'px-3'
              )}
            >
              {resolveSlot(sidebar, { isCollapsed, closeMobileMenu })}
            </nav>
            {sidebarFooter !== undefined && (
              <div
                className={cn(
                  'shrink-0 overflow-x-hidden border-t border-white/[0.08] bg-white/[0.02]',
                  isCollapsed ? 'p-2' : 'p-3'
                )}
              >
                {resolveSlot(sidebarFooter, { isCollapsed, closeMobileMenu })}
              </div>
            )}
          </aside>
        )}

        {/* Responsive Mobile Navigation Drawer (< 768px) */}
        {sidebar !== undefined && isMobileMenuOpen && (
          <AppShellContext.Provider value={mobileContext}>
            <div
              role="dialog"
              aria-modal="true"
              aria-label={isAr ? 'قائمة التنقل' : 'Navigation Menu'}
              className="fixed inset-0 z-50 flex md:hidden"
            >
              <button
                type="button"
                aria-label={isAr ? 'إغلاق القائمة' : 'Close menu'}
                onClick={closeMobileMenu}
                className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
              />
              <aside className="relative z-10 flex h-full w-[17.5rem] max-w-[85vw] flex-col overflow-x-hidden border-e border-white/[0.08] bg-[#0B1220] text-slate-200 shadow-2xl dark:bg-[#050811]">
                <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/[0.08] px-3.5">
                  <div className="min-w-0 flex-1 truncate">
                    {resolveSlot(sidebarHeader, { isCollapsed: false, closeMobileMenu })}
                  </div>
                  <button
                    type="button"
                    onClick={closeMobileMenu}
                    aria-label={isAr ? 'إغلاق قائمة التنقل' : 'Close navigation menu'}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <nav
                  aria-label={isAr ? 'التنقل على الجوال' : 'Mobile Navigation'}
                  onClick={(e) => {
                    const target = e.target as HTMLElement | null;
                    if (target?.closest('a')) {
                      closeMobileMenu();
                    }
                  }}
                  className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 py-4"
                >
                  {resolveSlot(sidebar, { isCollapsed: false, closeMobileMenu })}
                </nav>
                {sidebarFooter !== undefined && (
                  <div className="shrink-0 overflow-x-hidden border-t border-white/[0.08] bg-white/[0.02] p-3">
                    {resolveSlot(sidebarFooter, { isCollapsed: false, closeMobileMenu })}
                  </div>
                )}
              </aside>
            </div>
          </AppShellContext.Provider>
        )}

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {(topbar !== undefined || sidebar !== undefined) && (
            <header className="sticky top-0 z-20 flex min-h-16 shrink-0 items-center gap-2.5 border-b border-slate-200/80 bg-white/85 px-4 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] backdrop-blur-md dark:border-slate-800/90 dark:bg-slate-900/85 md:px-6">
              {sidebar !== undefined && (
                <button
                  type="button"
                  onClick={openMobileMenu}
                  aria-label={isAr ? 'فتح قائمة التنقل' : 'Open navigation menu'}
                  data-testid="mobile-menu-trigger"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/90 bg-white text-ink-primary transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 md:hidden cursor-pointer"
                >
                  <Menu className="h-5 w-5" />
                </button>
              )}
              <div className="min-w-0 flex-1">{topbar}</div>
            </header>
          )}
          <main className="min-h-0 flex-1 overflow-y-auto px-4 py-5 md:px-7 md:py-6">
            <div className="mx-auto w-full max-w-[1440px]">{children}</div>
          </main>
        </div>
      </div>
    </AppShellContext.Provider>
  );
}
