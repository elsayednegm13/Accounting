'use client';

import * as React from 'react';
import {
  formatFinancialAmount,
  SAUDI_RIYAL_SVG_PATHS,
  SAUDI_RIYAL_SVG_VIEWBOX,
  type DecimalInput,
  type GccCurrency,
} from '@accounting/shared';

export interface PriceDisplayProps {
  amount: DecimalInput;
  currency?: GccCurrency;
  locale?: string;
  decimals?: number;
  className?: string;
}

/**
 * Renders formatted financial amounts on the public marketing & checkout pages,
 * automatically displaying the official SAMA Saudi Riyal SVG whenever currency === 'SAR'
 * while preserving screen-reader text (`ر.س` / `SAR`) for accessibility.
 */
export function PriceDisplay({
  amount,
  currency = 'SAR',
  locale = 'ar',
  decimals,
  className,
}: PriceDisplayProps): React.JSX.Element {
  const isArabic = locale.toLowerCase().startsWith('ar');

  if (currency === 'SAR') {
    const numOnly = formatFinancialAmount(amount, {
      currency,
      locale,
      decimals,
      showSymbol: false,
    });

    return (
      <span
        dir="ltr"
        className={`inline-flex items-baseline gap-1 tabular-nums [unicode-bidi:isolate] whitespace-nowrap ${className ?? ''}`}
      >
        <span>{numOnly}</span>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox={SAUDI_RIYAL_SVG_VIEWBOX}
          role="img"
          aria-label="ريال سعودي"
          data-currency-symbol="SAR"
          className="inline-block h-[0.95em] w-auto align-[-0.12em] shrink-0 fill-current"
        >
          <path d={SAUDI_RIYAL_SVG_PATHS[0]} />
          <path d={SAUDI_RIYAL_SVG_PATHS[1]} />
        </svg>
        <span className="sr-only">{isArabic ? ' ر.س' : ' SAR'}</span>
      </span>
    );
  }

  return (
    <span dir="ltr" className={`inline-block tabular-nums [unicode-bidi:isolate] whitespace-nowrap ${className ?? ''}`}>
      {formatFinancialAmount(amount, { currency, locale, decimals })}
    </span>
  );
}
