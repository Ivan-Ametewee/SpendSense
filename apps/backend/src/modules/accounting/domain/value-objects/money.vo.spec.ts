import { InvalidCurrencyError } from './currency.vo.js';
import { CurrencyMismatchError, Money } from './money.vo.js';

describe('Money', () => {
  it('holds integer minor units with an explicit currency', () => {
    const m = Money.of(2_550n, 'GHS');
    expect(m.amount).toBe(2_550n);
    expect(m.currency.code).toBe('GHS');
    expect(m.toJSON()).toEqual({ amount: '2550', currency: 'GHS' });
  });

  it.each([25.5, 2550, Number.NaN, '2550'])(
    'refuses non-bigint amount %j (no floating point)',
    (amount) => {
      expect(() => Money.of(amount as never, 'GHS')).toThrow(TypeError);
    },
  );

  it('keeps precision beyond Number.MAX_SAFE_INTEGER', () => {
    const big = Money.parse('9007199254740993', 'GHS');
    expect(big.toJSON().amount).toBe('9007199254740993');
  });

  it.each(['25.50', '1e3', '', ' 1', '0x10'])(
    'rejects malformed minor-unit string %j',
    (s) => expect(() => Money.parse(s, 'GHS')).toThrow(TypeError),
  );

  it('detects currency mismatches', () => {
    const ghs = Money.of(100n, 'GHS');
    const usd = Money.of(100n, 'USD');
    expect(ghs.hasSameCurrency(usd)).toBe(false);
    expect(() => ghs.assertSameCurrency(usd)).toThrow(CurrencyMismatchError);
    expect(() => ghs.compareTo(usd)).toThrow(CurrencyMismatchError);
    expect(ghs.equals(usd)).toBe(false);
  });

  it('rejects badly formed currency codes', () => {
    expect(() => Money.of(1n, 'ghs')).toThrow(InvalidCurrencyError);
    expect(() => Money.of(1n, 'CEDI')).toThrow(InvalidCurrencyError);
  });

  it('compares, negates and reports sign', () => {
    const a = Money.of(100n, 'GHS');
    expect(a.compareTo(Money.of(50n, 'GHS'))).toBe(1);
    expect(a.negate().amount).toBe(-100n);
    expect(a.negate().isNegative()).toBe(true);
    expect(Money.zero('GHS').isZero()).toBe(true);
    expect(a.isPositive()).toBe(true);
  });
});

describe('Money addition', () => {
  it('adds compatible values exactly', () => {
    const total = Money.of(2_550n, 'GHS').add(Money.of(150_000n, 'GHS'));
    expect(total.equals(Money.of(152_550n, 'GHS'))).toBe(true);
  });

  it('does not mutate its operands', () => {
    const a = Money.of(1n, 'GHS');
    a.add(Money.of(2n, 'GHS'));
    expect(a.amount).toBe(1n);
  });

  it('refuses to add different currencies', () => {
    expect(() => Money.of(1n, 'GHS').add(Money.of(1n, 'USD'))).toThrow(
      CurrencyMismatchError,
    );
  });

  it('sums lists, including an empty list', () => {
    expect(
      Money.sum([Money.of(1n, 'GHS'), Money.of(2n, 'GHS')], 'GHS').amount,
    ).toBe(3n);
    expect(Money.sum([], 'GHS').isZero()).toBe(true);
    expect(() => Money.sum([Money.of(1n, 'USD')], 'GHS')).toThrow(
      CurrencyMismatchError,
    );
  });
});

describe('Money subtraction', () => {
  it('subtracts compatible values exactly', () => {
    expect(
      Money.of(500_000n, 'GHS').subtract(Money.of(120_050n, 'GHS')).amount,
    ).toBe(379_950n);
  });

  it('can go negative (e.g. a projected shortfall)', () => {
    expect(Money.of(100n, 'GHS').subtract(Money.of(350n, 'GHS')).amount).toBe(
      -250n,
    );
  });

  it('is exact where floating point is not (0.3 - 0.1)', () => {
    expect(Money.of(30n, 'GHS').subtract(Money.of(10n, 'GHS')).amount).toBe(
      20n,
    );
  });

  it('refuses to subtract different currencies', () => {
    expect(() => Money.of(1n, 'GHS').subtract(Money.of(1n, 'USD'))).toThrow(
      CurrencyMismatchError,
    );
  });
});
