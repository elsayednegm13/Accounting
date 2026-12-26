import * as React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatFinancialAmount, type GccCurrency } from '@accounting/shared';
import { cn } from '../../lib/cn';

export interface FinancialChartSeries {
  dataKey: string;
  label: string;
  color?: string;
}

export interface FinancialAreaChartProps {
  data: ReadonlyArray<Record<string, string | number>>;
  xKey: string;
  series: ReadonlyArray<FinancialChartSeries>;
  currency?: GccCurrency;
  locale?: string;
  height?: number;
  className?: string;
}

export interface FinancialBarChartProps {
  data: ReadonlyArray<Record<string, string | number>>;
  xKey: string;
  series: ReadonlyArray<FinancialChartSeries>;
  currency?: GccCurrency;
  locale?: string;
  height?: number;
  className?: string;
}

export interface FinancialDonutSlice {
  name: string;
  value: number;
  color?: string;
}

export interface FinancialDonutChartProps {
  data: ReadonlyArray<FinancialDonutSlice>;
  currency?: GccCurrency;
  locale?: string;
  centerLabel?: string;
  centerValue?: string;
  height?: number;
  formatAsCurrency?: boolean;
  className?: string;
}

const DEFAULT_SERIES_COLORS = [
  'var(--brand-primary)',
  'var(--brand-accent)',
  '#10B981',
  '#F59E0B',
  '#8B5CF6',
  '#F43F5E',
] as const;

interface TooltipPayloadEntry {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string;
}

