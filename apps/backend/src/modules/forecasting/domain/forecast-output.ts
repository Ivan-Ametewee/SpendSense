import type { ForecastEvent } from './forecast-input.js';

/** One projected day: B(t) = B(t-1) + inflow(t) - outflow(t). */
export interface ForecastPointResult {
  date: Date;
  projectedInflow: bigint;
  /** Part of projectedInflow that is expected, not confirmed, income. */
  estimatedInflow: bigint;
  projectedOutflow: bigint;
  projectedBalance: bigint;
  /** The events applied on this day, so every amount can be traced. */
  events: readonly ForecastEvent[];
}

/** The rule that defines a shortfall (see ForecastAssumptions). */
export type ShortfallRule = 'BELOW_ZERO' | 'BELOW_SAFETY_BUFFER';

export interface ForecastResult {
  currency: string;
  startingBalance: bigint;
  points: ForecastPointResult[];
  lowestProjectedBalance: bigint;
  lowestBalanceDate: Date;
  /** True only when the shortfall condition occurs within the horizon. */
  shortfallRisk: boolean;
  /** First day the condition occurs; null when it never does. */
  riskDate: Date | null;
  /** How far below the threshold the lowest point falls (0 when none). */
  shortfallAmount: bigint;
  /** Events left out by the assumptions, with why, for explanations. */
  excludedEvents: readonly { event: ForecastEvent; reason: string }[];
}
