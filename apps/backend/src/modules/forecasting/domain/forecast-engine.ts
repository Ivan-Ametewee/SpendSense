const DAY_MS = 86_400_000;

/**
 * The projected days (Task 5.3.1): `horizonDays` consecutive UTC calendar
 * days starting on `startDate` (today), so a 30-day forecast ends on day 29.
 */
export function forecastDays(startDate: Date, horizonDays: number): Date[] {
  const start = Math.floor(startDate.getTime() / DAY_MS) * DAY_MS;
  return Array.from(
    { length: horizonDays },
    (_, i) => new Date(start + i * DAY_MS),
  );
}
