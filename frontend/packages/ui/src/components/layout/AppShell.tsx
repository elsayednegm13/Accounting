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
 * Elevated FinTech Dashboard AppShell enforcing a strict zero-breakage Flex-Scroll chain:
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
    <div className={cn('flex h-screen w-full overflow-hidden bg-surface-canvas text-ink-primary', className)}>
      {sidebar !== undefined && (
        <aside
          aria-label="Sidebar navigation"
          className={cn(
            'hidden md:flex shrink-0 flex-col border-e border-edge-subtle/90 bg-surface-sidebar shadow-[1px_0_12px_rgba(15,23,42,0.03)] dark:shadow-none transition-[width] duration-200 ease-out',
            isCollapsed ? 'w-[4.5rem]' : 'w-[17rem]'
          )}
        >
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-edge-subtle/80 px-3.5">
            {!isCollapsed && <div className="min-w-0 flex-1 truncate">{sidebarHeader}</div>}
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary cursor-pointer"
            >
              {isCollapsed ? (
                <PanelLeftOpen className="h-4 w-4 rtl:rotate-180" />
              ) : (
                <PanelLeftClose className="h-4 w-4 rtl:rotate-180" />
              )}
            </button>
          </div>
          <nav className="min-h-0 flex-1 overflow-y-auto px-2.5 py-3">{sidebar}</nav>
          {sidebarFooter !== undefined && (
            <div className="shrink-0 border-t border-edge-subtle/80 bg-surface-muted/30 p-3">
              {sidebarFooter}
            </div>
          )}
        </aside>
      )}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {topbar !== undefined && (
          <header className="sticky top-0 z-20 flex min-h-16 shrink-0 items-center gap-3 border-b border-edge-subtle/80 bg-surface-card/85 px-4 py-2.5 backdrop-blur-md md:px-6">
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
