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

const DAY_MS = 86_400_000;

export interface Allowance {
  /** Suggested spending per period, minor units (rounded down). */
  recommendedAmount: bigint;
  /** All the discretionary funds the allowance spreads out. */
  discretionaryFunds: bigint;
  /** Days the funds must last: until money next comes in. */
  days: number;
  /** When money next comes in (or the forecast ends): recalculate then. */
  nextCriticalDate: Date;
}

/**
 * The day money next arrives: the first day after today with counted
 * income, or the day after the forecast's last day when none is due.
 */
export function nextCriticalDate(points: ForecastResult['points']): Date {
  const income = points.slice(1).find((p) => p.projectedInflow > 0n);
  if (income) return income.date;
  return new Date(points[points.length - 1].date.getTime() + DAY_MS);
}

/**
 * Daily spending allowance (Task 5.5.3, architecture §10.6): discretionary
 * funds spread evenly over the days until money next comes in, so every
 * known obligation and the safety buffer are already provided for.
 */
export function dailyAllowance(
  result: Pick<ForecastResult, 'lowestProjectedBalance' | 'points'>,
  safetyBuffer: bigint,
): Allowance {
  const funds = discretionaryFunds(result, safetyBuffer);
  const next = nextCriticalDate(result.points);
  const days = Math.max(
    1,
    Math.round((next.getTime() - result.points[0].date.getTime()) / DAY_MS),
  );
  return {
    recommendedAmount: funds / BigInt(days),
    discretionaryFunds: funds,
    days,
    nextCriticalDate: next,
  };
}

/**
 * Weekly spending allowance (Task 5.5.4): seven days' share of the same
 * funds, never more than all of them (a period shorter than a week gets
 * everything that is spare).
 */
export function weeklyAllowance(
  result: Pick<ForecastResult, 'lowestProjectedBalance' | 'points'>,
  safetyBuffer: bigint,
): Allowance {
  const daily = dailyAllowance(result, safetyBuffer);
  const week = (daily.discretionaryFunds * 7n) / BigInt(daily.days);
  return {
    ...daily,
    recommendedAmount:
      week < daily.discretionaryFunds ? week : daily.discretionaryFunds,
  };
}

export type AllowancePeriod = 'DAILY' | 'WEEKLY';

export type AllowanceStatus =
  /** An allowance could be calculated. */
  | 'VALID'
  /** Calculated, but nothing is spare: obligations and buffer use it all. */
  | 'NO_DISCRETIONARY_FUNDS'
  /** Not calculated: no actual balance to work from. */
  | 'INSUFFICIENT_DATA';

export type AllowanceOutcome =
  | ({ status: 'VALID' | 'NO_DISCRETIONARY_FUNDS' } & Allowance)
  | { status: 'INSUFFICIENT_DATA'; reason: 'NO_ACCOUNTS' };

/**
 * The allowance with insufficient-data handling (Task 5.5.5): without a
 * cash, bank or Mobile Money account there is no actual balance, so no
 * amount is suggested rather than a made-up one.
 */
export function spendingAllowance(
  facts: { liquidAccounts: number },
  result: Pick<ForecastResult, 'lowestProjectedBalance' | 'points'>,
  safetyBuffer: bigint,
  period: AllowancePeriod,
): AllowanceOutcome {
  if (facts.liquidAccounts === 0) {
    return { status: 'INSUFFICIENT_DATA', reason: 'NO_ACCOUNTS' };
  }
  const allowance =
    period === 'WEEKLY'
      ? weeklyAllowance(result, safetyBuffer)
      : dailyAllowance(result, safetyBuffer);
  return {
    status:
      allowance.discretionaryFunds > 0n ? 'VALID' : 'NO_DISCRETIONARY_FUNDS',
    ...allowance,
  };
}
