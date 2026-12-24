import * as React from 'react';
import { Check, ChevronRight } from 'lucide-react';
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
 * Odoo-style document lifecycle status ribbon (e.g. Draft -> Posted -> Paid).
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
        'inline-flex flex-wrap items-center gap-1 rounded-brand border border-edge-subtle bg-surface-card p-1 shadow-xs',
        className
      )}
    >
      {steps.map((step, idx) => {
        const isCurrent = idx === currentIndex;
        const isCompleted = currentIndex >= 0 && idx < currentIndex;
        const isInteractive = Boolean(onStepClick);

        return (
          <li key={step.id} className="inline-flex items-center gap-1">
            {idx > 0 && (
              <ChevronRight
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 text-ink-muted rtl:rotate-180"
              />
            )}
            <button
              type="button"
              disabled={!isInteractive}
              aria-current={isCurrent ? 'step' : undefined}
              data-status-state={isCurrent ? 'current' : isCompleted ? 'completed' : 'upcoming'}
              onClick={isInteractive ? () => onStepClick?.(step.id) : undefined}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-[calc(var(--radius)-2px)] px-3 py-1 text-xs font-medium transition-colors',
                isInteractive && 'cursor-pointer',
                !isInteractive && 'cursor-default',
                isCurrent && 'bg-brand-primary text-brand-primary-foreground shadow-xs',
                isCompleted &&
                  'bg-brand-primary-soft text-brand-primary-soft-foreground',
                !isCurrent && !isCompleted && 'text-ink-muted'
              )}
            >
              {isCompleted && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
              <span>{step.label}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
