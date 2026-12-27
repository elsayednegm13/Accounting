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
  progress?: {
    used: number;
    max: number;
  };
  trend?: {
    direction: KpiTrendDirection;
    label: string;
  };
  className?: string;
}

const ICON_TONE_CLASSES: Record<KpiAccentTone, string> = {
  brand: 'bg-teal-50 text-teal-700 ring-teal-500/20 dark:bg-teal-950/60 dark:text-teal-300 dark:ring-teal-400/20',
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-500/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-400/20',
  amber: 'bg-amber-50 text-amber-700 ring-amber-500/20 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-400/20',
  rose: 'bg-rose-50 text-rose-700 ring-rose-500/20 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-400/20',
  sky: 'bg-sky-50 text-sky-700 ring-sky-500/20 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-400/20',
};

const PROGRESS_TONE_CLASSES: Record<KpiAccentTone, string> = {
  brand: 'bg-brand-primary',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  sky: 'bg-sky-500',
};

const SPARKLINE_STROKE: Record<KpiAccentTone, string> = {
  brand: 'var(--brand-primary, #0F766E)',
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

  const width = 92;
  const height = 32;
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
          <stop offset="0%" stopColor={stroke} stopOpacity="0.26" />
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
  progress,
  trend,
  className,
}: KpiCardProps): React.JSX.Element {
  const isNumericOrRatioString =
    typeof value === 'number' ||
    (typeof value === 'string' && /^[\d,.\s/%+-]+$/.test(value.trim()));

  const progressPct =
    progress && progress.max > 0
      ? Math.min(100, Math.max(0, Math.round((progress.used / progress.max) * 100)))
      : 0;

  return (
    <div
      className={cn(
        'group flex h-full flex-col justify-between gap-3.5 rounded-2xl border border-slate-200/80 bg-[var(--ui-surface)] p-5 shadow-[var(--ui-shadow-card)] transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300/90 hover:shadow-[var(--ui-shadow-card-hover)] dark:border-slate-800 dark:hover:border-slate-700',
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-semibold text-ink-secondary text-start leading-snug">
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

      <div className="flex items-end justify-between gap-4">
        <div
          dir={isNumericOrRatioString ? 'ltr' : undefined}
          className={cn(
            'min-w-0 flex-1 font-extrabold tracking-tight text-ink-primary whitespace-nowrap tabular-nums text-start leading-tight',
            sparklineData && sparklineData.length >= 2
              ? 'text-lg sm:text-xl xl:text-2xl'
              : 'text-xl sm:text-2xl',
            isNumericOrRatioString && 'inline-block'
          )}
        >
          {value}
        </div>
        {sparklineData && sparklineData.length >= 2 && (
          <div className="flex w-24 shrink-0 justify-end">
            <MiniSparkline data={sparklineData} stroke={SPARKLINE_STROKE[accentTone]} />
          </div>
        )}
      </div>

      <div className="space-y-2.5">
        {progress !== undefined && (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className={cn(
                'h-full rounded-full transition-all duration-500',
                PROGRESS_TONE_CLASSES[accentTone]
              )}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}

        {(trend || subtitle) && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs dark:border-slate-800/80">
            {trend && (
              <span
                className={cn(
                  'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-semibold whitespace-nowrap tabular-nums',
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
    </div>
  );
}
