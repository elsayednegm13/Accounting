import * as React from 'react';
import { cn } from '../../lib/cn';

export interface SectionCardProps extends Omit<React.HTMLAttributes<HTMLElement>, 'title'> {
  title?: React.ReactNode;
  description?: React.ReactNode;
  headerAction?: React.ReactNode;
  footer?: React.ReactNode;
  padded?: boolean;
}

export function SectionCard({
  title,
  description,
  headerAction,
  footer,
  padded = true,
  className,
  children,
  ...props
}: SectionCardProps): React.JSX.Element {
  const hasHeader = title !== undefined || description !== undefined || headerAction !== undefined;

  return (
    <section
      className={cn(
        'flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-[var(--ui-surface)] shadow-[var(--ui-shadow-card)] dark:border-slate-800',
        className
      )}
      {...props}
    >
      {hasHeader && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
          <div className="min-w-0 flex-1 text-start">
            {title !== undefined && (
              <h2 className="text-[15px] font-bold tracking-tight text-ink-primary">{title}</h2>
            )}
            {description !== undefined && (
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{description}</p>
            )}
          </div>
          {headerAction !== undefined && <div className="shrink-0">{headerAction}</div>}
        </div>
      )}

      <div className={cn(padded && 'p-5')}>{children}</div>

      {footer !== undefined && (
        <div className="border-t border-slate-200/80 bg-slate-50/60 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/40">
          {footer}
        </div>
      )}
    </section>
  );
}
