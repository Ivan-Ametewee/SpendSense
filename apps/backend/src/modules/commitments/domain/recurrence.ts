import type { SupportedFrequency } from '../dto/create-commitment.dto.js';

const DAY_MS = 86_400_000;

/** Step of each frequency: a number of days or of calendar months. */
const STEP: Record<
  Exclude<SupportedFrequency, 'ONE_TIME'>,
  { days: number } | { months: number }
> = {
  DAILY: { days: 1 },
  WEEKLY: { days: 7 },
  BIWEEKLY: { days: 14 },
  MONTHLY: { months: 1 },
  QUARTERLY: { months: 3 },
  YEARLY: { months: 12 },
};

/**
 * The n-th due date (n = 0 is the anchor) of a schedule. Dates are UTC
 * midnights (calendar days). Month steps count from the anchor, so a day
 * that a month lacks clamps to its last day without drifting:
 * Jan 31 → Feb 28 → Mar 31.
 */
export function nthOccurrence(
  anchor: Date,
  frequency: SupportedFrequency,
  n: number,
): Date {
  if (!Number.isInteger(n) || n < 0) {
    throw new RangeError('n must be a non-negative integer');
  }
  if (frequency === 'ONE_TIME') {
    if (n > 0) throw new RangeError('A one-time commitment occurs once');
    return new Date(anchor.getTime());
  }
  const step = STEP[frequency];
  if ('days' in step)
    return new Date(anchor.getTime() + n * step.days * DAY_MS);
  const months = anchor.getUTCMonth() + n * step.months;
  const year = anchor.getUTCFullYear() + Math.floor(months / 12);
  const month = months % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(
    Date.UTC(year, month, Math.min(anchor.getUTCDate(), lastDay)),
  );
}

/**
 * Due dates of a schedule from `from` to `to` (inclusive calendar days),
 * oldest first, at most `limit` of them.
 */
export function occurrencesBetween(
  anchor: Date,
  frequency: SupportedFrequency,
  from: Date,
  to: Date,
  limit = 500,
): Date[] {
  const dates: Date[] = [];
  for (let n = 0; dates.length < limit; n++) {
    const date = nthOccurrence(anchor, frequency, n);
    if (date > to) break;
    if (date >= from) dates.push(date);
    if (frequency === 'ONE_TIME') break;
  }
  return dates;
}
