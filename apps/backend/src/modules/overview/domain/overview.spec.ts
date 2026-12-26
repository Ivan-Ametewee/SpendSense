import { describe, expect, it } from 'vitest';
import { overviewFigures, type OverviewInputs } from './overview.js';

const base: OverviewInputs = {
  liquid: 250_000n,
  savings: 50_000n,
  otherAssets: 0n,
  owed: 100_000n,
  lent: 0n,
  billsDue: 60_000n,
  debtsDue: 20_000n,
  safetyBuffer: 30_000n,
  income: 500_000n,
  expenses: 350_000n,
};

describe('overviewFigures', () => {
  it('derives net worth, obligations and available funds', () => {
    expect(overviewFigures(base)).toMatchObject({
      netWorth: 200_000n,
      upcomingObligations: 80_000n,
      availableFunds: 170_000n,
      safetyBuffer: 30_000n,
    });
  });

  it('counts money lent and other assets in net worth, not in available funds', () => {
    const f = overviewFigures({ ...base, lent: 20_000n, otherAssets: 5_000n });
    expect([f.netWorth, f.availableFunds]).toEqual([225_000n, 170_000n]);
  });

  it('available funds can be negative when obligations exceed spendable money', () => {
    expect(overviewFigures({ ...base, liquid: 10_000n }).availableFunds).toBe(
      -70_000n,
    );
  });

  it('savings never reduce available funds or get counted twice', () => {
    const f = overviewFigures({ ...base, savings: 1_000_000n });
    expect(f.availableFunds).toBe(170_000n);
    expect(f.netWorth).toBe(1_150_000n);
  });
});
