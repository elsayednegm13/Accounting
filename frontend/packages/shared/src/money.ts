import Decimal from 'decimal.js';

/**
 * Dedicated financial Decimal constructor configured with 28 digits of precision
 * and ZATCA-compliant ROUND_HALF_UP rounding. Never mutates global Decimal defaults.
 */
export const FinancialDecimal = Decimal.clone({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export type DecimalInput = string | number | Decimal;

export type DiscountType = 'none' | 'percentage' | 'fixed';

export type GccCurrency = 'SAR' | 'AED' | 'KWD' | 'BHD' | 'QAR' | 'OMR' | 'USD';

export type GccTaxCode =
  | 'VAT_15'
  | 'VAT_5'
  | 'VAT_10'
  | 'ZERO_RATED'
  | 'EXEMPT'
  | 'OUT_OF_SCOPE';

export interface GccTaxPreset {
  code: GccTaxCode;
  rate: string;
  exempt: boolean;
  labelAr: string;
  labelEn: string;
}

export const GCC_TAX_PRESETS: readonly GccTaxPreset[] = [
  { code: 'VAT_15', rate: '15.0000', exempt: false, labelAr: 'ضريبة القيمة المضافة 15%', labelEn: 'VAT 15% (KSA)' },
  { code: 'VAT_5', rate: '5.0000', exempt: false, labelAr: 'ضريبة القيمة المضافة 5%', labelEn: 'VAT 5% (UAE/Oman)' },
  { code: 'VAT_10', rate: '10.0000', exempt: false, labelAr: 'ضريبة القيمة المضافة 10%', labelEn: 'VAT 10% (Bahrain)' },
  { code: 'ZERO_RATED', rate: '0.0000', exempt: false, labelAr: 'خاضع بنسبة صفرية 0%', labelEn: 'Zero-Rated 0%' },
  { code: 'EXEMPT', rate: '0.0000', exempt: true, labelAr: 'معفى من الضريبة', labelEn: 'Tax Exempt' },
  { code: 'OUT_OF_SCOPE', rate: '0.0000', exempt: true, labelAr: 'خارج نطاق الضريبة', labelEn: 'Out of Scope' },
] as const;

export interface CurrencyConfig {
  code: GccCurrency;
  defaultDecimals: number;
  symbolAr: string;
  symbolEn: string;
  nameAr: string;
  nameEn: string;
}

export const CURRENCY_CONFIGS: Record<GccCurrency, CurrencyConfig> = {
  SAR: { code: 'SAR', defaultDecimals: 2, symbolAr: 'ر.س', symbolEn: 'SAR', nameAr: 'ريال سعودي', nameEn: 'Saudi Riyal' },
  AED: { code: 'AED', defaultDecimals: 2, symbolAr: 'د.إ', symbolEn: 'AED', nameAr: 'درهم إماراتي', nameEn: 'UAE Dirham' },
  KWD: { code: 'KWD', defaultDecimals: 3, symbolAr: 'د.ك', symbolEn: 'KWD', nameAr: 'دينار كويتي', nameEn: 'Kuwaiti Dinar' },
  BHD: { code: 'BHD', defaultDecimals: 3, symbolAr: 'د.ب', symbolEn: 'BHD', nameAr: 'دينار بحريني', nameEn: 'Bahraini Dinar' },
  QAR: { code: 'QAR', defaultDecimals: 2, symbolAr: 'ر.ق', symbolEn: 'QAR', nameAr: 'ريال قطري', nameEn: 'Qatari Riyal' },
  OMR: { code: 'OMR', defaultDecimals: 3, symbolAr: 'ر.ع', symbolEn: 'OMR', nameAr: 'ريال عماني', nameEn: 'Omani Rial' },
  USD: { code: 'USD', defaultDecimals: 2, symbolAr: '$', symbolEn: '$', nameAr: 'دولار أمريكي', nameEn: 'US Dollar' },
};

export const MONEY_STORAGE_SCALE = 4;

const ZERO = new FinancialDecimal(0);
const ONE = new FinancialDecimal(1);
const HUNDRED = new FinancialDecimal(100);

/**
 * Safely convert any numeric/string/Decimal input into a FinancialDecimal.
 * Blank or non-finite inputs safely fall back to 0 to keep live UI edits resilient.
 */
export function toDecimal(value: DecimalInput | null | undefined): Decimal {
  if (value instanceof Decimal) {
    return value.isFinite() ? new FinancialDecimal(value) : ZERO;
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? new FinancialDecimal(value.toString()) : ZERO;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '' || trimmed === '-' || trimmed === '.') {
      return ZERO;
    }
    try {
      const parsed = new FinancialDecimal(trimmed);
      return parsed.isFinite() ? parsed : ZERO;
    } catch {
      return ZERO;
    }
  }

  return ZERO;
}

export function roundDecimal(value: DecimalInput, scale: number = MONEY_STORAGE_SCALE): Decimal {
  return toDecimal(value).toDecimalPlaces(scale, Decimal.ROUND_HALF_UP);
}

export function formatDecimalFixed(value: DecimalInput, scale: number = MONEY_STORAGE_SCALE): string {
  return roundDecimal(value, scale).toFixed(scale);
}

export function addMoney(...values: ReadonlyArray<DecimalInput>): string {
  const sum = values.reduce<Decimal>((acc, val) => acc.plus(toDecimal(val)), ZERO);
  return formatDecimalFixed(sum, MONEY_STORAGE_SCALE);
}

export function subtractMoney(minuend: DecimalInput, subtrahend: DecimalInput): string {
  return formatDecimalFixed(toDecimal(minuend).minus(toDecimal(subtrahend)), MONEY_STORAGE_SCALE);
}

export interface LineItemInput {
  quantity: DecimalInput;
  unitPrice: DecimalInput;
  discountType?: DiscountType;
  discountValue?: DecimalInput;
  /** Tax rate as percentage (e.g., 15 for 15%, 5 for 5%, 0 for 0%). */
  taxRate?: DecimalInput;
  /** When true, unitPrice already includes VAT (standard for KSA Retail/F&B POS). */
  taxInclusive?: boolean;
  /** When true, forces tax rate to 0 regardless of taxRate value. */
  taxExempt?: boolean;
}

export interface LineItemCalculation {
  subtotal: string;
  discountAmount: string;
  taxableAmount: string;
  taxAmount: string;
  total: string;
  taxRate: string;
  decimals: {
    subtotal: Decimal;
    discountAmount: Decimal;
    taxableAmount: Decimal;
    taxAmount: Decimal;
    total: Decimal;
    taxRate: Decimal;
  };
}

/**
 * Calculate a single invoice / POS / journal line item with 4-decimal ROUND_HALF_UP precision.
 * Always preserves accounting invariants:
 *   1) subtotal - discountAmount === taxableAmount
 *   2) taxableAmount + taxAmount === total
 */
export function calculateLineItem(input: LineItemInput): LineItemCalculation {
  const quantity = Decimal.max(ZERO, toDecimal(input.quantity));
  const unitPrice = Decimal.max(ZERO, toDecimal(input.unitPrice));
  const discountType: DiscountType = input.discountType ?? 'none';
  const rawDiscount = Decimal.max(ZERO, toDecimal(input.discountValue));
  const effectiveTaxRate = input.taxExempt ? ZERO : Decimal.max(ZERO, toDecimal(input.taxRate));
  const taxRateRounded = roundDecimal(effectiveTaxRate, MONEY_STORAGE_SCALE);
  const taxFactor = taxRateRounded.div(HUNDRED);
  const taxInclusive = Boolean(input.taxInclusive);

  let subtotalD: Decimal;
  let discountD: Decimal;
  let taxableD: Decimal;
  let taxD: Decimal;
  let totalD: Decimal;

  if (!taxInclusive) {
    subtotalD = roundDecimal(quantity.mul(unitPrice), MONEY_STORAGE_SCALE);

    if (discountType === 'percentage') {
      const clampedPct = Decimal.min(HUNDRED, rawDiscount);
      discountD = roundDecimal(subtotalD.mul(clampedPct).div(HUNDRED), MONEY_STORAGE_SCALE);
    } else if (discountType === 'fixed') {
      discountD = roundDecimal(Decimal.min(subtotalD, rawDiscount), MONEY_STORAGE_SCALE);
    } else {
      discountD = ZERO;
    }

    taxableD = roundDecimal(subtotalD.minus(discountD), MONEY_STORAGE_SCALE);
    taxD = roundDecimal(taxableD.mul(taxFactor), MONEY_STORAGE_SCALE);
    totalD = roundDecimal(taxableD.plus(taxD), MONEY_STORAGE_SCALE);
  } else {
    const grossInclusive = roundDecimal(quantity.mul(unitPrice), MONEY_STORAGE_SCALE);

    let inclusiveDiscount: Decimal;
    if (discountType === 'percentage') {
      const clampedPct = Decimal.min(HUNDRED, rawDiscount);
      inclusiveDiscount = roundDecimal(grossInclusive.mul(clampedPct).div(HUNDRED), MONEY_STORAGE_SCALE);
    } else if (discountType === 'fixed') {
      inclusiveDiscount = roundDecimal(Decimal.min(grossInclusive, rawDiscount), MONEY_STORAGE_SCALE);
    } else {
      inclusiveDiscount = ZERO;
    }

    totalD = roundDecimal(grossInclusive.minus(inclusiveDiscount), MONEY_STORAGE_SCALE);

    if (taxFactor.gt(ZERO)) {
      const divisor = ONE.plus(taxFactor);
      subtotalD = roundDecimal(grossInclusive.div(divisor), MONEY_STORAGE_SCALE);
      taxableD = roundDecimal(totalD.div(divisor), MONEY_STORAGE_SCALE);
      discountD = roundDecimal(subtotalD.minus(taxableD), MONEY_STORAGE_SCALE);
      taxD = roundDecimal(totalD.minus(taxableD), MONEY_STORAGE_SCALE);
    } else {
      subtotalD = grossInclusive;
      discountD = inclusiveDiscount;
      taxableD = totalD;
      taxD = ZERO;
    }
  }

  return {
    subtotal: subtotalD.toFixed(MONEY_STORAGE_SCALE),
    discountAmount: discountD.toFixed(MONEY_STORAGE_SCALE),
    taxableAmount: taxableD.toFixed(MONEY_STORAGE_SCALE),
    taxAmount: taxD.toFixed(MONEY_STORAGE_SCALE),
    total: totalD.toFixed(MONEY_STORAGE_SCALE),
    taxRate: taxRateRounded.toFixed(MONEY_STORAGE_SCALE),
    decimals: {
      subtotal: subtotalD,
      discountAmount: discountD,
      taxableAmount: taxableD,
      taxAmount: taxD,
      total: totalD,
      taxRate: taxRateRounded,
    },
  };
}

export interface TaxBreakdownEntry {
  taxRate: string;
  taxableAmount: string;
  taxAmount: string;
  decimals: {
    taxRate: Decimal;
    taxableAmount: Decimal;
    taxAmount: Decimal;
  };
}

export interface DocumentTotalsCalculation {
  subtotal: string;
  discountAmount: string;
  taxableAmount: string;
  taxAmount: string;
  total: string;
  lines: LineItemCalculation[];
  taxBreakdown: TaxBreakdownEntry[];
  decimals: {
    subtotal: Decimal;
    discountAmount: Decimal;
    taxableAmount: Decimal;
    taxAmount: Decimal;
    total: Decimal;
  };
}

function isLineCalculation(item: LineItemInput | LineItemCalculation): item is LineItemCalculation {
  return 'decimals' in item && item.decimals !== undefined;
}

/**
 * Aggregate an entire invoice, quotation, or POS order without floating-point drift.
 */
export function calculateDocumentTotals(
  lines: ReadonlyArray<LineItemInput | LineItemCalculation>
): DocumentTotalsCalculation {
  const calculatedLines = lines.map((line) => (isLineCalculation(line) ? line : calculateLineItem(line)));

  let subtotalD = ZERO;
  let discountD = ZERO;
  let taxableD = ZERO;
  let taxD = ZERO;
  let totalD = ZERO;

  const breakdownMap = new Map<string, { rate: Decimal; taxable: Decimal; tax: Decimal }>();

  for (const line of calculatedLines) {
    subtotalD = subtotalD.plus(line.decimals.subtotal);
    discountD = discountD.plus(line.decimals.discountAmount);
    taxableD = taxableD.plus(line.decimals.taxableAmount);
    taxD = taxD.plus(line.decimals.taxAmount);
    totalD = totalD.plus(line.decimals.total);

    const existing = breakdownMap.get(line.taxRate);
    if (existing) {
      existing.taxable = existing.taxable.plus(line.decimals.taxableAmount);
      existing.tax = existing.tax.plus(line.decimals.taxAmount);
    } else {
      breakdownMap.set(line.taxRate, {
        rate: line.decimals.taxRate,
        taxable: line.decimals.taxableAmount,
        tax: line.decimals.taxAmount,
      });
    }
  }

  subtotalD = roundDecimal(subtotalD, MONEY_STORAGE_SCALE);
  discountD = roundDecimal(discountD, MONEY_STORAGE_SCALE);
  taxableD = roundDecimal(taxableD, MONEY_STORAGE_SCALE);
  taxD = roundDecimal(taxD, MONEY_STORAGE_SCALE);
  totalD = roundDecimal(totalD, MONEY_STORAGE_SCALE);

  const taxBreakdown: TaxBreakdownEntry[] = Array.from(breakdownMap.values())
    .sort((a, b) => b.rate.comparedTo(a.rate))
    .map((entry) => {
      const taxableRounded = roundDecimal(entry.taxable, MONEY_STORAGE_SCALE);
      const taxRounded = roundDecimal(entry.tax, MONEY_STORAGE_SCALE);
      return {
        taxRate: entry.rate.toFixed(MONEY_STORAGE_SCALE),
        taxableAmount: taxableRounded.toFixed(MONEY_STORAGE_SCALE),
        taxAmount: taxRounded.toFixed(MONEY_STORAGE_SCALE),
        decimals: {
          taxRate: entry.rate,
          taxableAmount: taxableRounded,
          taxAmount: taxRounded,
        },
      };
    });

  return {
    subtotal: subtotalD.toFixed(MONEY_STORAGE_SCALE),
    discountAmount: discountD.toFixed(MONEY_STORAGE_SCALE),
    taxableAmount: taxableD.toFixed(MONEY_STORAGE_SCALE),
    taxAmount: taxD.toFixed(MONEY_STORAGE_SCALE),
    total: totalD.toFixed(MONEY_STORAGE_SCALE),
    lines: calculatedLines,
    taxBreakdown,
    decimals: {
      subtotal: subtotalD,
      discountAmount: discountD,
      taxableAmount: taxableD,
      taxAmount: taxD,
      total: totalD,
    },
  };
}

export interface FormatFinancialAmountOptions {
  currency?: GccCurrency;
  locale?: string;
  decimals?: number;
  showSymbol?: boolean;
  /** Use Eastern Arabic-Indic digits (٠١٢٣). Defaults to false (Western digits for clear tabular alignment). */
  useArabicDigits?: boolean;
}

/**
 * Format any financial amount without ever converting through IEEE-754 float.
 * Supports GCC currencies (SAR, AED, KWD, BHD, QAR, OMR) and USD in Arabic & English locales.
 */
export function formatFinancialAmount(
  amount: DecimalInput,
  options: FormatFinancialAmountOptions = {}
): string {
  const currency: GccCurrency = options.currency ?? 'SAR';
  const currencyMeta = CURRENCY_CONFIGS[currency];
  const locale = options.locale ?? 'ar-SA';
  const isArabic = locale.toLowerCase().startsWith('ar');
  const decimals = options.decimals ?? currencyMeta.defaultDecimals;
  const showSymbol = options.showSymbol ?? true;
  const useArabicDigits = options.useArabicDigits ?? false;

  const decimalValue = roundDecimal(amount, decimals);
  const isNegative = decimalValue.isNegative() && !decimalValue.isZero();
  const absFixed = decimalValue.abs().toFixed(decimals);
  const parts = absFixed.split('.');
  const integerPart = parts[0] ?? '0';
  const fractionPart = parts[1] ?? '';

  const numberLocale = isArabic && !useArabicDigits ? 'en-US' : locale;
  const formattedInteger = new Intl.NumberFormat(numberLocale, {
    useGrouping: true,
    maximumFractionDigits: 0,
  }).format(BigInt(integerPart));

  let formattedFraction = fractionPart;
  if (isArabic && useArabicDigits && fractionPart.length > 0) {
    const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'] as const;
    formattedFraction = fractionPart
      .split('')
      .map((digit) => arabicDigits[Number(digit)] ?? digit)
      .join('');
  }

  const decimalSeparator = isArabic && useArabicDigits ? '٫' : '.';
  const unsignedNumber =
    decimals > 0 ? `${formattedInteger}${decimalSeparator}${formattedFraction}` : formattedInteger;
  const signedNumber = isNegative ? `-${unsignedNumber}` : unsignedNumber;

  if (!showSymbol) {
    return signedNumber;
  }

  if (currency === 'USD') {
    return isNegative ? `-$${unsignedNumber}` : `$${unsignedNumber}`;
  }

  const symbol = isArabic ? currencyMeta.symbolAr : currencyMeta.symbolEn;
  return `${signedNumber} ${symbol}`;
}
