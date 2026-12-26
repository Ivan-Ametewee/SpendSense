import { describe, expect, it } from 'vitest';
import { bucketStart, buckets } from './buckets.js';

const p = (from: string, to: string) => ({
  from: new Date(from),
  to: new Date(to),
});
const keys = (bs: { key: string }[]) => bs.map((b) => b.key);

describe('buckets', () => {
  it('days cover the period exactly', () => {
    const bs = buckets(p('2026-12-30', '2027-01-02'), 'DAY');
    expect(keys(bs)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
    expect(bs.at(-1)!.to.toISOString()).toBe('2027-01-02T00:00:00.000Z');
  });

  it('weeks start on Monday; edge weeks are clipped to the period', () => {
    // 2026-12-01 is a Tuesday; 2026-11-30 the Monday before.
    const bs = buckets(p('2026-12-01', '2026-12-15'), 'WEEK');
    expect(keys(bs)).toEqual(['2026-11-30', '2026-12-07', '2026-12-14']);
    expect(bs[0].from.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(bs[2].to.toISOString()).toBe('2026-12-15T00:00:00.000Z');
  });

  it('months cross year ends', () => {
    expect(keys(buckets(p('2026-11-15', '2027-02-01'), 'MONTH'))).toEqual([
      '2026-11-01',
      '2026-12-01',
      '2027-01-01',
    ]);
  });

  it('consecutive buckets share boundaries without gaps', () => {
    const bs = buckets(p('2026-12-03T12:00:00Z', '2027-03-10'), 'MONTH');
    for (let i = 1; i < bs.length; i++)
      expect(bs[i].from).toEqual(bs[i - 1].to);
  });

  it('refuses empty periods and too many buckets', () => {
    expect(() => buckets(p('2027-01-01', '2027-01-01'), 'DAY')).toThrow(
      RangeError,
    );
    expect(() => buckets(p('2020-01-01', '2027-01-01'), 'DAY')).toThrow(
      RangeError,
    );
  });

  it('bucketStart handles Sundays as the end of the ISO week', () => {
    expect(
      bucketStart(new Date('2027-01-03T23:00:00Z'), 'WEEK').toISOString(),
    ).toBe('2026-12-28T00:00:00.000Z');
  });
});
