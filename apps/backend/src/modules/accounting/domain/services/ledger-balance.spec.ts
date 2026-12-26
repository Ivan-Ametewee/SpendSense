import { signedBalance } from './ledger-balance.js';

describe('signedBalance', () => {
  it.each([
    ['DEBIT', 500n, 200n, 300n],
    ['DEBIT', 200n, 500n, -300n],
    ['CREDIT', 200n, 500n, 300n],
    ['CREDIT', 500n, 200n, -300n],
    ['DEBIT', 0n, 0n, 0n],
  ] as const)(
    '%s normal, debits %d, credits %d -> %d',
    (nb, d, c, expected) => {
      expect(signedBalance(nb, d, c)).toBe(expected);
    },
  );
});
