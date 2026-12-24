import * as React from 'react';
import {
  formatFinancialAmount,
  toDecimal,
  type DecimalInput,
  type FormatFinancialAmountOptions,
} from '@accounting/shared';
import { cn } from '../../lib/cn';

export interface FinancialAmountProps
  extends Omit<React.HTMLAttributes<HTMLSpanElement>, 'children'>,
    FormatFinancialAmountOptions {
  amount: DecimalInput;
  /** Highlight positive values in green and negative values in red. */
  highlightSign?: boolean;
  /** Show an explicit "+" prefix on positive amounts. */
  showPositiveSign?: boolean;
}

/**
 * Mandatory financial typography component enforcing `tabular-nums` alignment
 * and directional isolation so negative signs render cleanly in both RTL and LTR.
 */
export function FinancialAmount({
  amount,
  currency = 'SAR',
  locale = 'ar-SA',
  decimals,
  showSymbol = true,
  useArabicDigits = false,
  highlightSign = false,
  showPositiveSign = false,
  className,
  ...props
}: FinancialAmountProps): React.JSX.Element {
  const numeric = toDecimal(amount);
  const isNegative = numeric.isNegative() && !numeric.isZero();
  const isPositive = numeric.isPositive() && !numeric.isZero();

  const formatted = formatFinancialAmount(numeric, {
    currency,
    locale,
    decimals,
    showSymbol,
    useArabicDigits,
  });

  const displayValue = showPositiveSign && isPositive ? `+${formatted}` : formatted;

  return (
    <span
      dir="ltr"
      data-amount-sign={isNegative ? 'negative' : isPositive ? 'positive' : 'zero'}
      className={cn(
        'inline-block font-medium tabular-nums [unicode-bidi:isolate] whitespace-nowrap',
        isNegative && 'text-red-600 dark:text-red-400',
        highlightSign && isPositive && 'text-emerald-600 dark:text-emerald-400',
        className
      )}
      {...props}
    >
      {displayValue}
    </span>
  );
}
