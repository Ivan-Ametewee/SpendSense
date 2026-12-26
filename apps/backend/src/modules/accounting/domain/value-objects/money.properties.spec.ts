import { CurrencyMismatchError, Money } from './money.vo.js';

/** Deterministic pseudo-random bigints (no flaky seeds). */
function* amounts(count: number, seed = 42n): Generator<bigint> {
  let x = seed;
  for (let i = 0; i < count; i++) {
    x = (x * 6364136223846793005n + 1442695040888963407n) % 2n ** 63n;
    // Mix magnitudes: cents, cedis, and values beyond 2^53.
    const scale = [100n, 10_000_000n, 2n ** 60n][i % 3]!;
    yield (x % scale) - scale / 2n;
  }
}

const ghs = (n: bigint) => Money.of(n, 'GHS');

describe('Money arithmetic properties (Task 2.6.1)', () => {
  const values = [...amounts(300)];
  const pairs = values
    .slice(0, 150)
    .map((a, i) => [a, values[i + 150]!] as const);

  it('adds and subtracts exactly, like integer arithmetic', () => {
    for (const [a, b] of pairs) {
      expect(ghs(a).add(ghs(b)).amount).toBe(a + b);
      expect(ghs(a).subtract(ghs(b)).amount).toBe(a - b);
    }
  });

  it('is commutative and associative, with zero as identity', () => {
    for (const [a, b] of pairs) {
      const c = a ^ b;
      expect(
        ghs(a)
          .add(ghs(b))
          .equals(ghs(b).add(ghs(a))),
      ).toBe(true);
      expect(
        ghs(a)
          .add(ghs(b))
          .add(ghs(c))
          .equals(ghs(a).add(ghs(b).add(ghs(c)))),
      ).toBe(true);
      expect(ghs(a).add(Money.zero('GHS')).equals(ghs(a))).toBe(true);
    }
  });

  it('undoes addition with subtraction and negation', () => {
    for (const [a, b] of pairs) {
      expect(ghs(a).add(ghs(b)).subtract(ghs(b)).equals(ghs(a))).toBe(true);
      expect(ghs(a).add(ghs(a).negate()).isZero()).toBe(true);
    }
  });

  it('sums a list to the same total as folding', () => {
    const list = values.map(ghs);
    const folded = list.reduce((acc, m) => acc.add(m), Money.zero('GHS'));
    expect(Money.sum(list, 'GHS').equals(folded)).toBe(true);
    expect(Money.sum(list, 'GHS').amount).toBe(
      values.reduce((a, b) => a + b, 0n),
    );
  });

  it('orders consistently with the underlying integers', () => {
    for (const [a, b] of pairs) {
      const expected = a < b ? -1 : a > b ? 1 : 0;
      expect(ghs(a).compareTo(ghs(b))).toBe(expected);
    }
  });

  it('round-trips through its JSON form without losing precision', () => {
    for (const a of values) {
      const json = JSON.parse(JSON.stringify(ghs(a))) as {
        amount: string;
        currency: string;
      };
      expect(Money.parse(json.amount, json.currency).equals(ghs(a))).toBe(true);
    }
  });
});

describe('Currency mismatch rejection (Task 2.6.2)', () => {
  const g = Money.of(100n, 'GHS');
  const u = Money.of(100n, 'USD');

  it.each([
    ['add', () => g.add(u)],
    ['subtract', () => g.subtract(u)],
    ['compareTo', () => g.compareTo(u)],
    ['sum of mixed values', () => Money.sum([g, u], 'GHS')],
    ['sum in another currency', () => Money.sum([g], 'USD')],
  ])('rejects %s', (_label, op) => {
    expect(op).toThrow(CurrencyMismatchError);
  });

  it('never treats equal amounts in different currencies as equal', () => {
    expect(g.equals(u)).toBe(false);
  });
});
