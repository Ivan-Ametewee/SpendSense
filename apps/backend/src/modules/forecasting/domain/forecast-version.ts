/**
 * Version of the forecasting engine. Bump it whenever a change could alter
 * a result for the same snapshot and assumptions, so old forecasts stay
 * attributable to the logic that produced them.
 */
export const FORECAST_ENGINE_VERSION = 'cash-flow/1.0.0';

/** Version of the snapshot-building logic. */
export const SNAPSHOT_CALCULATION_VERSION = 'snapshot/1.0.0';

/** The user's next forecast version: one more than their latest. */
export function nextForecastVersion(latest: number | null | undefined): number {
  return (latest ?? 0) + 1;
}
