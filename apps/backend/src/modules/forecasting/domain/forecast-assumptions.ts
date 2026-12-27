import type { ConfidenceLevel } from '../../../generated/prisma/enums.js';
import type { ShortfallRule } from './forecast-output.js';

/**
 * Every judgement the engine makes, recorded with each forecast so a result
 * can be explained and reproduced.
 */
export interface ForecastAssumptions {
  /** Count expected (not yet received) income at all. */
  includeExpectedIncome: boolean;
  /** Count planned spending (scheduled bills, savings, debt repayments). */
  includePlannedExpenses: boolean;
  /** Expected income below this confidence is left out. */
  minimumIncomeConfidence: ConfidenceLevel;
  /** Expected income records the user chose to leave out (by id). */
  excludedIncomeIds: readonly string[];
  /** Expected income is assumed to arrive this many days late. */
  incomeDelayDays: number;
  /** Minimum balance the user wants to keep, minor units. */
  safetyBuffer: bigint;
  shortfallRule: ShortfallRule;
}

/**
 * Conservative defaults: only HIGH-confidence expected income counts, on its
 * expected date; a shortfall means dipping below the user's safety buffer
 * (spec §16.1's example flags a positive lowest balance), which is the same
 * as below zero when no buffer is set.
 */
export const DEFAULT_ASSUMPTIONS: ForecastAssumptions = {
  includeExpectedIncome: true,
  includePlannedExpenses: true,
  minimumIncomeConfidence: 'HIGH',
  excludedIncomeIds: [],
  incomeDelayDays: 0,
  safetyBuffer: 0n,
  shortfallRule: 'BELOW_SAFETY_BUFFER',
};

export const MAX_INCOME_DELAY_DAYS = 90;

const RANK: Record<ConfidenceLevel, number> = { LOW: 0, MEDIUM: 1, HIGH: 2 };

/** Whether `level` meets the minimum (null confidence counts as LOW). */
export function meetsConfidence(
  level: ConfidenceLevel | null,
  minimum: ConfidenceLevel,
): boolean {
  return RANK[level ?? 'LOW'] >= RANK[minimum];
}

/** Assumptions as stored JSON (bigints as strings). */
export function serializeAssumptions(a: ForecastAssumptions) {
  return { ...a, safetyBuffer: a.safetyBuffer.toString() };
}

export function deserializeAssumptions(
  json: ReturnType<typeof serializeAssumptions>,
): ForecastAssumptions {
  return { ...json, safetyBuffer: BigInt(json.safetyBuffer) };
}
