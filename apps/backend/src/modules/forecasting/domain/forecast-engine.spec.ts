import { describe, expect, it } from 'vitest';
import {
  forecastDays,
  forecastInputFromSnapshot,
  openingBalance,
} from './forecast-engine.js';

const iso = (d: Date) => d.toISOString().slice(0, 10);

describe('forecastDays (5.3.1)', () => {
  it('gives horizonDays consecutive days from the start day', () => {
    const days = forecastDays(new Date('2026-12-30T00:00:00Z'), 7);
    expect(days.map(iso)).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
      '2027-01-04',
      '2027-01-05',
    ]);
  });

  it('starts on the calendar day of a mid-day start time', () => {
    expect(iso(forecastDays(new Date('2026-12-30T18:45:00Z'), 30)[29])).toBe(
      '2027-01-28',
    );
  });
});

describe('openingBalance (5.3.2)', () => {
  it('sums the captured account balances', () => {
    expect(
      openingBalance({
        totalLiquidAssets: 268_000n,
        accounts: [{ balance: 250_000n }, { balance: 18_000n }],
      }),
    ).toBe(268_000n);
    expect(openingBalance({ totalLiquidAssets: 0n, accounts: [] })).toBe(0n);
  });

  it('refuses an inconsistent snapshot', () => {
    expect(() =>
      openingBalance({ totalLiquidAssets: 1n, accounts: [{ balance: 2n }] }),
    ).toThrow(/do not add up/);
  });
});

describe('forecastInputFromSnapshot', () => {
  it('maps events with income as inflows and everything else as outflows', () => {
    const event = (
      eventType: 'EXPECTED_INCOME' | 'COMMITMENT' | 'DEBT_REPAYMENT',
    ) => ({
      eventType,
      amount: 100n,
      currency: 'GHS',
      eventDate: new Date('2027-01-02T00:00:00Z'),
      status: 'EXPECTED' as const,
      confidence: null,
      sourceId: 'x',
    });
    const input = forecastInputFromSnapshot(
      {
        currency: 'GHS',
        totalLiquidAssets: 5n,
        accounts: [{ balance: 5n }],
        events: [
          event('EXPECTED_INCOME'),
          event('COMMITMENT'),
          event('DEBT_REPAYMENT'),
        ],
      },
      new Date('2026-12-30T15:00:00Z'),
      30,
    );
    expect(input.startDate.toISOString()).toBe('2026-12-30T00:00:00.000Z');
    expect(input.openingBalance).toBe(5n);
    expect(input.events.map((e) => e.direction)).toEqual([
      'INFLOW',
      'OUTFLOW',
      'OUTFLOW',
    ]);
  });
});
