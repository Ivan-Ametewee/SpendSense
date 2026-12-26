import { HttpStatus } from '@nestjs/common';
import { AppException } from '../exceptions/app.exception.js';
import { ErrorCode } from '../exceptions/error-codes.js';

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

/** Throws 400 INVALID_CURRENCY unless the currency is supported. */
export function assertSupportedCurrency(
  code: string,
  field = 'currency',
): void {
  if (!isSupportedCurrency(code)) {
    throw new AppException(
      ErrorCode.INVALID_CURRENCY,
      'That currency is not supported yet.',
      HttpStatus.BAD_REQUEST,
      [
        {
          field,
          message: `Supported currencies: ${Object.keys(SUPPORTED_CURRENCIES).join(', ')}.`,
        },
      ],
    );
  }
}
