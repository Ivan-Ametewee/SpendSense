export type TrendDirection = 'UP' | 'DOWN' | 'FLAT' | 'INSUFFICIENT_DATA';

export interface Trend {
  direction: TrendDirection;
  /** Mean per bucket, minor units (rounded). */
  averagePerBucket: bigint;
  /** Fitted change per bucket, minor units (rounded; least squares). */
  changePerBucket: bigint;
}

/** Below this, the fitted change over the series counts as flat. */
export const FLAT_THRESHOLD = 0.05;
/** Fewer buckets than this cannot show a trend. */
export const MIN_BUCKETS = 3;

/**
 * Trend of a series of bucket totals (oldest first) by least-squares fit:
 * UP or DOWN when the fitted change across the whole series is at least 5%
 * of the average, otherwise FLAT. Amounts stay exact up to 2^53 minor units.
 */
export function trend(values: readonly bigint[]): Trend {
  const n = values.length;
  const ys = values.map(Number);
  const mean = n === 0 ? 0 : ys.reduce((a, b) => a + b, 0) / n;
  if (n < MIN_BUCKETS) {
    return {
      direction: 'INSUFFICIENT_DATA',
      averagePerBucket: BigInt(Math.round(mean)),
      changePerBucket: 0n,
    };
  }
  const xMean = (n - 1) / 2;
  let num = 0;
  let den = 0;
  ys.forEach((y, x) => {
    num += (x - xMean) * (y - mean);
    den += (x - xMean) ** 2;
  });
  const slope = num / den;
  const relative = mean === 0 ? 0 : Math.abs(slope * (n - 1)) / Math.abs(mean);
  return {
    direction:
      relative < FLAT_THRESHOLD || slope === 0
        ? 'FLAT'
        : slope > 0
          ? 'UP'
          : 'DOWN',
    averagePerBucket: BigInt(Math.round(mean)),
    changePerBucket: BigInt(Math.round(slope)),
  };
}
