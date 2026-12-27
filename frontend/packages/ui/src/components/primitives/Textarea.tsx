import * as React from 'react';
import { cn } from '../../lib/cn';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: boolean;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, error = false, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        'flex min-h-24 w-full rounded-xl border bg-slate-50/70 px-3.5 py-2.5 text-start text-sm text-ink-primary transition-all',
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
  )
);

Textarea.displayName = 'Textarea';
