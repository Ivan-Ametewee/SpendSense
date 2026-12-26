import { Currency } from './currency.vo.js';

export class CurrencyMismatchError extends Error {
  constructor(a: Currency, b: Currency) {
    super(`Currency mismatch: ${a.code} vs ${b.code}`);
  }
}

/**
 * An exact amount of money in integer minor units (e.g. pesewas) with its
 * currency. Only `bigint` amounts are accepted, so floating-point values can
 * never enter accounting arithmetic. Immutable.
 */
export class Money {
  private constructor(
    readonly amount: bigint,
    readonly currency: Currency,
  ) {}

  static of(amount: bigint, currency: string | Currency): Money {
    if (typeof amount !== 'bigint') {
      throw new TypeError('Money amounts must be bigint minor units');
    }
    return new Money(
      amount,
      typeof currency === 'string' ? Currency.of(currency) : currency,
    );
  }

  static zero(currency: string | Currency): Money {
    return Money.of(0n, currency);
  }

  /** Parses a decimal string of minor units, e.g. "2550" or "-100". */
  static parse(minorUnits: string, currency: string | Currency): Money {
    if (!/^-?\d+$/.test(minorUnits)) {
      throw new TypeError(`Invalid minor-unit amount: ${minorUnits}`);
    }
    return Money.of(BigInt(minorUnits), currency);
  }

  hasSameCurrency(other: Money): boolean {
    return this.currency.equals(other.currency);
  }

  assertSameCurrency(other: Money): void {
    if (!this.hasSameCurrency(other)) {
      throw new CurrencyMismatchError(this.currency, other.currency);
    }
  }

  isZero(): boolean {
    return this.amount === 0n;
  }

  isPositive(): boolean {
    return this.amount > 0n;
  }

  isNegative(): boolean {
    return this.amount < 0n;
  }

  /** Adds money of the same currency; no implicit conversion. */
  add(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.amount + other.amount, this.currency);
  }

  /** Subtracts money of the same currency; the result may be negative. */
  subtract(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.amount - other.amount, this.currency);
  }

  /** Sum of a list in one currency (zero for an empty list). */
  static sum(values: Money[], currency: string | Currency): Money {
    return values.reduce((total, m) => total.add(m), Money.zero(currency));
  }

  negate(): Money {
    return new Money(-this.amount, this.currency);
  }

  equals(other: Money): boolean {
    return this.hasSameCurrency(other) && this.amount === other.amount;
  }

  /** -1, 0 or 1. Throws on different currencies. */
  compareTo(other: Money): -1 | 0 | 1 {
    this.assertSameCurrency(other);
    return this.amount < other.amount ? -1 : this.amount > other.amount ? 1 : 0;
  }

  /** API representation: amount as a string (no JS precision loss). */
  toJSON(): { amount: string; currency: string } {
    return { amount: this.amount.toString(), currency: this.currency.code };
  }
}