function FinTechTooltip({
  active,
  payload,
  label,
  currency,
  locale,
  formatAsCurrency = true,
}: {
  active?: boolean;
  payload?: ReadonlyArray<TooltipPayloadEntry>;
  label?: string | number;
  currency: GccCurrency;
  locale: string;
  formatAsCurrency?: boolean;
}): React.JSX.Element | null {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  return (
    <div className="rounded-xl border border-edge-subtle bg-surface-elevated/95 px-3.5 py-2.5 text-xs shadow-lg backdrop-blur-xs">
      {label !== undefined && (
        <p className="mb-1.5 font-semibold text-ink-primary text-start">{String(label)}</p>
      )}
      <div className="flex flex-col gap-1">
        {payload.map((entry, idx) => {
          const numVal = Number(entry.value ?? 0);
          const formatted = formatAsCurrency
            ? formatFinancialAmount(numVal, { currency, locale })
            : numVal.toLocaleString(locale);
          return (
            <div key={`${entry.dataKey ?? idx}`} className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-ink-secondary">
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: entry.color || 'var(--brand-primary)' }}
                />
                <span>{entry.name}</span>
              </span>
              <span className="font-bold text-ink-primary tabular-nums">{formatted}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Responsive FinTech gradient area chart powered by Recharts.
 * Adapts to RTL/LTR, dark/light themes, and dynamic tenant `--brand-primary`.
 */
export function FinancialAreaChart({
  data,
  xKey,
  series,
  currency = 'SAR',
  locale = 'ar-SA',
  height = 260,
  className,
}: FinancialAreaChartProps): React.JSX.Element {
  const chartId = React.useId().replace(/:/g, '');
  const isRtl = locale.toLowerCase().startsWith('ar');

  return (
    <div
      dir="ltr"
      data-testid="financial-area-chart"
      className={cn('w-full select-none', className)}
      style={{ height }}
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={200} initialDimension={{ width: 520, height }}>
        <AreaChart data={[...data]} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
          <defs>
            {series.map((s, idx) => {
              const color = s.color ?? DEFAULT_SERIES_COLORS[idx % DEFAULT_SERIES_COLORS.length]!;
              return (
                <linearGradient key={s.dataKey} id={`${chartId}-grad-${idx}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={color} stopOpacity={0.32} />
                  <stop offset="95%" stopColor={color} stopOpacity={0.0} />
                </linearGradient>
              );
            })}
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--edge-subtle)" vertical={false} />
          <XAxis
            dataKey={xKey}
            reversed={isRtl}
            tick={{ fontSize: 11, fill: 'var(--ink-muted)' }}
            axisLine={{ stroke: 'var(--edge-subtle)' }}
            tickLine={false}
          />
          <YAxis
            orientation={isRtl ? 'right' : 'left'}
            tick={{ fontSize: 11, fill: 'var(--ink-muted)' }}
            axisLine={false}
            tickLine={false}
            width={58}
            tickFormatter={(v: number) =>
              Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)
            }
          />
          <Tooltip
            content={({ active, payload, label }) => (
              <FinTechTooltip
                active={active}
                payload={payload as ReadonlyArray<TooltipPayloadEntry> | undefined}
                label={label}
                currency={currency}
                locale={locale}
              />
            )}
          />
          {series.map((s, idx) => {
            const color = s.color ?? DEFAULT_SERIES_COLORS[idx % DEFAULT_SERIES_COLORS.length]!;
            return (
              <Area
                key={s.dataKey}
                type="monotone"
                dataKey={s.dataKey}
                name={s.label}
                stroke={color}
                strokeWidth={2.25}
                fill={`url(#${chartId}-grad-${idx})`}
                activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--surface-card)' }}
              />
            );
          })}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * Responsive FinTech bar chart powered by Recharts with rounded bars & currency tooltips.
 */
export function FinancialBarChart({
  data,
  xKey,
  series,
  currency = 'SAR',
  locale = 'ar-SA',
  height = 260,
  className,
}: FinancialBarChartProps): React.JSX.Element {
  const isRtl = locale.toLowerCase().startsWith('ar');

  return (
    <div
      dir="ltr"
      data-testid="financial-bar-chart"
      className={cn('w-full select-none', className)}
      style={{ height }}
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={200} initialDimension={{ width: 520, height }}>
        <BarChart data={[...data]} margin={{ top: 10, right: 12, left: 4, bottom: 0 }} barGap={6}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--edge-subtle)" vertical={false} />
          <XAxis
            dataKey={xKey}
            reversed={isRtl}
            tick={{ fontSize: 11, fill: 'var(--ink-muted)' }}
            axisLine={{ stroke: 'var(--edge-subtle)' }}
            tickLine={false}
          />
          <YAxis
            orientation={isRtl ? 'right' : 'left'}
            tick={{ fontSize: 11, fill: 'var(--ink-muted)' }}
            axisLine={false}
            tickLine={false}
            width={58}
            tickFormatter={(v: number) =>
              Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)
            }
          />
          <Tooltip
            cursor={{ fill: 'var(--surface-muted)', opacity: 0.5 }}
            content={({ active, payload, label }) => (
              <FinTechTooltip
                active={active}
                payload={payload as ReadonlyArray<TooltipPayloadEntry> | undefined}
                label={label}
                currency={currency}
                locale={locale}
              />
            )}
          />
          {series.map((s, idx) => {
            const color = s.color ?? DEFAULT_SERIES_COLORS[idx % DEFAULT_SERIES_COLORS.length]!;
            return (
              <Bar
                key={s.dataKey}
                dataKey={s.dataKey}
                name={s.label}
                fill={color}
                radius={[6, 6, 0, 0]}
                maxBarSize={36}
              />
            );
          })}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * Responsive FinTech donut chart with center total metric and tabular-nums interactive legend.
 */
export function FinancialDonutChart({
  data,
  currency = 'SAR',
  locale = 'ar-SA',
  centerLabel,
  centerValue,
  height = 230,
  formatAsCurrency = true,
  className,
}: FinancialDonutChartProps): React.JSX.Element {
  const safeData = React.useMemo(
    () =>
      data
        .filter((d) => Number.isFinite(d.value) && d.value > 0)
        .map((d, idx) => ({
          ...d,
          color: d.color ?? DEFAULT_SERIES_COLORS[idx % DEFAULT_SERIES_COLORS.length]!,
        })),
    [data]
  );

  const total = React.useMemo(
    () => safeData.reduce((acc, item) => acc + item.value, 0),
    [safeData]
  );

  return (
    <div
      data-testid="financial-donut-chart"
      className={cn('grid grid-cols-1 items-center gap-4 sm:grid-cols-12', className)}
    >
      <div className="relative sm:col-span-6" dir="ltr" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%" minWidth={180} initialDimension={{ width: 220, height }}>
          <PieChart>
            <Pie
              data={safeData.length > 0 ? safeData : [{ name: '—', value: 1, color: 'var(--edge-subtle)' }]}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius="62%"
              outerRadius="86%"
              paddingAngle={safeData.length > 1 ? 3 : 0}
              strokeWidth={0}
            >
              {(safeData.length > 0 ? safeData : [{ name: '—', value: 1, color: 'var(--edge-subtle)' }]).map(
                (entry, idx) => (
                  <Cell key={`slice-${idx}`} fill={entry.color} />
                )
              )}
            </Pie>
            {safeData.length > 0 && (
              <Tooltip
                content={({ active, payload }) => (
                  <FinTechTooltip
                    active={active}
                    payload={payload as ReadonlyArray<TooltipPayloadEntry> | undefined}
                    currency={currency}
                    locale={locale}
                    formatAsCurrency={formatAsCurrency}
                  />
                )}
              />
            )}
          </PieChart>
        </ResponsiveContainer>

        {(centerLabel || centerValue) && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
            {centerLabel && (
              <span className="text-[11px] font-medium text-ink-muted">{centerLabel}</span>
            )}
            {centerValue && (
              <span className="mt-0.5 text-sm font-bold text-ink-primary tabular-nums">
                {centerValue}
              </span>
            )}
          </div>
        )}
      </div>

      <ul className="flex flex-col gap-2.5 sm:col-span-6">
        {safeData.map((slice, idx) => {
          const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
          const formatted = formatAsCurrency
            ? formatFinancialAmount(slice.value, { currency, locale })
            : slice.value.toLocaleString(locale);
          return (
            <li
              key={`${slice.name}-${idx}`}
              className="flex items-center justify-between gap-3 rounded-lg border border-edge-subtle/70 bg-surface-muted/35 px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="truncate font-medium text-ink-primary">{slice.name}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0 tabular-nums">
                <span className="font-bold text-ink-primary">{formatted}</span>
                <span className="rounded bg-surface-card px-1.5 py-0.5 text-[10px] font-semibold text-ink-muted">
                  {pct}%
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
