import type {
  ForecastEvent,
  ForecastInput,
} from '../../forecasting/domain/forecast-input.js';
import type { ForecastResult } from '../../forecasting/domain/forecast-output.js';
import { effectiveConfidence } from '../../forecasting/domain/income-confidence.js';

/**
 * Resilience indicators (Task 7.2.1). Each is calculated on its own from
 * the user's records, with a stated formula; none is a score of the person
 * and none compares users. When the records needed are missing the
 * indicator is UNAVAILABLE, with the reason, never a made-up figure.
 *
 * "Near term" is the next NEAR_TERM_DAYS days (overdue items included).
 */
export const NEAR_TERM_DAYS = 30;

export const INDICATOR_FORMULAS = {
  upcomingObligationCoverage:
    'Liquid balance today ÷ bills and debt repayments due in the next 30 days (overdue included). Covered by expected income when the 30-day forecast stays at or above zero anyway.',
  emergencyFundCoverageMonths:
    'Savings account balances ÷ bills and debt repayments due in the next 30 days.',
  incomeReliability:
    'Share of income expected in the next 30 days that is not highly certain (medium or low confidence, delayed or overdue). Up to 20%: HIGH; up to 50%: MODERATE; above: LOW.',
  debtPressure:
    'Debt repayments due in the next 30 days ÷ (liquid balance today + income expected in the next 30 days). Up to 20%: LOW; up to 40%: MODERATE; above: HIGH.',
  cashFlowStability:
    'Days in the 90-day forecast below your safety buffer or below zero. None: STABLE; below the buffer only: NEEDS_ATTENTION; below zero: AT_RISK.',
  availableLiquidFunds:
    'Liquid balance today − bills and debt repayments due in the next 30 days (overdue included).',
} as const;

export type ObligationCoverage =
  'COVERED' | 'COVERED_BY_EXPECTED_INCOME' | 'NOT_COVERED';
export type IncomeReliability = 'HIGH' | 'MODERATE' | 'LOW';
export type DebtPressure = 'LOW' | 'MODERATE' | 'HIGH';
export type CashFlowStability = 'STABLE' | 'NEEDS_ATTENTION' | 'AT_RISK';

/** An indicator's outcome, or why it cannot be calculated. */
export type Indicator<S> =
  | { status: S; value: number | null; reason?: undefined }
  | { status: 'UNAVAILABLE'; value: null; reason: string };

export interface ResilienceInput {
  liquidAccounts: number;
  savingsAccounts: number;
  savingsBalance: bigint;
  /** The 90-day forecast input and its result (default assumptions). */
  forecastInput: ForecastInput;
  forecast: ForecastResult;
  safetyBuffer: bigint;
}

const OBLIGATIONS: ReadonlySet<ForecastEvent['type']> = new Set([
  'COMMITMENT',
  'DEBT_REPAYMENT',
]);

const unavailable = (reason: string) =>
  ({ status: 'UNAVAILABLE', value: null, reason }) as const;

/** value × 100 ÷ total, as a number with two decimals (rounded down). */
const percent = (value: bigint, total: bigint) =>
  Number((value * 10_000n) / total) / 100;
const ratio = (value: bigint, total: bigint) =>
  Number((value * 100n) / total) / 100;
const sum = (events: readonly ForecastEvent[]) =>
  events.reduce((t, e) => t + e.amount, 0n);

/** Events due before the end of the near-term window (overdue included). */
function nearTerm(input: ForecastInput) {
  const end = input.startDate.getTime() + NEAR_TERM_DAYS * 86_400_000;
  const events = input.events.filter((e) => e.date.getTime() < end);
  return {
    obligations: events.filter((e) => OBLIGATIONS.has(e.type)),
    debtRepayments: events.filter((e) => e.type === 'DEBT_REPAYMENT'),
    income: events.filter((e) => e.direction === 'INFLOW'),
  };
}

const NO_ACCOUNTS =
  'No cash, bank or Mobile Money accounts have been added yet.';

/** Commitment coverage (Task 7.2.2); value is the coverage ratio. */
export function obligationCoverage(
  r: ResilienceInput,
): Indicator<ObligationCoverage> {
  if (r.liquidAccounts === 0) return unavailable(NO_ACCOUNTS);
  const due = sum(nearTerm(r.forecastInput).obligations);
  if (due === 0n) return { status: 'COVERED', value: null };
  const coverage = ratio(r.forecastInput.openingBalance, due);
  if (r.forecastInput.openingBalance >= due) {
    return { status: 'COVERED', value: coverage };
  }
  const nearTermPoints = r.forecast.points.slice(0, NEAR_TERM_DAYS);
  const staysPositive = nearTermPoints.every((p) => p.projectedBalance >= 0n);
  return {
    status: staysPositive ? 'COVERED_BY_EXPECTED_INCOME' : 'NOT_COVERED',
    value: coverage,
  };
}

