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
            'flex h-9 w-full items-center rounded-brand border bg-surface-card text-sm text-ink-primary transition-colors',
            'focus-within:outline-2 focus-within:outline-offset-0 focus-within:outline-brand-primary',
            error ? 'border-red-500' : 'border-edge-strong',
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
          'flex h-9 w-full rounded-brand border bg-surface-card px-3 py-1.5 text-start text-sm text-ink-primary transition-colors',
          'placeholder:text-ink-muted',
          'focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand-primary',
          'disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-60',
          error ? 'border-red-500' : 'border-edge-strong',
          className
        )}
        {...props}
      />
    );
  }
);

Input.displayName = 'Input';
