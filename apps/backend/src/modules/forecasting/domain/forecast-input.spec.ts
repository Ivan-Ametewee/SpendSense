import { describe, expect, it } from 'vitest';
import { forecastInputProblems, type ForecastInput } from './forecast-input.js';

const day = (d: string) => new Date(`${d}T00:00:00Z`);
const input = (over: Partial<ForecastInput> = {}): ForecastInput => ({
  currency: 'GHS',
  startDate: day('2026-12-27'),
  horizonDays: 30,
  openingBalance: 250_000n,
  events: [
    {
      type: 'COMMITMENT',
      direction: 'OUTFLOW',
      amount: 100_000n,
      currency: 'GHS',
      date: day('2027-01-01'),
      status: 'EXPECTED',
      confidence: null,
      sourceId: null,
      description: 'Rent',
    },
  ],
  ...over,
});

describe('forecastInputProblems', () => {
  it('accepts a valid input', () => {
    expect(forecastInputProblems(input())).toEqual([]);
  });

  it('rejects unsupported horizons, partial days, bad amounts and currencies', () => {
    const e = input().events[0];
    expect(
      forecastInputProblems(
        input({
          horizonDays: 45 as never,
          startDate: new Date('2026-12-27T10:00:00Z'),
          events: [
            { ...e, amount: 0n },
            { ...e, currency: 'USD' },
            { ...e, date: new Date('2027-01-01T05:00:00Z') },
          ],
        }),
      ),
    ).toEqual([
      'horizonDays must be one of 7, 14, 30, 60, 90',
      'startDate must be a UTC calendar day',
      'events[0].amount must be positive',
      'events[1].currency must be GHS',
      'events[2].date must be a UTC calendar day',
    ]);
  });
});
