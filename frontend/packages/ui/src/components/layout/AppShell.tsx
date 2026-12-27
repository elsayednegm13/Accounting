import * as React from 'react';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { cn } from '../../lib/cn';

export interface AppShellProps {
  sidebar?: React.ReactNode;
  sidebarHeader?: React.ReactNode;
  sidebarFooter?: React.ReactNode;
  topbar?: React.ReactNode;
  children: React.ReactNode;
  defaultCollapsed?: boolean;
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  className?: string;
}

/**
 * Executive Dark-Sidebar FinTech AppShell enforcing a strict zero-breakage Flex-Scroll chain:
 * outer h-screen overflow-hidden flex -> inner min-h-0 flex-1 overflow-y-auto.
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
  const [internalCollapsed, setInternalCollapsed] = React.useState(defaultCollapsed);
  const isCollapsed = controlledCollapsed ?? internalCollapsed;

  const toggleCollapsed = (): void => {
    const next = !isCollapsed;
    if (controlledCollapsed === undefined) {
      setInternalCollapsed(next);
    }
    onCollapsedChange?.(next);
  };

  return (
    <div className={cn('flex h-screen w-full overflow-hidden bg-[var(--ui-canvas)] text-ink-primary', className)}>
      {sidebar !== undefined && (
        <aside
          aria-label="Sidebar navigation"
          className={cn(
            'hidden md:flex shrink-0 flex-col border-e border-white/[0.08] bg-[#0B1220] text-slate-200 dark:bg-[#050811] shadow-[4px_0_24px_-12px_rgba(2,6,23,0.45)] transition-[width] duration-200 ease-out',
            isCollapsed ? 'w-[4.5rem]' : 'w-[17.5rem]'
          )}
        >
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/[0.08] px-3.5">
            {!isCollapsed && <div className="min-w-0 flex-1 truncate">{sidebarHeader}</div>}
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 cursor-pointer"
            >
              {isCollapsed ? (
                <PanelLeftOpen className="h-4 w-4 rtl:rotate-180" />
              ) : (
                <PanelLeftClose className="h-4 w-4 rtl:rotate-180" />
              )}
            </button>
          </div>
          <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-4">{sidebar}</nav>
          {sidebarFooter !== undefined && (
            <div className="shrink-0 border-t border-white/[0.08] bg-white/[0.02] p-3">
              {sidebarFooter}
            </div>
          )}
        </aside>
      )}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {topbar !== undefined && (
          <header className="sticky top-0 z-20 flex min-h-16 shrink-0 items-center gap-3 border-b border-slate-200/80 bg-white/85 px-4 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] backdrop-blur-md dark:border-slate-800/90 dark:bg-slate-900/85 md:px-6">
            {topbar}
          </header>
        )}
        <main className="min-h-0 flex-1 overflow-y-auto px-4 py-5 md:px-7 md:py-6">
          <div className="mx-auto w-full max-w-[1440px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
