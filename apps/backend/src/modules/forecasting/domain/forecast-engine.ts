import type {
  ConfidenceLevel,
  FinancialEventStatus,
  ForecastEventType,
} from '../../../generated/prisma/enums.js';
import {
  meetsConfidence,
  type ForecastAssumptions,
} from './forecast-assumptions.js';
import {
  forecastInputProblems,
  type ForecastEvent,
  type ForecastHorizon,
  type ForecastInput,
} from './forecast-input.js';
import { effectiveConfidence } from './income-confidence.js';
import type { ForecastPointResult, ForecastResult } from './forecast-output.js';

const DAY_MS = 86_400_000;

/**
 * The projected days (Task 5.3.1): `horizonDays` consecutive UTC calendar
 * days starting on `startDate` (today), so a 30-day forecast ends on day 29.
 */
export function forecastDays(startDate: Date, horizonDays: number): Date[] {
  const start = Math.floor(startDate.getTime() / DAY_MS) * DAY_MS;
  return Array.from(
    { length: horizonDays },
    (_, i) => new Date(start + i * DAY_MS),
  );
}

/**
 * The forecast's opening balance (Task 5.3.2): the sum of the actual
 * liquid account balances captured in the snapshot. It must match the
 * snapshot's recorded total, or the snapshot is inconsistent.
 */
export function openingBalance(snapshot: {
  totalLiquidAssets: bigint;
  accounts: readonly { balance: bigint }[];
}): bigint {
  const sum = snapshot.accounts.reduce((n, a) => n + a.balance, 0n);
  if (sum !== snapshot.totalLiquidAssets) {
    throw new Error(
      `Snapshot accounts (${sum}) do not add up to its liquid total (${snapshot.totalLiquidAssets})`,
    );
  }
  return sum;
}

const INFLOW_TYPES: ReadonlySet<ForecastEventType> = new Set([
  'CONFIRMED_INCOME',
  'EXPECTED_INCOME',
]);

/** Builds the engine input from a snapshot: nothing else is read. */
export function forecastInputFromSnapshot(
  snapshot: {
    currency: string;
    totalLiquidAssets: bigint;
    accounts: readonly { balance: bigint }[];
    events: readonly {
      eventType: ForecastEventType;
      amount: bigint;
      currency: string;
      eventDate: Date;
      status: FinancialEventStatus;
      confidence: ConfidenceLevel | null;
      sourceId: string | null;
    }[];
  },
  startDate: Date,
  horizonDays: ForecastHorizon,
): ForecastInput {
  return {
    currency: snapshot.currency,
    startDate: forecastDays(startDate, 1)[0],
    horizonDays,
    openingBalance: openingBalance(snapshot),
    events: snapshot.events.map((e) => ({
      type: e.eventType,
      direction: INFLOW_TYPES.has(e.eventType) ? 'INFLOW' : 'OUTFLOW',
      amount: e.amount,
      currency: e.currency,
      date: e.eventDate,
      status: e.status,
      confidence: e.confidence,
      sourceId: e.sourceId,
      description: e.eventType,
    })),
  };
}

/** Why an event was left out of a forecast. */
export type ExclusionReason =
  | 'EXPECTED_INCOME_EXCLUDED'
  | 'BELOW_CONFIDENCE'
  | 'EXCLUDED_BY_USER'
  | 'DELAYED_BEYOND_HORIZON'
  | 'PLANNED_EXPENSES_EXCLUDED';

export interface EventSelection {
  /** Events to apply, each dated on a projected day. */
  included: ForecastEvent[];
  excluded: { event: ForecastEvent; reason: ExclusionReason }[];
}

/**
 * Dates an event on a projected day: anything already due lands on the
 * first day (it is still to come); anything after the last day is outside
 * the forecast (null).
 */
