import { formatDateOnly } from '../../common/validation/date-only.js';
import type { ForecastGranularity } from './domain/forecast-input.js';
import { pointsAt } from './domain/point-granularity.js';

interface StoredForecast {
  id: string;
  snapshotId: string;
  version: number;
  engineVersion: string;
  assumptions: unknown;
  status: string;
  currency: string;
  horizonDays: number;
  startingBalance: bigint;
  lowestProjectedBalance: bigint;
  shortfallRisk: boolean;
  riskDate: Date | null;
  calculatedAt: Date | null;
  createdAt: Date;
}

/** History entries: the forecast without its points. */
export function toForecastSummaryView(f: StoredForecast) {
  return {
    forecastId: f.id,
    snapshotId: f.snapshotId,
    version: f.version,
    engineVersion: f.engineVersion,
    status: f.status,
    currency: f.currency,
    horizonDays: f.horizonDays,
    /** Actual liquid balance when calculated. */
    startingBalance: f.startingBalance.toString(),
    lowestProjectedBalance: f.lowestProjectedBalance.toString(),
    shortfallRisk: f.shortfallRisk,
    riskDate: f.riskDate ? formatDateOnly(f.riskDate) : null,
    assumptions: f.assumptions,
    calculatedAt: f.calculatedAt,
  };
}

/** api-specification.md §16.1. */
export function toForecastView(
  f: StoredForecast & {
    points: {
      pointDate: Date;
      projectedBalance: bigint;
      projectedInflow: bigint;
      estimatedInflow: bigint;
      projectedOutflow: bigint;
    }[];
  },
  granularity: ForecastGranularity = 'DAILY',
) {
  const points = pointsAt(
    f.points.map((p) => ({
      date: p.pointDate,
      projectedInflow: p.projectedInflow,
      estimatedInflow: p.estimatedInflow,
      projectedOutflow: p.projectedOutflow,
      projectedBalance: p.projectedBalance,
    })),
    granularity,
  );
  return {
    ...toForecastSummaryView(f),
    granularity,
    /** startingBalance is recorded fact; points are projections. */
    basis: { startingBalance: 'ACTUAL', points: 'PROJECTED' } as const,
    points: points.map((p) => ({
      date: formatDateOnly(p.date),
      projectedBalance: p.projectedBalance.toString(),
      projectedInflow: p.projectedInflow.toString(),
      /** Of projectedInflow, expected (not confirmed) income: an estimate. */
      estimatedInflow: p.estimatedInflow.toString(),
      projectedOutflow: p.projectedOutflow.toString(),
    })),
  };
}
