import { buckets } from '../../overview/domain/buckets.js';
import type { ForecastGranularity } from './forecast-input.js';

export interface StoredPoint {
  date: Date;
  projectedInflow: bigint;
  estimatedInflow: bigint;
  projectedOutflow: bigint;
  projectedBalance: bigint;
}

const DAY_MS = 86_400_000;
const BUCKET = { WEEKLY: 'WEEK', MONTHLY: 'MONTH' } as const;

/**
 * Daily points rolled up for weekly or monthly views (architecture §10.4):
 * each bucket sums its inflows and outflows and shows the balance at its
 * end. Dated by the bucket's first projected day.
 */
export function pointsAt(
  points: readonly StoredPoint[],
  granularity: ForecastGranularity,
): StoredPoint[] {
  if (granularity === 'DAILY' || points.length === 0) return [...points];
  const period = {
    from: points[0].date,
    to: new Date(points[points.length - 1].date.getTime() + DAY_MS),
  };
  return buckets(period, BUCKET[granularity]).map((b) => {
    const inside = points.filter((p) => p.date >= b.from && p.date < b.to);
    return {
      date: b.from,
      projectedInflow: inside.reduce((n, p) => n + p.projectedInflow, 0n),
      estimatedInflow: inside.reduce((n, p) => n + p.estimatedInflow, 0n),
      projectedOutflow: inside.reduce((n, p) => n + p.projectedOutflow, 0n),
      projectedBalance: inside[inside.length - 1].projectedBalance,
    };
  });
}
