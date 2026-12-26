import type {
  ConfidenceLevel,
  FinancialEventStatus,
  ForecastEventType,
} from '../../../generated/prisma/enums.js';

/** Supported forecasting horizons (architecture §10.4). */
export const FORECAST_HORIZONS = [7, 14, 30, 60, 90] as const;
export type ForecastHorizon = (typeof FORECAST_HORIZONS)[number];

export const FORECAST_GRANULARITIES = ['DAILY', 'WEEKLY', 'MONTHLY'] as const;
export type ForecastGranularity = (typeof FORECAST_GRANULARITIES)[number];

/** Money moving into or out of the user's spendable balance. */
export type CashDirection = 'INFLOW' | 'OUTFLOW';

/**
 * One explicitly identified future cash movement the engine may apply.
 * Amounts are positive minor units; `direction` gives the sign.
 */
export interface ForecastEvent {
  type: ForecastEventType;
  direction: CashDirection;
  amount: bigint;
  currency: string;
  /** Calendar day (UTC midnight) the movement is expected. */
  date: Date;
  status: FinancialEventStatus;
  /** For income: how sure the user is it will arrive. */
  confidence: ConfidenceLevel | null;
  /** The originating record (scheduled event, expected income, debt...). */
  sourceId: string | null;
  description: string;
}

/** Everything the calculation needs; nothing else is read. */
export interface ForecastInput {
  currency: string;
  /** First projected day (UTC midnight). */
  startDate: Date;
  horizonDays: ForecastHorizon;
  /** Actual liquid balance at the start, from the ledger. */
  openingBalance: bigint;
  events: readonly ForecastEvent[];
}

const DAY_MS = 86_400_000;

/** Reasons an input cannot be forecast; empty when it is valid. */
export function forecastInputProblems(input: ForecastInput): string[] {
  const problems: string[] = [];
  if (!FORECAST_HORIZONS.includes(input.horizonDays)) {
    problems.push(`horizonDays must be one of ${FORECAST_HORIZONS.join(', ')}`);
  }
  if (input.startDate.getTime() % DAY_MS !== 0) {
    problems.push('startDate must be a UTC calendar day');
  }
  input.events.forEach((e, i) => {
    if (e.amount <= 0n) problems.push(`events[${i}].amount must be positive`);
    if (e.currency !== input.currency) {
      problems.push(`events[${i}].currency must be ${input.currency}`);
    }
    if (e.date.getTime() % DAY_MS !== 0) {
      problems.push(`events[${i}].date must be a UTC calendar day`);
    }
  });
  return problems;
}
