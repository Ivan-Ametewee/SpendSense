export class InvalidCurrencyError extends Error {
  constructor(code: unknown) {
    super(`Invalid currency code: ${String(code)}`);
  }
}

/** An ISO 4217 currency code. */
export class Currency {
  private constructor(readonly code: string) {}

  static of(code: string): Currency {
    if (typeof code !== 'string' || !/^[A-Z]{3}$/.test(code)) {
      throw new InvalidCurrencyError(code);
    }
    return new Currency(code);
  }

  equals(other: Currency): boolean {
    return this.code === other.code;
  }

  toString(): string {
    return this.code;
  }
}
