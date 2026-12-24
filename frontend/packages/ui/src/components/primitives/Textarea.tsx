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
        'flex min-h-20 w-full rounded-brand border bg-surface-card px-3 py-2 text-start text-sm text-ink-primary transition-colors',
        'placeholder:text-ink-muted',
        'focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand-primary',
        'disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-60',
        error ? 'border-red-500' : 'border-edge-strong',
        className
      )}
      {...props}
    />
  )
);

Textarea.displayName = 'Textarea';
