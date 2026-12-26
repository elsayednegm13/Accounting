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
        'flex flex-col overflow-hidden rounded-xl border border-edge-subtle/90 bg-surface-card shadow-[var(--shadow-card)] ring-1 ring-slate-900/[0.03] dark:ring-white/[0.04]',
        className
      )}
      {...props}
    >
      {hasHeader && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-edge-subtle/80 px-5 py-4">
          <div className="min-w-0 flex-1 text-start">
            {title !== undefined && (
              <h2 className="text-[15px] font-semibold tracking-tight text-ink-primary">{title}</h2>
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
        <div className="border-t border-edge-subtle/80 bg-surface-muted/35 px-5 py-3">
          {footer}
        </div>
      )}
    </section>
  );
}
