import * as React from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { cn } from '../../lib/cn';

export type KpiTrendDirection = 'up' | 'down' | 'neutral';

export interface KpiCardProps {
  title: string;
  value: React.ReactNode;
  subtitle?: string;
  icon?: React.ReactNode;
  trend?: {
    direction: KpiTrendDirection;
    label: string;
  };
  className?: string;
}

export function KpiCard({
  title,
  value,
  subtitle,
  icon,
  trend,
  className,
}: KpiCardProps): React.JSX.Element {
  return (
    <div
      className={cn(
        'flex flex-col justify-between gap-3 rounded-brand border border-edge-subtle bg-surface-card p-4 shadow-xs transition-colors hover:border-edge-strong',
        className
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-ink-secondary text-start">{title}</span>
        {icon !== undefined && (
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-brand bg-brand-primary-soft text-brand-primary-soft-foreground">
            {icon}
          </div>
        )}
      </div>

      <div className="text-2xl font-bold tracking-tight text-ink-primary tabular-nums text-start">
        {value}
      </div>

      {(trend || subtitle) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          {trend && (
            <span
              className={cn(
                'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-medium tabular-nums',
                trend.direction === 'up' &&
                  'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
                trend.direction === 'down' &&
                  'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300',
                trend.direction === 'neutral' && 'bg-surface-muted text-ink-secondary'
              )}
            >
              {trend.direction === 'up' && <ArrowUpRight className="h-3.5 w-3.5" />}
              {trend.direction === 'down' && <ArrowDownRight className="h-3.5 w-3.5" />}
              {trend.direction === 'neutral' && <Minus className="h-3.5 w-3.5" />}
              {trend.label}
            </span>
          )}
          {subtitle && <span className="text-ink-muted">{subtitle}</span>}
        </div>
      )}
    </div>
  );
}
