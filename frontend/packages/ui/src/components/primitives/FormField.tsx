import * as React from 'react';
import { cn } from '../../lib/cn';

export interface FormFieldProps {
  label: React.ReactNode;
  htmlFor?: string;
  required?: boolean;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

/**
 * Consistent FinTech form field wrapper providing refined label typography,
 * required indicator, optional helper hint, and inline validation message.
 */
export function FormField({
  label,
  htmlFor,
  required = false,
  hint,
  error,
  icon,
  badge,
  className,
  children,
}: FormFieldProps): React.JSX.Element {
  return (
    <div className={cn('flex flex-col text-start', className)}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <label
            htmlFor={htmlFor}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            {icon !== undefined && <span className="text-ink-muted">{icon}</span>}
            <span>{label}</span>
          </label>
          {required && (
            <span className="text-xs font-semibold text-rose-500" aria-hidden="true">
              *
            </span>
          )}
        </div>
        {badge !== undefined && <div className="shrink-0">{badge}</div>}
      </div>

      {children}

      {error ? (
        <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-[11px] leading-relaxed text-ink-muted">{hint}</p>
      ) : null}
    </div>
  );
}
