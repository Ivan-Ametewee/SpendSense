import type { ForecastResult } from './forecast-output.js';

/**
 * Discretionary funds (Task 5.5.1): what can be spent over the forecast
 * without any projected day dropping below the safety buffer. Spending now
 * lowers every later balance by the same amount, so it is the lowest
 * projected balance minus the buffer, never negative.
 */
export function discretionaryFunds(
  result: Pick<ForecastResult, 'lowestProjectedBalance'>,
  safetyBuffer: bigint,
): bigint {
  const funds = result.lowestProjectedBalance - safetyBuffer;
  return funds > 0n ? funds : 0n;
}

export interface FundsAfterCommitments {
  /** Actual liquid balance today. */
  startingBalance: bigint;
  /** Bills and repayments the forecast applies. */
  knownCommitments: bigint;
  /** Income the forecast counts (by its assumptions). */
  countedIncome: bigint;
  /**
   * What is left at the tightest point once every commitment is met: the
   * lowest projected balance (it may be negative).
   */
  remaining: bigint;
}

/** Funds remaining after known commitments (Task 5.5.2). */
export function fundsAfterCommitments(
  result: Pick<
    ForecastResult,
    'startingBalance' | 'points' | 'lowestProjectedBalance'
  >,
): FundsAfterCommitments {
  return {
    startingBalance: result.startingBalance,
    knownCommitments: result.points.reduce(
      (n, p) => n + p.projectedOutflow,
      0n,
    ),
    countedIncome: result.points.reduce((n, p) => n + p.projectedInflow, 0n),
    remaining: result.lowestProjectedBalance,
  };
}