/** Emergency savings coverage in months (Task 7.2.3). */
export function emergencyFundCoverage(r: ResilienceInput): Indicator<'MONTHS'> {
  if (r.savingsAccounts === 0) {
    return unavailable('No savings accounts have been added yet.');
  }
  const monthly = sum(nearTerm(r.forecastInput).obligations);
  if (monthly === 0n) {
    return unavailable(
      'No bills or debt repayments are due in the next 30 days to measure savings against.',
    );
  }
  const savings = r.savingsBalance > 0n ? r.savingsBalance : 0n;
  return { status: 'MONTHS', value: ratio(savings, monthly) };
}

/** Delayed income exposure (Task 7.2.4); value is the uncertain share %. */
export function incomeReliability(
  r: ResilienceInput,
): Indicator<IncomeReliability> {
  const income = nearTerm(r.forecastInput).income;
  const total = sum(income);
  if (total === 0n) {
    return unavailable('No income is expected in the next 30 days.');
  }
  const uncertain = sum(
    income.filter(
      (e) =>
        e.status === 'DELAYED' ||
        effectiveConfidence(e, r.forecastInput.startDate) !== 'HIGH',
    ),
  );
  const share = percent(uncertain, total);
  const status = share <= 20 ? 'HIGH' : share <= 50 ? 'MODERATE' : 'LOW';
  return { status, value: share };
}

/** Debt pressure; value is repayments as a % of near-term cash. */
export function debtPressure(r: ResilienceInput): Indicator<DebtPressure> {
  if (r.liquidAccounts === 0) return unavailable(NO_ACCOUNTS);
  const window = nearTerm(r.forecastInput);
  const repayments = sum(window.debtRepayments);
  if (repayments === 0n) return { status: 'LOW', value: 0 };
  const opening =
    r.forecastInput.openingBalance > 0n ? r.forecastInput.openingBalance : 0n;
  const cash = opening + sum(window.income);
  if (cash === 0n) return { status: 'HIGH', value: null };
  const share = percent(repayments, cash);
  const status = share <= 20 ? 'LOW' : share <= 40 ? 'MODERATE' : 'HIGH';
  return { status, value: share };
}

/** Shortfall frequency; value is the % of forecast days below the buffer. */
export function cashFlowStability(
  r: ResilienceInput,
): Indicator<CashFlowStability> {
  if (r.liquidAccounts === 0) return unavailable(NO_ACCOUNTS);
  const points = r.forecast.points;
  const belowBuffer = points.filter(
    (p) => p.projectedBalance < r.safetyBuffer,
  ).length;
  const negative = points.some((p) => p.projectedBalance < 0n);
  const share = percent(BigInt(belowBuffer), BigInt(points.length));
  const status = negative
    ? 'AT_RISK'
    : belowBuffer > 0
      ? 'NEEDS_ATTENTION'
      : 'STABLE';
  return { status, value: share };
}

/** Liquidity indicator (Task 7.2.5): money left after near-term bills. */
export function availableLiquidFunds(r: ResilienceInput): bigint | null {
  if (r.liquidAccounts === 0) return null;
  return (
    r.forecastInput.openingBalance - sum(nearTerm(r.forecastInput).obligations)
  );
}

const RECOMMENDATIONS = {
  upcomingObligationCoverage:
    'Some bills due in the next 30 days are not yet covered. Reviewing optional spending or due dates could help.',
  emergencyFundCoverageMonths:
    'Building additional emergency savings could improve your financial preparedness.',
  incomeReliability:
    'Much of your expected income is uncertain. Confirming payments when you can will make plans more reliable.',
  debtPressure:
    'Debt repayments take a large share of your available money. Planning repayments around your income could ease the pressure.',
  cashFlowStability:
    'Your balance is projected to dip low at times. Spacing out large payments could keep it steadier.',
} as const;

/** Resilience assessment aggregation (Task 7.2.6). */
export function assessResilience(r: ResilienceInput) {
  const indicators = {
    upcomingObligationCoverage: obligationCoverage(r),
    emergencyFundCoverageMonths: emergencyFundCoverage(r),
    incomeReliability: incomeReliability(r),
    debtPressure: debtPressure(r),
    cashFlowStability: cashFlowStability(r),
  };
  const needsWork = {
    upcomingObligationCoverage:
      indicators.upcomingObligationCoverage.status === 'NOT_COVERED',
    emergencyFundCoverageMonths:
      indicators.emergencyFundCoverageMonths.status === 'MONTHS' &&
      (indicators.emergencyFundCoverageMonths.value ?? 0) < 3,
    incomeReliability: indicators.incomeReliability.status === 'LOW',
    debtPressure: indicators.debtPressure.status === 'HIGH',
    cashFlowStability: ['NEEDS_ATTENTION', 'AT_RISK'].includes(
      indicators.cashFlowStability.status,
    ),
  };
  const recommendations = (Object.keys(needsWork) as (keyof typeof needsWork)[])
    .filter((k) => needsWork[k])
    .map((indicator) => ({
      indicator,
      message: RECOMMENDATIONS[indicator],
    }));
  return {
    indicators,
    availableLiquidFunds: availableLiquidFunds(r),
    recommendations,
  };
}
