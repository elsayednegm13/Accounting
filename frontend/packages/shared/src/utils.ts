import type { GccCurrency } from './money';

export const GCC_CURRENCIES: ReadonlySet<GccCurrency> = new Set<GccCurrency>([
  'SAR',
  'AED',
  'KWD',
  'BHD',
  'QAR',
  'OMR',
  'USD',
]);

/**
 * Normalize an arbitrary currency string from API responses into a supported GCC/USD currency code.
 */
export function asGccCurrency(currency?: string | null): GccCurrency {
  const upper = (currency ?? '').trim().toUpperCase() as GccCurrency;
  return GCC_CURRENCIES.has(upper) ? upper : 'SAR';
}

/**
 * Mandatory platform-reserved subdomain handles forbidden for tenant workspaces (mirrors backend rule).
 */
export const RESERVED_SUBDOMAINS: readonly string[] = [
  'www',
  'api',
  'superadmin',
  'admin',
  'pos',
  'app',
  'mail',
  'support',
  'billing',
  'cdn',
  'ws',
  'status',
  'static',
] as const;

/**
 * Format a Date object as local YYYY-MM-DD (avoiding UTC midnight shift bugs from toISOString().slice(0,10)).
 */
export function formatLocalIsoDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
