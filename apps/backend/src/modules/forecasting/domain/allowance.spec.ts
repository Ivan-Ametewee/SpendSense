import { describe, expect, it } from 'vitest';
import { discretionaryFunds, fundsAfterCommitments } from './allowance.js';

describe('discretionaryFunds (5.5.1)', () => {
  it('is the lowest projected balance above the safety buffer', () => {
    expect(
      discretionaryFunds({ lowestProjectedBalance: 50_000n }, 20_000n),
    ).toBe(30_000n);
  });

  it('is zero when the forecast already reaches the buffer or a shortfall', () => {
    expect(
      discretionaryFunds({ lowestProjectedBalance: 20_000n }, 20_000n),
    ).toBe(0n);
    expect(discretionaryFunds({ lowestProjectedBalance: -5_000n }, 0n)).toBe(
      0n,
    );
  });
});

describe('fundsAfterCommitments (5.5.2)', () => {
  it('summarises commitments and income and keeps the tightest balance', () => {
    const point = (inflow: bigint, outflow: bigint, balance: bigint) => ({
      date: new Date(0),
      projectedInflow: inflow,
      estimatedInflow: 0n,
      projectedOutflow: outflow,
      projectedBalance: balance,
      events: [],
    });
    expect(
      fundsAfterCommitments({
        startingBalance: 150_000n,
        lowestProjectedBalance: 30_000n,
        points: [
          point(0n, 100_000n, 50_000n),
          point(0n, 20_000n, 30_000n),
          point(200_000n, 0n, 230_000n),
        ],
      }),
    ).toEqual({
      startingBalance: 150_000n,
      knownCommitments: 120_000n,
      countedIncome: 200_000n,
      remaining: 30_000n,
    });
  });
});
