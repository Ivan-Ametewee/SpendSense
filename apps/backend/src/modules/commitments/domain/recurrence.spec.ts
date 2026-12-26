import { describe, expect, it } from 'vitest';
import { nthOccurrence, occurrencesBetween } from './recurrence.js';

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const days = (dates: Date[]) => dates.map((x) => x.toISOString().slice(0, 10));

describe('nthOccurrence', () => {
  it.each([
    ['DAILY', '2027-01-30', 3, '2027-02-02'],
    ['WEEKLY', '2027-01-01', 2, '2027-01-15'],
    ['BIWEEKLY', '2026-12-25', 1, '2027-01-08'],
    ['MONTHLY', '2027-01-15', 13, '2028-02-15'],
    ['QUARTERLY', '2027-11-30', 1, '2028-02-29'],
    ['YEARLY', '2028-02-29', 1, '2029-02-28'],
    ['YEARLY', '2028-02-29', 4, '2032-02-29'],
  ] as const)('%s from %s, n=%i → %s', (frequency, anchor, n, expected) => {
    expect(days([nthOccurrence(d(anchor), frequency, n)])).toEqual([expected]);
  });

  it('clamps month-end days without drifting', () => {
    const dates = [0, 1, 2, 3, 4].map((n) =>
      nthOccurrence(d('2027-01-31'), 'MONTHLY', n),
    );
    expect(days(dates)).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
      '2027-05-31',
    ]);
  });

  it('crosses year boundaries', () => {
    expect(days([nthOccurrence(d('2026-12-31'), 'MONTHLY', 2)])).toEqual([
      '2027-02-28',
    ]);
  });

  it('a one-time commitment only has its anchor', () => {
    expect(days([nthOccurrence(d('2027-01-15'), 'ONE_TIME', 0)])).toEqual([
      '2027-01-15',
    ]);
    expect(() => nthOccurrence(d('2027-01-15'), 'ONE_TIME', 1)).toThrow(
      RangeError,
    );
  });

  it('rejects negative or fractional n', () => {
    expect(() => nthOccurrence(d('2027-01-15'), 'MONTHLY', -1)).toThrow(
      RangeError,
    );
    expect(() => nthOccurrence(d('2027-01-15'), 'MONTHLY', 1.5)).toThrow(
      RangeError,
    );
  });
});

describe('occurrencesBetween', () => {
  it('lists the due dates in an inclusive window', () => {
    expect(
      days(
        occurrencesBetween(
          d('2027-01-01'),
          'WEEKLY',
          d('2027-01-08'),
          d('2027-01-29'),
        ),
      ),
    ).toEqual(['2027-01-08', '2027-01-15', '2027-01-22', '2027-01-29']);
  });

  it('returns nothing before the anchor', () => {
    expect(
      occurrencesBetween(
        d('2027-06-01'),
        'MONTHLY',
        d('2027-01-01'),
        d('2027-05-31'),
      ),
    ).toEqual([]);
  });

  it('includes a one-time commitment only inside the window', () => {
    expect(
      days(
        occurrencesBetween(
          d('2027-03-01'),
          'ONE_TIME',
          d('2027-01-01'),
          d('2027-12-31'),
        ),
      ),
    ).toEqual(['2027-03-01']);
    expect(
      occurrencesBetween(
        d('2027-03-01'),
        'ONE_TIME',
        d('2027-04-01'),
        d('2027-12-31'),
      ),
    ).toEqual([]);
  });

  it('caps the number of dates', () => {
    expect(
      occurrencesBetween(
        d('2027-01-01'),
        'DAILY',
        d('2027-01-01'),
        d('2030-01-01'),
        10,
      ),
    ).toHaveLength(10);
  });

  it('quarterly dates over two years', () => {
    expect(
      days(
        occurrencesBetween(
          d('2027-01-31'),
          'QUARTERLY',
          d('2027-01-01'),
          d('2027-12-31'),
        ),
      ),
    ).toEqual(['2027-01-31', '2027-04-30', '2027-07-31', '2027-10-31']);
  });
});
