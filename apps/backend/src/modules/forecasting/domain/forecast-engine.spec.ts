import { describe, expect, it } from 'vitest';
import { forecastDays } from './forecast-engine.js';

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
