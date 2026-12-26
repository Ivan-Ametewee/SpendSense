/**
 * Currencies the app accepts, with their minor-unit exponent. The MVP
 * supports GHS only (database-schema.md §2.3); add entries here to extend.
 */
export const SUPPORTED_CURRENCIES = {
  GHS: { minorUnits: 2 },
} as const;

export type CurrencyCode = keyof typeof SUPPORTED_CURRENCIES;

export function isSupportedCurrency(code: string): code is CurrencyCode {
  return Object.hasOwn(SUPPORTED_CURRENCIES, code);
}
