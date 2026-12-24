import * as React from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from '../../lib/cn';

export interface BreadcrumbItem {
  label: string;
  href?: string;
  onClick?: () => void;
}

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: readonly BreadcrumbItem[];
  actions?: React.ReactNode;
  statusRibbon?: React.ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  subtitle,
  breadcrumbs,
  actions,
  statusRibbon,
  className,
}: PageHeaderProps): React.JSX.Element {
  return (
    <div className={cn('mb-6 flex flex-col gap-3', className)}>
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <React.Fragment key={`${crumb.label}-${idx}`}>
                {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 rtl:rotate-180" />}
                {crumb.href && !isLast ? (
                  <a href={crumb.href} className="hover:text-ink-primary transition-colors">
                    {crumb.label}
                  </a>
                ) : crumb.onClick && !isLast ? (
                  <button
                    type="button"
                    onClick={crumb.onClick}
                    className="hover:text-ink-primary transition-colors"
                  >
                    {crumb.label}
                  </button>
                ) : (
                  <span className={cn(isLast && 'font-medium text-ink-primary')}>{crumb.label}</span>
                )}
              </React.Fragment>
            );
          })}
        </nav>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-ink-primary sm:text-2xl text-start">
            {title}
          </h1>
          {subtitle && <p className="mt-1 text-sm text-ink-secondary text-start">{subtitle}</p>}
        </div>

        {actions !== undefined && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
        )}
      </div>

      {statusRibbon !== undefined && <div className="pt-1">{statusRibbon}</div>}
    </div>
  );
}