function onProjectedDay(
  event: ForecastEvent,
  input: ForecastInput,
): ForecastEvent | null {
  const last = input.startDate.getTime() + (input.horizonDays - 1) * DAY_MS;
  if (event.date.getTime() > last) return null;
  return event.date < input.startDate
    ? { ...event, date: input.startDate }
    : event;
}

function select(
  input: ForecastInput,
  events: readonly ForecastEvent[],
  /** Judged on the event as recorded, before it is moved onto day 1. */
  reasonToExclude: (e: ForecastEvent) => ExclusionReason | null,
): EventSelection {
  const result: EventSelection = { included: [], excluded: [] };
  for (const event of events) {
    const placed = onProjectedDay(event, input);
    if (!placed) continue;
    const reason = reasonToExclude(event);
    if (reason) result.excluded.push({ event: placed, reason });
    else result.included.push(placed);
  }
  return result;
}

/**
 * The income a forecast applies (Tasks 5.3.3, 5.4.2). Conservative: only
 * income at least as certain as the minimum confidence (default HIGH)
 * counts, judged by its effective confidence, so late, delayed or doubtful
 * income is never silently treated as cash. The user may leave out chosen
 * income records (5.4.3). Without expected income, no future income counts.
 */
export function selectIncome(
  input: ForecastInput,
  assumptions: ForecastAssumptions,
): EventSelection {
  const selection = select(
    input,
    input.events.filter((e) => e.direction === 'INFLOW'),
    (e) => {
      if (!assumptions.includeExpectedIncome) return 'EXPECTED_INCOME_EXCLUDED';
      if (e.sourceId && assumptions.excludedIncomeIds.includes(e.sourceId)) {
        return 'EXCLUDED_BY_USER';
      }
      if (
        !meetsConfidence(
          effectiveConfidence(e, input.startDate),
          assumptions.minimumIncomeConfidence,
        )
      ) {
        return 'BELOW_CONFIDENCE';
      }
      return null;
    },
  );
  return delayIncome(selection, input, assumptions.incomeDelayDays);
}

/**
 * Delayed income assumption (Task 5.4.4): every counted income arrives
 * `days` later than its projected day; income pushed past the last day is
 * left out of this forecast.
 */
function delayIncome(
  selection: EventSelection,
  input: ForecastInput,
  days: number,
): EventSelection {
  if (days === 0) return selection;
  const last = input.startDate.getTime() + (input.horizonDays - 1) * DAY_MS;
  const result: EventSelection = {
    included: [],
    excluded: [...selection.excluded],
  };
  for (const event of selection.included) {
    const date = new Date(event.date.getTime() + days * DAY_MS);
    if (date.getTime() > last) {
      result.excluded.push({
        event: { ...event, date },
        reason: 'DELAYED_BEYOND_HORIZON',
      });
    } else {
      result.included.push({ ...event, date });
    }
  }
  return result;
}

/**
 * The spending a forecast applies (Task 5.3.4). Obligations (mandatory
 * bills, debt repayments) always count, since leaving them out would hide
 * real risk; optional planned expenses count only when included. Overdue
 * obligations are still owed, so they fall on the first day.
 */
export function selectExpenses(
  input: ForecastInput,
  assumptions: ForecastAssumptions,
): EventSelection {
  return select(
    input,
    input.events.filter((e) => e.direction === 'OUTFLOW'),
    (e) =>
      e.type === 'EXPECTED_EXPENSE' && !assumptions.includePlannedExpenses
        ? 'PLANNED_EXPENSES_EXCLUDED'
        : null,
  );
}

/**
 * End-of-day projected balances (Task 5.3.5): B(t) = B(t-1) + I(t) - E(t),
 * starting from the opening balance, one point per projected day, each
 * listing the events applied that day.
 */
