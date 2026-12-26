/**
 * A period of time as a half-open range of instants: `from` is included,
 * `to` is not. Consecutive periods share a boundary without overlapping, so
 * nothing is counted twice. Calendar days are UTC days.
 */
export interface Period {
  from: Date;
  to: Date;
}

const DAY_MS = 86_400_000;

/** The calendar days `startDay`..`endDay` (both included) as a period. */
export function daysPeriod(startDay: Date, endDay: Date): Period {
  if (endDay < startDay) throw new RangeError('endDay is before startDay');
  return { from: startDay, to: new Date(endDay.getTime() + DAY_MS) };
}

/** The UTC calendar month containing `at`. */
export function monthPeriod(at: Date): Period {
  return {
    from: new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), 1)),
    to: new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 1)),
  };
}
