/**
 * Zero-dependency, UTF-8 byte-accurate ZATCA Phase 1 TLV QR encoder & decoder.
 * Works identically in browsers (Offline POS PWA) and Node.js / Vitest environments.
 */

export interface ZatcaTlvPayload {
  /** Tag 1: Seller legal name (Arabic or English UTF-8) */
  sellerName: string;
  /** Tag 2: Seller 15-digit VAT Registration Number */
  vatNumber: string;
  /** Tag 3: Invoice issue timestamp in ISO-8601 format (e.g. 2026-12-25T10:30:00Z) */
  timestampIso: string;
  /** Tag 4: Invoice total including VAT (e.g. "115.00") */
  totalWithVat: string;
  /** Tag 5: Total VAT amount (e.g. "15.00") */
  vatTotal: string;
}

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder('utf-8', { fatal: true });

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function bytesToBase64(bytes: Uint8Array): string {
  let result = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] ?? 0;
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? (bytes[i + 1] ?? 0) : 0;
    const b2 = hasB2 ? (bytes[i + 2] ?? 0) : 0;

    const triplet = (b0 << 16) | (b1 << 8) | b2;
    result += BASE64_CHARS[(triplet >> 18) & 0x3f];
    result += BASE64_CHARS[(triplet >> 12) & 0x3f];
    result += hasB1 ? BASE64_CHARS[(triplet >> 6) & 0x3f] : '=';
    result += hasB2 ? BASE64_CHARS[triplet & 0x3f] : '=';
  }
  return result;
}

function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/\s+/g, '');
  if (clean.length % 4 !== 0) {
    throw new Error('Invalid Base64 TLV string length.');
  }

  let padding = 0;
  if (clean.endsWith('==')) padding = 2;
  else if (clean.endsWith('=')) padding = 1;

  const byteLen = (clean.length / 4) * 3 - padding;
  const output = new Uint8Array(byteLen);
  let outIdx = 0;

  for (let i = 0; i < clean.length; i += 4) {
    const c0 = BASE64_CHARS.indexOf(clean[i] ?? '');
    const c1 = BASE64_CHARS.indexOf(clean[i + 1] ?? '');
    const c2 = clean[i + 2] === '=' ? 0 : BASE64_CHARS.indexOf(clean[i + 2] ?? '');
    const c3 = clean[i + 3] === '=' ? 0 : BASE64_CHARS.indexOf(clean[i + 3] ?? '');

    if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) {
      throw new Error('Invalid Base64 character in ZATCA TLV QR.');
    }

    const triplet = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    if (outIdx < byteLen) output[outIdx++] = (triplet >> 16) & 0xff;
    if (outIdx < byteLen) output[outIdx++] = (triplet >> 8) & 0xff;
    if (outIdx < byteLen) output[outIdx++] = triplet & 0xff;
  }

  return output;
}

function encodeTlvField(tag: number, value: string): Uint8Array {
  const valueBytes = utf8Encoder.encode(value);
  if (valueBytes.length > 255) {
    throw new Error(`ZATCA TLV Tag ${tag} exceeds 255 UTF-8 bytes (${valueBytes.length} bytes).`);
  }
  const segment = new Uint8Array(2 + valueBytes.length);
  segment[0] = tag & 0xff;
  segment[1] = valueBytes.length & 0xff;
  segment.set(valueBytes, 2);
  return segment;
}

/**
 * Encode ZATCA Phase 1 mandatory 5 tags into a Base64 Tag-Length-Value string.
 */
export function encodeZatcaTlvQr(payload: ZatcaTlvPayload): string {
  const segments = [
    encodeTlvField(1, payload.sellerName),
    encodeTlvField(2, payload.vatNumber),
    encodeTlvField(3, payload.timestampIso),
    encodeTlvField(4, payload.totalWithVat),
    encodeTlvField(5, payload.vatTotal),
  ];

  const totalLen = segments.reduce((sum, seg) => sum + seg.length, 0);
  const combined = new Uint8Array(totalLen);
  let offset = 0;
  for (const seg of segments) {
    combined.set(seg, offset);
    offset += seg.length;
  }

  return bytesToBase64(combined);
}

/**
 * Decode a Base64 ZATCA TLV QR string back into its 5 structured fields.
 */
export function decodeZatcaTlvQr(base64: string): ZatcaTlvPayload {
  const bytes = base64ToBytes(base64);
  const tags = new Map<number, string>();

  let offset = 0;
  while (offset < bytes.length) {
    if (offset + 2 > bytes.length) {
      throw new Error('Truncated ZATCA TLV header.');
    }
    const tag = bytes[offset]!;
    const length = bytes[offset + 1]!;
    offset += 2;

    if (offset + length > bytes.length) {
      throw new Error(`Truncated ZATCA TLV value for Tag ${tag}.`);
    }

    const slice = bytes.subarray(offset, offset + length);
    tags.set(tag, utf8Decoder.decode(slice));
    offset += length;
  }

  return {
    sellerName: tags.get(1) ?? '',
    vatNumber: tags.get(2) ?? '',
    timestampIso: tags.get(3) ?? '',
    totalWithVat: tags.get(4) ?? '',
    vatTotal: tags.get(5) ?? '',
  };
}
