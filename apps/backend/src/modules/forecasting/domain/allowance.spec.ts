import { describe, expect, it } from 'vitest';
import {
  dailyAllowance,
  discretionaryFunds,
  fundsAfterCommitments,
  spendingAllowance,
  weeklyAllowance,
} from './allowance.js';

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

const DAY = 86_400_000;
const start = Date.UTC(2026, 11, 10); // 10 December
/** Balances per day from 10 Dec, with an inflow marker where income lands. */
const series = (balances: bigint[], incomeDays: number[] = []) => ({
  lowestProjectedBalance: balances.reduce((a, b) => (b < a ? b : a)),
  points: balances.map((b, i) => ({
    date: new Date(start + i * DAY),
    projectedInflow: incomeDays.includes(i) ? 1n : 0n,
    estimatedInflow: 0n,
    projectedOutflow: 0n,
    projectedBalance: b,
    events: [],
  })),
});

describe('dailyAllowance (5.5.3)', () => {
  it('architecture §10.6 example: GH₵1,500, rent GH₵1,000, buffer GH₵200, salary on the 25th', () => {
    // 150000 until rent on the 20th, then 50000 until salary on the 25th.
    const balances = Array.from({ length: 30 }, (_, i) =>
      i < 10 ? 150_000n : i < 15 ? 50_000n : 200_000n,
    );
    const a = dailyAllowance(series(balances, [15]), 20_000n);
    expect(a).toEqual({
      recommendedAmount: 2_000n, // GH₵300 over the 15 days to the 25th
      discretionaryFunds: 30_000n,
      days: 15,
      nextCriticalDate: new Date(start + 15 * DAY),
    });
  });

  it('without income in the forecast, spreads funds over the whole horizon', () => {
    const a = dailyAllowance(series(Array(7).fill(70_000n)), 0n);
    expect([a.days, a.recommendedAmount]).toEqual([7, 10_000n]);
    expect(a.nextCriticalDate).toEqual(new Date(start + 7 * DAY));
  });

  it('income arriving today does not end the period', () => {
    expect(dailyAllowance(series(Array(7).fill(7n), [0]), 0n).days).toBe(7);
  });

  it('is zero when there is nothing to spare, and rounds down', () => {
    expect(dailyAllowance(series([10n, -5n, 10n]), 0n).recommendedAmount).toBe(
      0n,
    );
    expect(dailyAllowance(series([10n, 10n, 10n]), 0n).recommendedAmount).toBe(
      3n,
    );
  });
});

describe('weeklyAllowance (5.5.4)', () => {
  it('is seven days of the same funds', () => {
    const a = weeklyAllowance(series(Array(30).fill(30_000n)), 0n);
    expect([a.days, a.recommendedAmount]).toEqual([30, 7_000n]);
  });

  it('never exceeds everything spare when money arrives within a week', () => {
    const a = weeklyAllowance(series(Array(30).fill(30_000n), [3]), 0n);
    expect([a.days, a.recommendedAmount]).toEqual([3, 30_000n]);
  });
});

describe('spendingAllowance (5.5.5)', () => {
  it('suggests nothing without an account to work from', () => {
    expect(
      spendingAllowance({ liquidAccounts: 0 }, series([0n, 0n]), 0n, 'DAILY'),
    ).toEqual({
      status: 'INSUFFICIENT_DATA',
      reason: 'NO_ACCOUNTS',
    });
  });

  it('says when nothing is spare', () => {
    const r = spendingAllowance(
      { liquidAccounts: 1 },
      series([5n, -5n]),
      0n,
      'DAILY',
    );
    expect(r).toMatchObject({
      status: 'NO_DISCRETIONARY_FUNDS',
      recommendedAmount: 0n,
    });
  });

  it('picks the daily or weekly amount', () => {
    const s = series(Array(14).fill(14_000n));
    expect(
      spendingAllowance({ liquidAccounts: 1 }, s, 0n, 'DAILY'),
    ).toMatchObject({
      status: 'VALID',
      recommendedAmount: 1_000n,
    });
    expect(
      spendingAllowance({ liquidAccounts: 1 }, s, 0n, 'WEEKLY'),
    ).toMatchObject({
      recommendedAmount: 7_000n,
    });
  });
});
