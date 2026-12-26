import { describe, expect, it } from 'vitest';
import { daysPeriod, monthPeriod } from './period.js';

const iso = (p: { from: Date; to: Date }) => [
  p.from.toISOString(),
  p.to.toISOString(),
];

describe('periods', () => {
  it('includes the whole last day and nothing after it', () => {
    expect(
      iso(daysPeriod(new Date('2026-12-01'), new Date('2026-12-31'))),
    ).toEqual(['2026-12-01T00:00:00.000Z', '2027-01-01T00:00:00.000Z']);
  });

  it('a single day is a 24-hour period', () => {
    const p = daysPeriod(new Date('2027-02-28'), new Date('2027-02-28'));
    expect(p.to.getTime() - p.from.getTime()).toBe(86_400_000);
  });

  it('refuses an inverted range', () => {
    expect(() =>
      daysPeriod(new Date('2027-01-02'), new Date('2027-01-01')),
    ).toThrow(RangeError);
  });

  it('months, including year ends and February', () => {
    expect(iso(monthPeriod(new Date('2026-12-26T15:00:00Z')))).toEqual([
      '2026-12-01T00:00:00.000Z',
      '2027-01-01T00:00:00.000Z',
    ]);
    expect(monthPeriod(new Date('2028-02-10')).to.toISOString()).toBe(
      '2028-03-01T00:00:00.000Z',
    );
  });
});
