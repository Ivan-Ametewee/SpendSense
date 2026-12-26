import type { Period } from './period.js';

export type Granularity = 'DAY' | 'WEEK' | 'MONTH';

/** One slice of a period. */
export interface Bucket extends Period {
  /** YYYY-MM-DD start of the calendar day, ISO week (Monday) or month. */
  key: string;
}

const DAY_MS = 86_400_000;
export const MAX_BUCKETS = 400;

/** Start (UTC) of the day, ISO week or month containing `at`. */
export function bucketStart(at: Date, granularity: Granularity): Date {
  const day = new Date(Math.floor(at.getTime() / DAY_MS) * DAY_MS);
  if (granularity === 'DAY') return day;
  if (granularity === 'WEEK') {
    const sinceMonday = (day.getUTCDay() + 6) % 7;
    return new Date(day.getTime() - sinceMonday * DAY_MS);
  }
  return new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), 1));
}

function next(start: Date, granularity: Granularity): Date {
  if (granularity === 'DAY') return new Date(start.getTime() + DAY_MS);
  if (granularity === 'WEEK') return new Date(start.getTime() + 7 * DAY_MS);
  return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
}

/**
 * Splits a period into consecutive day, week or month buckets that cover it
 * exactly: the first and last are clipped to the period. Keys are the
 * calendar starts, so a partial first week is still keyed by its Monday.
 */
export function buckets(period: Period, granularity: Granularity): Bucket[] {
  if (period.to <= period.from) throw new RangeError('Empty period');
  const result: Bucket[] = [];
  for (
    let start = bucketStart(period.from, granularity);
    start < period.to;
    start = next(start, granularity)
  ) {
    if (result.length === MAX_BUCKETS) {
      throw new RangeError(
        `More than ${MAX_BUCKETS} buckets; use a coarser granularity`,
      );
    }
    const end = next(start, granularity);
    result.push({
      key: start.toISOString().slice(0, 10),
      from: start < period.from ? period.from : start,
      to: end > period.to ? period.to : end,
    });
  }
  return result;
}