export function projectBalances(
  input: ForecastInput,
  events: readonly ForecastEvent[],
): ForecastPointResult[] {
  const byDay = new Map<number, ForecastEvent[]>();
  for (const e of events) {
    const list = byDay.get(e.date.getTime()) ?? [];
    list.push(e);
    byDay.set(e.date.getTime(), list);
  }
  let balance = input.openingBalance;
  return forecastDays(input.startDate, input.horizonDays).map((date) => {
    const applied = byDay.get(date.getTime()) ?? [];
    let inflow = 0n;
    let estimated = 0n;
    let outflow = 0n;
    for (const e of applied) {
      if (e.direction === 'OUTFLOW') outflow += e.amount;
      else {
        inflow += e.amount;
        if (e.type === 'EXPECTED_INCOME') estimated += e.amount;
      }
    }
    balance += inflow - outflow;
    return {
      date,
      projectedInflow: inflow,
      estimatedInflow: estimated,
      projectedOutflow: outflow,
      projectedBalance: balance,
      events: applied,
    };
  });
}

/**
 * The lowest projected balance and the first day it occurs (Task 5.3.6).
 */
export function lowestBalance(points: readonly ForecastPointResult[]): {
  balance: bigint;
  date: Date;
} {
  if (points.length === 0) throw new RangeError('No projected days');
  let lowest = points[0];
  for (const p of points) {
    if (p.projectedBalance < lowest.projectedBalance) lowest = p;
  }
  return { balance: lowest.projectedBalance, date: lowest.date };
}

/** When and how far the projection first falls below a threshold. */
export interface ThresholdBreach {
  /** First day the end-of-day balance is below the threshold. */
  date: Date;
  /** How far below the threshold the lowest point goes. */
  amount: bigint;
}

/** First breach of `threshold` (balance strictly below it), or null. */
export function firstBelow(
  points: readonly ForecastPointResult[],
  threshold: bigint,
): ThresholdBreach | null {
  const first = points.find((p) => p.projectedBalance < threshold);
  if (!first) return null;
  return {
    date: first.date,
    amount: threshold - lowestBalance(points).balance,
  };
}

/**
 * Negative balance detection (Task 5.3.7): the first day the projected
 * balance goes below zero, and how far below zero it gets.
 */
export function negativeBalance(
  points: readonly ForecastPointResult[],
): ThresholdBreach | null {
  return firstBelow(points, 0n);
}

/**
 * Insufficient-funds detection (Task 5.3.8): under BELOW_ZERO the money
 * runs out; under BELOW_SAFETY_BUFFER the balance dips under the minimum
 * the user wants to keep.
 */
export function insufficientFunds(
  points: readonly ForecastPointResult[],
  assumptions: ForecastAssumptions,
): ThresholdBreach | null {
  return firstBelow(
    points,
    assumptions.shortfallRule === 'BELOW_SAFETY_BUFFER'
      ? assumptions.safetyBuffer
      : 0n,
  );
}

/**
 * The deterministic forecast: the same input and assumptions always give
 * the same result. Pure, so it can be re-run from a stored snapshot.
 */
export function calculateForecast(
  input: ForecastInput,
  assumptions: ForecastAssumptions,
): ForecastResult {
  const problems = forecastInputProblems(input);
  if (problems.length > 0) {
    throw new RangeError(`Invalid forecast input: ${problems.join('; ')}`);
  }
  const income = selectIncome(input, assumptions);
  const expenses = selectExpenses(input, assumptions);
  const points = projectBalances(input, [
    ...income.included,
    ...expenses.included,
  ]);
  const lowest = lowestBalance(points);
  const shortfall = insufficientFunds(points, assumptions);
  return {
    currency: input.currency,
    startingBalance: input.openingBalance,
    points,
    lowestProjectedBalance: lowest.balance,
    lowestBalanceDate: lowest.date,
    shortfallRisk: shortfall !== null,
    riskDate: shortfall?.date ?? null,
    shortfallAmount: shortfall?.amount ?? 0n,
    excludedEvents: [...income.excluded, ...expenses.excluded],
  };
}
