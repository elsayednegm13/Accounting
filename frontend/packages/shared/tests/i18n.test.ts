import { describe, expect, it } from 'vitest';
import {
  BUSINESS_TERMS,
  FORBIDDEN_ARABIC_TECHNICAL_TERMS,
  formatHumanDate,
  formatHumanDateTime,
  getInvoiceStatusLabel,
  getInvoiceTypeLabel,
  getPaymentMethodLabel,
  getTenantStatusLabel,
  tBusiness,
} from '../src/i18n';

describe('@accounting/shared strict business i18n & date formatters', () => {
  it('maps technical business concepts to pure Arabic and English business phrasing with zero forbidden jargon in Arabic', () => {
    expect(tBusiness('invoiceTypeB2B', 'ar')).toBe('فاتورة منشآت');
    expect(tBusiness('invoiceTypeB2C', 'ar')).toBe('فاتورة مبسطة');
    expect(tBusiness('eInvoicingTitle', 'ar')).toBe('الفوترة الإلكترونية المعتمدة');
    expect(tBusiness('eInvoicingQrLabel', 'ar')).toBe('رمز الاستجابة الضريبي');
    expect(tBusiness('activityLog', 'ar')).toBe('سجل المتابعة والملاحظات');
    expect(tBusiness('preImportValidation', 'ar')).toBe('الفحص المسبق للبيانات');
    expect(tBusiness('burnRate', 'ar')).toBe('معدل المصروف الشهري');
    expect(tBusiness('cashRunway', 'ar')).toBe('عمر السيولة المتوقع');
    expect(tBusiness('offline', 'ar')).toBe('العمل دون اتصال');
    expect(tBusiness('pointOfSale', 'ar')).toBe('نقاط البيع');
    expect(tBusiness('kitchenDisplay', 'ar')).toBe('شاشة المطبخ');

    expect(tBusiness('invoiceTypeB2B', 'en')).toBe('Business Invoice');
    expect(tBusiness('invoiceTypeB2C', 'en')).toBe('Simplified Invoice');
    expect(tBusiness('activityLog', 'en')).toBe('Activity & Follow-up Log');

    // Audit every Arabic entry in BUSINESS_TERMS against the forbidden technical terms list
    for (const [key, term] of Object.entries(BUSINESS_TERMS)) {
      for (const forbidden of FORBIDDEN_ARABIC_TECHNICAL_TERMS) {
        expect(term.ar, `Term "${key}" leaked "${forbidden}" in Arabic`).not.toContain(forbidden);
      }
      expect(term.ar.trim().length).toBeGreaterThan(0);
      expect(term.en.trim().length).toBeGreaterThan(0);
    }
  });

  it('translates invoice types, statuses, tenant states, and payment methods cleanly', () => {
    expect(getInvoiceTypeLabel('b2b', 'ar')).toBe('فاتورة منشآت');
    expect(getInvoiceTypeLabel('b2c', 'ar')).toBe('فاتورة مبسطة');
    expect(getInvoiceStatusLabel('partially_paid', 'ar')).toBe('مدفوعة جزئياً');
    expect(getInvoiceStatusLabel('paid', 'en')).toBe('Paid');
    expect(getTenantStatusLabel('trial', 'ar')).toBe('فترة تجريبية');
    expect(getPaymentMethodLabel('mada', 'ar')).toBe('بطاقة مدى');
  });

  it('formats ISO timestamps and YYYY-MM-DD dates into readable Arabic and English strings', () => {
    expect(formatHumanDate('2026-12-25', 'ar')).toBe('25 ديسمبر 2026');
    expect(formatHumanDate('2026-12-25', 'en')).toBe('Dec 25, 2026');

    expect(formatHumanDateTime('2026-12-25T21:22:14Z', 'ar', { timeZone: 'UTC' })).toBe(
      '25 ديسمبر 2026 — 09:22 م'
    );
    expect(formatHumanDateTime('2026-12-25T08:05:00Z', 'ar', { timeZone: 'UTC' })).toBe(
      '25 ديسمبر 2026 — 08:05 ص'
    );
    expect(formatHumanDateTime('2026-12-25T21:22:14Z', 'en', { timeZone: 'UTC' })).toBe(
      'Dec 25, 2026 — 09:22 PM'
    );

    expect(formatHumanDate(null, 'ar')).toBe('—');
    expect(formatHumanDateTime('invalid-date', 'en')).toBe('—');
  });
});
