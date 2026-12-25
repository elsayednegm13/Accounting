import * as React from 'react';
import { Slot, Slottable } from '@radix-ui/react-slot';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-brand-primary text-brand-primary-foreground hover:bg-brand-primary-hover shadow-xs',
  secondary:
    'bg-brand-primary-soft text-brand-primary-soft-foreground hover:opacity-90',
  outline:
    'border border-edge-strong bg-surface-card text-ink-primary hover:bg-surface-muted',
  ghost:
    'bg-transparent text-ink-primary hover:bg-surface-muted',
  destructive:
    'bg-red-600 text-white hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500 shadow-xs',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-9 px-4 text-sm gap-2',
  lg: 'h-11 px-5 text-sm gap-2',
  icon: 'h-9 w-9 p-0',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      disabled,
      asChild = false,
      className,
      children,
      type = 'button',
      ...props
    },
    ref
  ) => {
    const isDisabled = disabled || loading;
    const buttonClasses = cn(
      'inline-flex shrink-0 items-center justify-center rounded-brand font-medium whitespace-nowrap transition-colors',
      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary',
      'disabled:pointer-events-none disabled:opacity-55 data-[disabled]:pointer-events-none data-[disabled]:opacity-55 cursor-pointer',
      VARIANT_CLASSES[variant],
      SIZE_CLASSES[size],
      className
    );

    if (asChild) {
      if (loading) {
        return (
          <Slot
            ref={ref}
            aria-busy="true"
            aria-disabled="true"
            data-disabled=""
            className={buttonClasses}
            {...props}
          >
            <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
            <Slottable>{children}</Slottable>
          </Slot>
        );
      }

      return (
        <Slot
          ref={ref}
          aria-disabled={isDisabled || undefined}
          data-disabled={isDisabled ? '' : undefined}
          className={buttonClasses}
          {...props}
        >
          {children}
        </Slot>
      );
    }

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={buttonClasses}
        {...props}
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />}
        {children}
      </button>
    );
  }
);

Button.displayName = 'Button';
