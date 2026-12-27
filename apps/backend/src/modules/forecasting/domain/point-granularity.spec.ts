import { describe, expect, it } from 'vitest';
import { pointsAt } from './point-granularity.js';

const DAY = 86_400_000;
// Wed 2026-12-30 .. Tue 2027-01-12 (14 days); 10 out each day, 100 in on day 6.
const daily = Array.from({ length: 14 }, (_, i) => ({
  date: new Date(Date.UTC(2026, 11, 30) + i * DAY),
  projectedInflow: i === 6 ? 100n : 0n,
  estimatedInflow: i === 6 ? 100n : 0n,
  projectedOutflow: 10n,
  projectedBalance: 1000n - 10n * BigInt(i + 1) + (i >= 6 ? 100n : 0n),
}));

describe('pointsAt', () => {
  it('DAILY returns the points unchanged', () => {
    expect(pointsAt(daily, 'DAILY')).toEqual(daily);
  });

  it('WEEKLY sums flows per ISO week and keeps the end-of-week balance', () => {
    expect(
      pointsAt(daily, 'WEEKLY').map((p) => [
        p.date.toISOString().slice(0, 10),
        p.projectedInflow,
        p.projectedOutflow,
        p.projectedBalance,
      ]),
    ).toEqual([
      ['2026-12-30', 0n, 50n, 950n], // Wed..Sun
      ['2027-01-04', 100n, 70n, 980n],
      ['2027-01-11', 0n, 20n, 960n],
    ]);
  });

  it('MONTHLY splits at the month end', () => {
    expect(
      pointsAt(daily, 'MONTHLY').map((p) => [
        p.projectedOutflow,
        p.projectedBalance,
      ]),
    ).toEqual([
      [20n, 980n],
      [120n, 960n],
    ]);
  });
});
