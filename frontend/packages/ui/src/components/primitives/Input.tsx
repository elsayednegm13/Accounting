import * as React from 'react';
import { cn } from '../../lib/cn';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
  startAddon?: React.ReactNode;
  endAddon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, error = false, startAddon, endAddon, ...props }, ref) => {
    if (startAddon !== undefined || endAddon !== undefined) {
      return (
        <div
          className={cn(
            'flex h-11 w-full items-center rounded-xl border bg-slate-50/70 text-sm text-ink-primary transition-all',
            'focus-within:bg-white focus-within:border-[var(--brand-primary)] focus-within:ring-4 focus-within:ring-[var(--brand-primary)]/10',
            'dark:bg-slate-900/70 dark:focus-within:bg-slate-900',
            error
              ? 'border-rose-500 ring-4 ring-rose-500/10'
              : 'border-slate-200/90 hover:border-slate-300/90 dark:border-slate-700 dark:hover:border-slate-600',
            props.disabled && 'opacity-60 bg-surface-muted'
          )}
        >
          {startAddon !== undefined && (
            <span className="flex shrink-0 items-center ps-3.5 text-ink-muted">{startAddon}</span>
          )}
          <input
            ref={ref}
            className={cn(
              'h-full w-full min-w-0 bg-transparent px-3.5 text-start text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none',
              startAddon !== undefined && 'ps-2',
              endAddon !== undefined && 'pe-2',
              className
            )}
            {...props}
          />
          {endAddon !== undefined && (
            <span className="flex shrink-0 items-center pe-3.5 text-ink-muted">{endAddon}</span>
          )}
        </div>
      );
    }

    return (
      <input
        ref={ref}
        className={cn(
          'flex h-11 w-full rounded-xl border bg-slate-50/70 px-3.5 py-2 text-start text-sm text-ink-primary transition-all',
          'placeholder:text-ink-muted',
          'hover:border-slate-300/90 focus:bg-white focus-visible:outline-none focus-visible:border-[var(--brand-primary)] focus-visible:ring-4 focus-visible:ring-[var(--brand-primary)]/10',
          'disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-60',
          'dark:bg-slate-900/70 dark:hover:border-slate-600 dark:focus:bg-slate-900',
          error
            ? 'border-rose-500 ring-4 ring-rose-500/10'
            : 'border-slate-200/90 dark:border-slate-700',
          className
        )}
        {...props}
      />
    );
  }
);

Input.displayName = 'Input';
