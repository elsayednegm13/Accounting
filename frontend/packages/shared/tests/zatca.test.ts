import { describe, expect, it } from 'vitest';
import { decodeZatcaTlvQr, encodeZatcaTlvQr } from '../src/zatca';

describe('ZATCA Phase 1 TLV QR Engine (@accounting/shared)', () => {
  it('encodes and decodes Arabic multi-byte UTF-8 seller names with exact byte lengths (round-trip)', () => {
    const input = {
      sellerName: 'شركة أفق للتجارة المحدودة',
      vatNumber: '310123456700003',
      timestampIso: '2026-12-25T10:30:00Z',
      totalWithVat: '1150.00',
      vatTotal: '150.00',
    };

    const base64 = encodeZatcaTlvQr(input);
    expect(base64).toMatch(/^[A-Za-z0-9+/]+=*$/);

    const decoded = decodeZatcaTlvQr(base64);
    expect(decoded).toEqual(input);
  });

  it('matches official ZATCA Phase 1 reference TLV vector byte-for-byte', () => {
    // Official ZATCA documentation sample:
    // Seller: "Bobs Records", VAT: "310122393500003", Date: "2022-04-25T15:30:00Z", Total: "1000.00", VAT: "150.00"
    const encoded = encodeZatcaTlvQr({
      sellerName: 'Bobs Records',
      vatNumber: '310122393500003',
      timestampIso: '2022-04-25T15:30:00Z',
      totalWithVat: '1000.00',
      vatTotal: '150.00',
    });

    expect(encoded).toBe(
      'AQxCb2JzIFJlY29yZHMCDzMxMDEyMjM5MzUwMDAwMwMUMjAyMi0wNC0yNVQxNTozMDowMFoEBzEwMDAuMDAFBjE1MC4wMA=='
    );

    const decoded = decodeZatcaTlvQr(encoded);
    expect(decoded.sellerName).toBe('Bobs Records');
    expect(decoded.vatNumber).toBe('310122393500003');
    expect(decoded.totalWithVat).toBe('1000.00');
    expect(decoded.vatTotal).toBe('150.00');
  });
});
