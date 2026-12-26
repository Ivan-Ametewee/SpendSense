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

const isMonthStart = (d: Date) =>
  d.getTime() === Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);

/**
 * The period to compare against: for whole calendar months, the same number
 * of months just before (December → November); otherwise the window of the
 * same length ending where this one starts.
 */
export function previousPeriod(period: Period): Period {
  if (isMonthStart(period.from) && isMonthStart(period.to)) {
    const months =
      (period.to.getUTCFullYear() - period.from.getUTCFullYear()) * 12 +
      period.to.getUTCMonth() -
      period.from.getUTCMonth();
    return {
      from: new Date(
        Date.UTC(
          period.from.getUTCFullYear(),
          period.from.getUTCMonth() - months,
          1,
        ),
      ),
      to: period.from,
    };
  }
  const length = period.to.getTime() - period.from.getTime();
  return { from: new Date(period.from.getTime() - length), to: period.from };
}
