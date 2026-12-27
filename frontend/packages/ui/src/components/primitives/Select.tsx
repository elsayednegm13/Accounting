import * as React from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../lib/cn';

export type SelectSize = 'sm' | 'md';

export interface SelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  error?: boolean;
  size?: SelectSize;
  wrapperClassName?: string;
}

/**
 * Unified RTL/LTR FinTech dropdown select using logical padding (`ps-3.5 pe-10`)
 * and a dedicated end-aligned chevron icon so arrows never collide with Arabic or English labels.
 */
export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, wrapperClassName, error = false, size = 'md', children, ...props }, ref) => (
    <div className={cn('relative w-full', wrapperClassName)}>
      <select
        ref={ref}
        className={cn(
          'w-full appearance-none rounded-xl border bg-slate-50/70 ps-3.5 pe-10 text-start text-sm text-ink-primary transition-all',
          'hover:border-slate-300/90 focus:bg-white focus:outline-none focus:border-[var(--brand-primary)] focus:ring-4 focus:ring-[var(--brand-primary)]/10',
          'disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-60',
          'dark:bg-slate-900/70 dark:hover:border-slate-600 dark:focus:bg-slate-900',
          size === 'sm' ? 'h-9 text-xs' : 'h-11',
          error
            ? 'border-rose-500 ring-4 ring-rose-500/10'
            : 'border-slate-200/90 dark:border-slate-700',
          className
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
      />
    </div>
  )
);

Select.displayName = 'Select';

export const StyledSelect = Select;
export type StyledSelectProps = SelectProps;
