import { describe, expect, it } from 'vitest';
import {
  addMoney,
  calculateDocumentTotals,
  calculateLineItem,
  formatFinancialAmount,
  subtractMoney,
} from '../src/money';

describe('@accounting/shared money engine (decimal.js precision)', () => {
  it('avoids IEEE-754 floating-point drift (0.1 + 0.2 === "0.3000")', () => {
    expect(addMoney('0.1', '0.2')).toBe('0.3000');
    expect(addMoney(0.1, 0.2)).toBe('0.3000');
    expect(subtractMoney('0.3', '0.1')).toBe('0.2000');

    const totals = calculateDocumentTotals([
      { quantity: '1', unitPrice: '0.1', taxRate: '0' },
      { quantity: '1', unitPrice: '0.2', taxRate: '0' },
    ]);

    expect(totals.subtotal).toBe('0.3000');
    expect(totals.total).toBe('0.3000');
    expect(totals.decimals.total.toFixed(4)).toBe('0.3000');
  });

  it('calculates 15% KSA VAT accurately in tax-exclusive mode with percentage discount', () => {
    const line = calculateLineItem({
      quantity: '3',
      unitPrice: '100',
      discountType: 'percentage',
      discountValue: '10',
      taxRate: '15',
      taxInclusive: false,
    });

    // subtotal = 300, discount = 30, taxable = 270, VAT 15% = 40.5, total = 310.5
    expect(line.subtotal).toBe('300.0000');
    expect(line.discountAmount).toBe('30.0000');
    expect(line.taxableAmount).toBe('270.0000');
    expect(line.taxAmount).toBe('40.5000');
    expect(line.total).toBe('310.5000');
    expect(line.decimals.taxableAmount.plus(line.decimals.taxAmount).toFixed(4)).toBe(line.total);
  });

  it('calculates 15% KSA VAT accurately in tax-inclusive mode (POS pricing)', () => {
    const line = calculateLineItem({
      quantity: '1',
      unitPrice: '115',
      taxRate: '15',
      taxInclusive: true,
    });

    expect(line.subtotal).toBe('100.0000');
    expect(line.discountAmount).toBe('0.0000');
    expect(line.taxableAmount).toBe('100.0000');
    expect(line.taxAmount).toBe('15.0000');
    expect(line.total).toBe('115.0000');

    // Repeating decimal case: 100 inclusive of 15% VAT
    const repeating = calculateLineItem({
      quantity: '1',
      unitPrice: '100',
      taxRate: '15',
      taxInclusive: true,
    });
    // 100 / 1.15 = 86.9565217... -> 86.9565; tax = 100 - 86.9565 = 13.0435
    expect(repeating.taxableAmount).toBe('86.9565');
    expect(repeating.taxAmount).toBe('13.0435');
    expect(repeating.total).toBe('100.0000');
    expect(
      repeating.decimals.taxableAmount.plus(repeating.decimals.taxAmount).toFixed(4)
    ).toBe('100.0000');
  });

  it('handles fixed discounts, tax-inclusive discounts, and clamps excessive discounts safely', () => {
    const fixedExclusive = calculateLineItem({
      quantity: '2',
      unitPrice: '250',
      discountType: 'fixed',
      discountValue: '50',
      taxRate: '5',
      taxInclusive: false,
    });

    // subtotal 500 - 50 = 450; 5% VAT = 22.5; total = 472.5
    expect(fixedExclusive.subtotal).toBe('500.0000');
    expect(fixedExclusive.discountAmount).toBe('50.0000');
    expect(fixedExclusive.taxableAmount).toBe('450.0000');
    expect(fixedExclusive.taxAmount).toBe('22.5000');
    expect(fixedExclusive.total).toBe('472.5000');

    const clampedDiscount = calculateLineItem({
      quantity: '1',
      unitPrice: '100',
      discountType: 'fixed',
      discountValue: '999',
      taxRate: '15',
    });

    expect(clampedDiscount.discountAmount).toBe('100.0000');
    expect(clampedDiscount.taxableAmount).toBe('0.0000');
    expect(clampedDiscount.taxAmount).toBe('0.0000');
    expect(clampedDiscount.total).toBe('0.0000');
  });

  it('aggregates multiple GCC tax rates (15%, 5%, 0%, exempt) cleanly without rounding drift', () => {
    const doc = calculateDocumentTotals([
      { quantity: '2', unitPrice: '19.99', discountType: 'none', taxRate: '15' },
      { quantity: '3', unitPrice: '33.33', discountType: 'fixed', discountValue: '9.99', taxRate: '5' },
      { quantity: '5', unitPrice: '10', taxRate: '0' },
      { quantity: '1', unitPrice: '200', taxRate: '15', taxExempt: true },
    ]);

    // Line 1: 39.98, VAT 15% = 5.9970, Total = 45.9770
    // Line 2: 99.99 - 9.99 = 90.00, VAT 5% = 4.5000, Total = 94.5000
    // Line 3: 50.00, VAT 0% = 0.0000, Total = 50.0000
    // Line 4: 200.00, Exempt -> 0.0000, Total = 200.0000
    expect(doc.subtotal).toBe('389.9700');
    expect(doc.discountAmount).toBe('9.9900');
    expect(doc.taxableAmount).toBe('379.9800');
    expect(doc.taxAmount).toBe('10.4970');
    expect(doc.total).toBe('390.4770');
    expect(doc.taxBreakdown).toHaveLength(3);
    expect(doc.taxBreakdown[0]?.taxRate).toBe('15.0000');
    expect(doc.taxBreakdown[1]?.taxRate).toBe('5.0000');
    expect(doc.taxBreakdown[2]?.taxRate).toBe('0.0000');
  });

  it('formats GCC currencies and USD properly in Arabic and English locales', () => {
    expect(formatFinancialAmount('12345.678', { currency: 'SAR', locale: 'ar-SA' })).toBe('12,345.68 ر.س');
    expect(formatFinancialAmount('12345.678', { currency: 'SAR', locale: 'en-US' })).toBe('12,345.68 SAR');
    expect(formatFinancialAmount('99.1236', { currency: 'KWD', locale: 'ar-SA' })).toBe('99.124 د.ك');
    expect(formatFinancialAmount('450.5', { currency: 'AED', locale: 'en-US' })).toBe('450.50 AED');
    expect(formatFinancialAmount('-1250.5', { currency: 'USD', locale: 'en-US' })).toBe('-$1,250.50');
    expect(formatFinancialAmount('10.1234', { currency: 'OMR', locale: 'en-US' })).toBe('10.123 OMR');
    expect(formatFinancialAmount('5.2', { currency: 'BHD', locale: 'ar-SA' })).toBe('5.200 د.ب');
    expect(formatFinancialAmount('75', { currency: 'QAR', locale: 'ar-SA' })).toBe('75.00 ر.ق');
  });
});
