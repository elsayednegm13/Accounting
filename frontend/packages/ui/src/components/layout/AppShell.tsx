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
 * Dashboard layout shell enforcing a strict zero-breakage Flex-Scroll chain:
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
            'hidden md:flex shrink-0 flex-col border-e border-edge-subtle bg-surface-card transition-[width] duration-200',
            isCollapsed ? 'w-16' : 'w-64'
          )}
        >
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-edge-subtle px-3">
            {!isCollapsed && <div className="min-w-0 flex-1 truncate">{sidebarHeader}</div>}
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-brand text-ink-secondary hover:bg-surface-muted hover:text-ink-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              {isCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          </div>
          <nav className="min-h-0 flex-1 overflow-y-auto p-2">{sidebar}</nav>
          {sidebarFooter !== undefined && (
            <div className="shrink-0 border-t border-edge-subtle p-2">{sidebarFooter}</div>
          )}
        </aside>
      )}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {topbar !== undefined && (
          <header className="flex min-h-14 shrink-0 items-center gap-3 border-b border-edge-subtle bg-surface-card px-4 py-2">
            {topbar}
          </header>
        )}
        <main className="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">
          <div className="mx-auto w-full max-w-[1440px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
