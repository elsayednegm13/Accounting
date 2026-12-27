import * as React from 'react';
import { SAUDI_RIYAL_SVG_PATHS, SAUDI_RIYAL_SVG_VIEWBOX } from '@accounting/shared';
import { cn } from '../../lib/cn';

export interface SaudiRiyalSymbolProps extends React.SVGProps<SVGSVGElement> {
  /** Accessible label for screen readers. Defaults to official Arabic name. */
  label?: string;
}

/**
 * Official Saudi Riyal Currency Symbol (SAMA) vector SVG component.
 * Inherits current text color & scales proportionally to surrounding typography.
 */
export function SaudiRiyalSymbol({
  className,
  label = 'ريال سعودي',
  ...props
}: SaudiRiyalSymbolProps): React.JSX.Element {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={SAUDI_RIYAL_SVG_VIEWBOX}
      role="img"
      aria-label={label}
      data-currency-symbol="SAR"
      className={cn(
        'inline-block h-[0.95em] w-auto align-[-0.12em] shrink-0 fill-current',
        className
      )}
      {...props}
    >
      <path d={SAUDI_RIYAL_SVG_PATHS[0]} />
      <path d={SAUDI_RIYAL_SVG_PATHS[1]} />
    </svg>
  );
}
