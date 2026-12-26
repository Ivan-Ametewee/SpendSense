import { describe, expect, it } from 'vitest';
import { debtStatus, outstandingAmount } from './debt-outstanding.js';

const p = (amount: bigint, interestAmount = 0n, feeAmount = 0n) => ({
  amount,
  interestAmount,
  feeAmount,
});

describe('outstandingAmount', () => {
  it('is the principal with no payments', () => {
    expect(outstandingAmount(200_000n, [])).toBe(200_000n);
  });

  it('only principal parts reduce it, not interest or fees', () => {
    expect(
      outstandingAmount(200_000n, [p(50_000n, 4_000n, 1_000n), p(10_000n)]),
    ).toBe(145_000n);
  });

  it('a fee-only payment leaves it unchanged', () => {
    expect(outstandingAmount(1_000n, [p(300n, 0n, 300n)])).toBe(1_000n);
  });

  it('never goes below zero', () => {
    expect(outstandingAmount(1_000n, [p(1_000n), p(5n)])).toBe(0n);
  });
});

describe('debtStatus', () => {
  it.each([
    ['ACTIVE', 100n, 100n, 'ACTIVE'],
    ['ACTIVE', 100n, 40n, 'PARTIALLY_PAID'],
    ['PARTIALLY_PAID', 100n, 0n, 'SETTLED'],
    ['SETTLED', 100n, 30n, 'PARTIALLY_PAID'], // a payment was reversed
    ['CANCELLED', 100n, 100n, 'CANCELLED'],
  ] as const)(
    'stored %s, principal %s, outstanding %s → %s',
    (stored, principal, out, expected) => {
      expect(debtStatus(stored, principal, out)).toBe(expected);
    },
  );
});
