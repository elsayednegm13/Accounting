import * as React from 'react';
import { Check } from 'lucide-react';
import { cn } from '../../lib/cn';

export interface StatusRibbonStep {
  id: string;
  label: string;
}

export interface StatusRibbonProps {
  steps: ReadonlyArray<StatusRibbonStep>;
  currentStepId: string;
  onStepClick?: (stepId: string) => void;
  className?: string;
}

/**
 * Elevated FinTech document lifecycle pipeline stepper (e.g. Draft -> Posted -> Partial -> Paid).
 * Features connected progress lines, circular state badges, and full RTL/LTR directionality.
 */
export function StatusRibbon({
  steps,
  currentStepId,
  onStepClick,
  className,
}: StatusRibbonProps): React.JSX.Element {
  const currentIndex = steps.findIndex((s) => s.id === currentStepId);

  return (
    <ol
      aria-label="Document status pipeline"
      className={cn(
        'flex w-full flex-wrap items-center gap-2 rounded-xl border border-edge-subtle/90 bg-surface-muted/40 px-3.5 py-2.5',
        className
      )}
    >
      {steps.map((step, idx) => {
        const isCurrent = idx === currentIndex;
        const isCompleted = currentIndex >= 0 && idx < currentIndex;
        const isInteractive = Boolean(onStepClick);
        const connectorActive = currentIndex >= 0 && idx <= currentIndex;

        return (
          <li
            key={step.id}
            className={cn(
              'flex items-center gap-2',
              idx < steps.length - 1 && 'flex-1 min-w-[96px]'
            )}
          >
            <button
              type="button"
              disabled={!isInteractive}
              aria-current={isCurrent ? 'step' : undefined}
              data-status-state={isCurrent ? 'current' : isCompleted ? 'completed' : 'upcoming'}
              onClick={isInteractive ? () => onStepClick?.(step.id) : undefined}
              className={cn(
                'inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold transition-all',
                isInteractive ? 'cursor-pointer' : 'cursor-default',
                isCurrent &&
                  'bg-brand-primary text-brand-primary-foreground shadow-sm ring-2 ring-brand-primary/20',
                isCompleted &&
                  'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-800/70',
                !isCurrent &&
                  !isCompleted &&
                  'bg-surface-card text-ink-muted ring-1 ring-edge-subtle'
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold tabular-nums',
                  isCurrent && 'bg-white/25 text-brand-primary-foreground',
                  isCompleted && 'bg-emerald-600 text-white dark:bg-emerald-500',
                  !isCurrent && !isCompleted && 'bg-surface-muted text-ink-muted'
                )}
              >
                {isCompleted ? <Check className="h-2.5 w-2.5 stroke-[3]" /> : idx + 1}
              </span>
              <span className="whitespace-nowrap">{step.label}</span>
            </button>

            {idx < steps.length - 1 && (
              <div
                aria-hidden="true"
                className={cn(
                  'hidden h-0.5 flex-1 rounded-full sm:block transition-colors',
                  connectorActive && idx < currentIndex
                    ? 'bg-emerald-500/70'
                    : isCurrent
                      ? 'bg-brand-primary/35'
                      : 'bg-edge-subtle'
                )}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
