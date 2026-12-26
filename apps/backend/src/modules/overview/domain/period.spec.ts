import { describe, expect, it } from 'vitest';
import {
  currentPeriod,
  daysPeriod,
  monthPeriod,
  previousPeriod,
} from './period.js';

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

describe('previousPeriod', () => {
  it('compares a month with the month before, whatever their lengths', () => {
    expect(iso(previousPeriod(monthPeriod(new Date('2027-03-15'))))).toEqual([
      '2027-02-01T00:00:00.000Z',
      '2027-03-01T00:00:00.000Z',
    ]);
    expect(iso(previousPeriod(monthPeriod(new Date('2027-01-15'))))).toEqual([
      '2026-12-01T00:00:00.000Z',
      '2027-01-01T00:00:00.000Z',
    ]);
  });

  it('compares a quarter with the quarter before', () => {
    const q = { from: new Date('2027-04-01'), to: new Date('2027-07-01') };
    expect(iso(previousPeriod(q))).toEqual([
      '2027-01-01T00:00:00.000Z',
      '2027-04-01T00:00:00.000Z',
    ]);
  });

  it('otherwise uses the same-length window just before', () => {
    const week = daysPeriod(new Date('2026-12-21'), new Date('2026-12-27'));
    expect(iso(previousPeriod(week))).toEqual([
      '2026-12-14T00:00:00.000Z',
      '2026-12-21T00:00:00.000Z',
    ]);
  });
});

describe('currentPeriod', () => {
  const at = new Date('2026-12-26T15:00:00Z'); // a Saturday
  it.each([
    ['WEEK', '2026-12-21T00:00:00.000Z', '2026-12-28T00:00:00.000Z'],
    ['MONTH', '2026-12-01T00:00:00.000Z', '2027-01-01T00:00:00.000Z'],
    ['QUARTER', '2026-10-01T00:00:00.000Z', '2027-01-01T00:00:00.000Z'],
    ['YEAR', '2026-01-01T00:00:00.000Z', '2027-01-01T00:00:00.000Z'],
  ] as const)('%s', (kind, from, to) => {
    expect(iso(currentPeriod(kind, at))).toEqual([from, to]);
  });

  it('a Sunday belongs to the week that started the Monday before', () => {
    expect(
      iso(currentPeriod('WEEK', new Date('2026-12-27T23:00:00Z')))[0],
    ).toBe('2026-12-21T00:00:00.000Z');
  });
});
