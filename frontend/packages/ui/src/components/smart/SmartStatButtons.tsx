import * as React from 'react';
import { cn } from '../../lib/cn';

export interface SmartStatButtonItem {
  id: string;
  label: string;
  value: string | number | React.ReactNode;
  icon?: React.ReactNode;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
}

export interface SmartStatButtonsProps {
  items: ReadonlyArray<SmartStatButtonItem>;
  className?: string;
}

/**
 * Elevated compact Smart Stat Buttons bar displayed inside accounting documents
 * to inspect linked journal entries, payments, credit notes, or follow-up logs.
 */
export function SmartStatButtons({ items, className }: SmartStatButtonsProps): React.JSX.Element {
  return (
    <div
      role="group"
      aria-label="Document smart statistics"
      className={cn('grid grid-cols-2 gap-2.5 sm:grid-cols-4', className)}
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          disabled={item.disabled}
          onClick={item.onClick}
          className={cn(
            'group flex items-center gap-3 rounded-xl border border-edge-subtle/90 bg-surface-card px-3.5 py-2.5 text-start shadow-xs transition-all duration-150',
            item.onClick ? 'cursor-pointer hover:border-brand-primary/40 hover:bg-brand-primary-soft/20' : 'cursor-default',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary',
            'disabled:pointer-events-none disabled:opacity-50',
            item.active && 'border-brand-primary/50 bg-brand-primary-soft/40'
          )}
        >
          {item.icon !== undefined && (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-brand-primary/15 to-brand-primary/5 text-brand-primary ring-1 ring-brand-primary/15 transition-transform duration-150 group-hover:scale-105">
              {item.icon}
            </span>
          )}
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="truncate text-sm font-bold leading-tight text-ink-primary tabular-nums">
              {item.value}
            </span>
            <span className="truncate text-[11px] font-medium text-ink-secondary">
              {item.label}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}
