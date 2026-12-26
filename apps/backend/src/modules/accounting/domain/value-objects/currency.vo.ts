export class InvalidCurrencyError extends Error {
  constructor(code: unknown) {
    super(`Invalid currency code: ${String(code)}`);
  }
}

/** ISO 4217 codes known to the runtime's ICU data. */
const ISO_CODES: ReadonlySet<string> = new Set(
  Intl.supportedValuesOf('currency'),
);

/**
 * A valid ISO 4217 currency with its minor-unit exponent (GHS 2, JPY 0,
 * KWD 3). Whether the app accepts a currency is a separate policy
 * (`SUPPORTED_CURRENCIES`).
 */
export class Currency {
  private constructor(
    readonly code: string,
    readonly minorUnits: number,
  ) {}

  static isValidCode(code: unknown): code is string {
    return (
      typeof code === 'string' && /^[A-Z]{3}$/.test(code) && ISO_CODES.has(code)
    );
  }

  static of(code: string): Currency {
    if (!Currency.isValidCode(code)) throw new InvalidCurrencyError(code);
    const minorUnits =
      new Intl.NumberFormat('en', {
        style: 'currency',
        currency: code,
      }).resolvedOptions().maximumFractionDigits ?? 2;
    return new Currency(code, minorUnits);
  }

  equals(other: Currency): boolean {
    return this.code === other.code;
  }

  toString(): string {
    return this.code;
  }
}
