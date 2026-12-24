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
 * Odoo-style Smart Stat Buttons bar rendered at the top of accounting documents
 * to jump directly to linked journal entries, payments, credit notes, or attachments.
 */
export function SmartStatButtons({ items, className }: SmartStatButtonsProps): React.JSX.Element {
  return (
    <div
      role="group"
      aria-label="Document smart statistics"
      className={cn(
        'inline-flex flex-wrap overflow-hidden rounded-brand border border-edge-subtle bg-surface-card shadow-xs divide-x divide-edge-subtle rtl:divide-x-reverse',
        className
      )}
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          disabled={item.disabled}
          onClick={item.onClick}
          className={cn(
            'flex min-w-32 items-center gap-2.5 px-3.5 py-2 text-start transition-colors cursor-pointer',
            'hover:bg-surface-muted/80 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-brand-primary',
            'disabled:pointer-events-none disabled:opacity-50',
            item.active && 'bg-brand-primary-soft/60'
          )}
        >
          {item.icon !== undefined && (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-brand bg-brand-primary-soft text-brand-primary-soft-foreground">
              {item.icon}
            </span>
          )}
          <span className="flex min-w-0 flex-col">
            <span className="text-sm font-bold leading-tight text-ink-primary tabular-nums">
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
