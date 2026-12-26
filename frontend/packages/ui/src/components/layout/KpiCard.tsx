import * as React from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { cn } from '../../lib/cn';

export type KpiTrendDirection = 'up' | 'down' | 'neutral';
export type KpiAccentTone = 'brand' | 'emerald' | 'amber' | 'rose' | 'sky';

export interface KpiCardProps {
  title: string;
  value: React.ReactNode;
  subtitle?: string;
  icon?: React.ReactNode;
  accentTone?: KpiAccentTone;
  sparklineData?: ReadonlyArray<number>;
  trend?: {
    direction: KpiTrendDirection;
    label: string;
  };
  className?: string;
}

const ICON_TONE_CLASSES: Record<KpiAccentTone, string> = {
  brand: 'bg-gradient-to-br from-brand-primary/18 to-brand-primary/5 text-brand-primary ring-brand-primary/20',
  emerald: 'bg-gradient-to-br from-emerald-500/18 to-emerald-500/5 text-emerald-600 dark:text-emerald-400 ring-emerald-500/20',
  amber: 'bg-gradient-to-br from-amber-500/18 to-amber-500/5 text-amber-600 dark:text-amber-400 ring-amber-500/20',
  rose: 'bg-gradient-to-br from-rose-500/18 to-rose-500/5 text-rose-600 dark:text-rose-400 ring-rose-500/20',
  sky: 'bg-gradient-to-br from-sky-500/18 to-sky-500/5 text-sky-600 dark:text-sky-400 ring-sky-500/20',
};

const SPARKLINE_STROKE: Record<KpiAccentTone, string> = {
  brand: 'var(--brand-primary)',
  emerald: '#10B981',
  amber: '#F59E0B',
  rose: '#F43F5E',
  sky: '#0EA5E9',
};

function MiniSparkline({
  data,
  stroke,
}: {
  data: ReadonlyArray<number>;
  stroke: string;
}): React.JSX.Element | null {
  const gradId = React.useId();
  if (data.length < 2) {
    return null;
  }

  const width = 104;
  const height = 34;
  const pad = 3;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;

  const points = data.map((val, idx) => {
    const x = pad + (idx / (data.length - 1)) * (width - pad * 2);
    const y = height - pad - ((val - min) / range) * (height - pad * 2);
    return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
  });

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const firstPt = points[0]!;
  const lastPt = points[points.length - 1]!;
  const areaPath = `${linePath} L ${lastPt.x} ${height} L ${firstPt.x} ${height} Z`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      className="shrink-0 overflow-visible"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={lastPt.x} cy={lastPt.y} r="2.75" fill={stroke} />
    </svg>
  );
}

export function KpiCard({
  title,
  value,
  subtitle,
  icon,
  accentTone = 'brand',
  sparklineData,
  trend,
  className,
}: KpiCardProps): React.JSX.Element {
  return (
    <div
      className={cn(
        'group flex flex-col justify-between gap-3.5 rounded-xl border border-edge-subtle/90 bg-surface-card p-5 shadow-[var(--shadow-card)] ring-1 ring-slate-900/[0.03] dark:ring-white/[0.04] transition-all duration-200 hover:border-edge-strong hover:shadow-[var(--shadow-card-hover)]',
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium text-ink-secondary text-start leading-snug">
          {title}
        </span>
        {icon !== undefined && (
          <div
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 transition-transform duration-200 group-hover:scale-105',
              ICON_TONE_CLASSES[accentTone]
            )}
          >
            {icon}
          </div>
        )}
      </div>

      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0 text-2xl font-bold tracking-tight text-ink-primary tabular-nums text-start">
          {value}
        </div>
        {sparklineData && sparklineData.length >= 2 && (
          <MiniSparkline data={sparklineData} stroke={SPARKLINE_STROKE[accentTone]} />
        )}
      </div>

      {(trend || subtitle) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-edge-subtle/60 pt-2.5 text-xs">
          {trend && (
            <span
              className={cn(
                'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-semibold tabular-nums',
                trend.direction === 'up' &&
                  'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
                trend.direction === 'down' &&
                  'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
                trend.direction === 'neutral' && 'bg-surface-muted text-ink-secondary'
              )}
            >
              {trend.direction === 'up' && <ArrowUpRight className="h-3.5 w-3.5" />}
              {trend.direction === 'down' && <ArrowDownRight className="h-3.5 w-3.5" />}
              {trend.direction === 'neutral' && <Minus className="h-3.5 w-3.5" />}
              {trend.label}
            </span>
          )}
          {subtitle && <span className="truncate text-ink-muted">{subtitle}</span>}
        </div>
      )}
    </div>
  );
}
