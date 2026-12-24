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
        'flex flex-col overflow-hidden rounded-brand border border-edge-subtle bg-surface-card shadow-xs',
        className
      )}
      {...props}
    >
      {hasHeader && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-edge-subtle px-4 py-3.5 sm:px-5">
          <div className="min-w-0 flex-1 text-start">
            {title !== undefined && (
              <h2 className="text-base font-semibold text-ink-primary">{title}</h2>
            )}
            {description !== undefined && (
              <p className="mt-0.5 text-xs text-ink-secondary">{description}</p>
            )}
          </div>
          {headerAction !== undefined && <div className="shrink-0">{headerAction}</div>}
        </div>
      )}

      <div className={cn(padded && 'p-4 sm:p-5')}>{children}</div>

      {footer !== undefined && (
        <div className="border-t border-edge-subtle bg-surface-muted/40 px-4 py-3 sm:px-5">
          {footer}
        </div>
      )}
    </section>
  );
}
