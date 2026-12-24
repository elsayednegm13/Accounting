import * as React from 'react';
import { cn } from '../../lib/cn';

export type BadgeVariant = 'default' | 'brand' | 'success' | 'warning' | 'danger' | 'info' | 'outline';

const BADGE_VARIANTS: Record<BadgeVariant, string> = {
  default: 'bg-surface-muted text-ink-primary border-transparent',
  brand: 'bg-brand-primary-soft text-brand-primary-soft-foreground border-transparent',
  success: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-transparent',
  warning: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-transparent',
  danger: 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300 border-transparent',
  info: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border-transparent',
  outline: 'bg-transparent text-ink-secondary border-edge-strong',
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

export function Badge({ variant = 'default', className, ...props }: BadgeProps): React.JSX.Element {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        BADGE_VARIANTS[variant],
        className
      )}
      {...props}
    />
  );
}
