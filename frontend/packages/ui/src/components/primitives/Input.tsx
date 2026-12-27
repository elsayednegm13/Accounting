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
            'flex h-10 w-full items-center rounded-xl border bg-[var(--ui-surface)] text-sm text-ink-primary transition-all',
            'focus-within:border-brand-primary focus-within:ring-2 focus-within:ring-brand-primary/15',
            error ? 'border-rose-500 ring-2 ring-rose-500/15' : 'border-slate-300/90 dark:border-slate-700',
            props.disabled && 'opacity-60 bg-surface-muted'
          )}
        >
          {startAddon !== undefined && (
            <span className="flex shrink-0 items-center ps-3 text-ink-muted">{startAddon}</span>
          )}
          <input
            ref={ref}
            className={cn(
              'h-full w-full min-w-0 bg-transparent px-3 text-start text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none',
              startAddon !== undefined && 'ps-2',
              endAddon !== undefined && 'pe-2',
              className
            )}
            {...props}
          />
          {endAddon !== undefined && (
            <span className="flex shrink-0 items-center pe-3 text-ink-muted">{endAddon}</span>
          )}
        </div>
      );
    }

    return (
      <input
        ref={ref}
        className={cn(
          'flex h-10 w-full rounded-xl border bg-[var(--ui-surface)] px-3.5 py-2 text-start text-sm text-ink-primary transition-all',
          'placeholder:text-ink-muted',
          'focus-visible:outline-none focus-visible:border-brand-primary focus-visible:ring-2 focus-visible:ring-brand-primary/15',
          'disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-60',
          error ? 'border-rose-500 ring-2 ring-rose-500/15' : 'border-slate-300/90 dark:border-slate-700',
          className
        )}
        {...props}
      />
    );
  }
);

Input.displayName = 'Input';
