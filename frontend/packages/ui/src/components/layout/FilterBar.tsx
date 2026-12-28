import * as React from 'react';
import { cn } from '../../lib/cn';

export interface FilterBarProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  actions?: React.ReactNode;
}

/**
 * Standardized FinTech filter toolbar enforcing consistent height, wrap spacing,
 * and RTL/LTR alignment across listing and reporting screens.
 */
export function FilterBar({
  children,
  actions,
  className,
  ...props
}: FilterBarProps): React.JSX.Element {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-[var(--ui-surface)] px-4 py-3 shadow-[var(--ui-shadow-card)] dark:border-slate-800',
        className
      )}
      {...props}
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">{children}</div>
      {actions !== undefined && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
}
