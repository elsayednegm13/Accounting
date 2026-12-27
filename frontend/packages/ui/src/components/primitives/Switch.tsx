import * as React from 'react';
import { cn } from '../../lib/cn';

export interface SwitchProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  size?: 'sm' | 'md';
}

/**
 * Accessible brand-colored toggle switch replacing raw browser checkboxes.
 * Uses logical directional transforms so thumb motion reverses cleanly in RTL and LTR.
 */
export const Switch = React.forwardRef<HTMLButtonElement, SwitchProps>(
  ({ checked, onCheckedChange, disabled = false, size = 'md', className, onClick, ...props }, ref) => {
    const isSm = size === 'sm';

    return (
      <button
        ref={ref}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented && !disabled) {
            onCheckedChange(!checked);
          }
        }}
        className={cn(
          'relative inline-flex shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200',
          'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--brand-primary)]/20',
          'disabled:cursor-not-allowed disabled:opacity-50',
          isSm ? 'h-5 w-9' : 'h-6 w-11',
          checked
            ? 'bg-[var(--brand-primary)]'
            : 'bg-slate-300 dark:bg-slate-700',
          className
        )}
        {...props}
      >
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none inline-block rounded-full bg-white shadow-sm ring-0 transition-transform duration-200',
            isSm ? 'h-4 w-4' : 'h-5 w-5',
            checked
              ? isSm
                ? 'ltr:translate-x-4 rtl:-translate-x-4'
                : 'ltr:translate-x-5 rtl:-translate-x-5'
              : 'translate-x-0'
          )}
        />
      </button>
    );
  }
);

Switch.displayName = 'Switch';

export interface SwitchCardProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title' | 'onClick'> {
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  className?: string;
}

/**
 * Refined bordered settings card pairing title, helper description, and a brand-colored Switch.
 */
export function SwitchCard({
  title,
  description,
  icon,
  checked,
  onCheckedChange,
  disabled = false,
  id,
  className,
  ...props
}: SwitchCardProps): React.JSX.Element {
  const autoId = React.useId();
  const switchId = id ?? autoId;

  return (
    <div
      {...props}
      onClick={() => {
        if (!disabled) {
          onCheckedChange(!checked);
        }
      }}
      className={cn(
        'flex items-center justify-between gap-4 rounded-xl border px-4 py-3.5 transition-all select-none',
        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
        checked
          ? 'border-[var(--brand-primary)]/35 bg-[var(--brand-primary-soft)]/45 dark:bg-[var(--brand-primary)]/10'
          : 'border-slate-200/90 bg-slate-50/60 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-slate-700',
        className
      )}
    >
      <div className="flex min-w-0 items-start gap-3 text-start">
        {icon !== undefined && (
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-brand-primary shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-800 dark:ring-slate-700">
            {icon}
          </div>
        )}
        <div className="min-w-0">
          <label
            htmlFor={switchId}
            onClick={(e) => e.stopPropagation()}
            className="block cursor-pointer text-sm font-semibold text-ink-primary leading-snug"
          >
            {title}
          </label>
          {description !== undefined && (
            <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary">{description}</p>
          )}
        </div>
      </div>

      <Switch
        id={switchId}
        checked={checked}
        disabled={disabled}
        onClick={(e) => e.stopPropagation()}
        onCheckedChange={onCheckedChange}
      />
    </div>
  );
}
