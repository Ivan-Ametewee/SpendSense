import { formatDateOnly } from '../../../common/validation/date-only.js';
import { moneyText } from '../../../common/money/money-text.js';
import type {
  ForecastEvent,
  ForecastInput,
} from '../../forecasting/domain/forecast-input.js';
import type {
  ForecastPointResult,
  ForecastResult,
} from '../../forecasting/domain/forecast-output.js';

/** A purchase the user is considering (spec §18.1). */
export interface ProposedPurchase {
  amount: bigint;
  currency: string;
  date: Date;
  description: string | null;
}

export type AffordabilityStatus =
  | 'COMFORTABLE'
  | 'POSSIBLE_WITH_CAUTION'
  | 'NOT_RECOMMENDED'
  | 'INSUFFICIENT_INFORMATION';

/**
 * A purchase using more than this share of the room above the safety
 * buffer (the baseline's lowest balance minus the buffer) leaves little
 * flexibility, so it is POSSIBLE_WITH_CAUTION.
 */
export const CAUTION_HEADROOM_PERCENT = 50n;

/** Obligations the user must pay: they decide whether a purchase is safe. */
const OBLIGATIONS: ReadonlySet<ForecastEvent['type']> = new Set([
  'COMMITMENT',
  'DEBT_REPAYMENT',
]);

const lastDay = (input: ForecastInput) =>
  new Date(input.startDate.getTime() + (input.horizonDays - 1) * 86_400_000);

/**
 * Proposed purchase validation (Task 7.1.2): a positive amount in the
 * forecast's currency, dated from today to the forecast's last day.
 */
export function purchaseProblems(
  purchase: ProposedPurchase,
  input: Pick<ForecastInput, 'currency' | 'startDate' | 'horizonDays'>,
): { field: string; message: string }[] {
  const problems: { field: string; message: string }[] = [];
  if (purchase.amount <= 0n) {
    problems.push({
      field: 'purchaseAmount',
      message: 'purchaseAmount must be greater than zero.',
    });
  }
  if (purchase.currency !== input.currency) {
    problems.push({
      field: 'currency',
      message: `Purchases can only be assessed in ${input.currency}, the currency of your forecast.`,
    });
  }
  const last = lastDay(input as ForecastInput);
  if (purchase.date < input.startDate || purchase.date > last) {
    problems.push({
      field: 'purchaseDate',
      message: `purchaseDate must be between ${formatDateOnly(input.startDate)} and ${formatDateOnly(last)}.`,
    });
  }
  return problems;
}

/**
 * Hypothetical purchase simulation (Task 7.1.4): the baseline input plus
 * the purchase as a certain outflow. The baseline is not changed.
 */
export function withPurchase(
  input: ForecastInput,
  purchase: ProposedPurchase,
): ForecastInput {
  return {
    ...input,
    events: [
      ...input.events,
      {
        type: 'CONFIRMED_EXPENSE',
        direction: 'OUTFLOW',
        amount: purchase.amount,
        currency: purchase.currency,
        date: purchase.date,
        status: 'EXPECTED',
        confidence: null,
        sourceId: null,
        description: purchase.description ?? 'Proposed purchase',
      },
    ],
  };
}

export interface Obligation {
  name: string;
  amount: bigint;
  dueDate: Date;
  type: ForecastEvent['type'];
  sourceId: string | null;
}

/** The end-of-day projected balance on `date`. */
function balanceOn(points: readonly ForecastPointResult[], date: Date) {
  const point = points.find((p) => p.date.getTime() === date.getTime());
  if (!point) throw new RangeError('Date outside the forecast');
  return point.projectedBalance;
}

/**
 * Upcoming commitment coverage (Task 7.1.5): each bill or debt repayment
 * due from the purchase date on, and whether the projected balance on its
 * due day (after paying it) stays at or above zero.
 */
export function obligationCoverage(
  withPurchaseResult: ForecastResult,
  purchaseDate: Date,
): { covered: Obligation[]; uncovered: Obligation[] } {
  const covered: Obligation[] = [];
  const uncovered: Obligation[] = [];
  for (const point of withPurchaseResult.points) {
    if (point.date < purchaseDate) continue;
    for (const e of point.events) {
      if (!OBLIGATIONS.has(e.type)) continue;
      const obligation = {
        name: e.description,
        amount: e.amount,
        dueDate: point.date,
        type: e.type,
        sourceId: e.sourceId,
      };
      (point.projectedBalance >= 0n ? covered : uncovered).push(obligation);
    }
  }
  return { covered, uncovered };
}

/** The first obligation due on or after the purchase date, if any. */
export function nextCriticalObligation(
  result: ForecastResult,
  purchaseDate: Date,
): Obligation | null {
  const { covered, uncovered } = obligationCoverage(result, purchaseDate);
  const all = [...covered, ...uncovered].sort(
    (a, b) => a.dueDate.getTime() - b.dueDate.getTime(),
  );
  return all[0] ?? null;
}

/**
 * Post-purchase balances (Task 7.1.6): the balance at the end of the
 * purchase day, and the lowest balance anywhere in the horizon once the
 * purchase is included.
 */
export function postPurchaseBalances(
  withPurchaseResult: ForecastResult,
  purchaseDate: Date,
) {
  return {
    projectedPostPurchaseBalance: balanceOn(
      withPurchaseResult.points,
      purchaseDate,
    ),
    lowestProjectedBalance: withPurchaseResult.lowestProjectedBalance,
    lowestBalanceDate: withPurchaseResult.lowestBalanceDate,
  };
}

export interface ClassificationInput {
  /** Liquid accounts behind the forecast; without any there is no basis. */
  liquidAccounts: number;
  purchaseAmount: bigint;
  safetyBuffer: bigint;
  baselineLowestBalance: bigint;
  lowestProjectedBalance: bigint;
  uncoveredObligations: number;
}

/**
 * Affordability outcome classification (Task 7.1.7), checked in order:
 * 1. INSUFFICIENT_INFORMATION: no liquid accounts to start from.
 * 2. NOT_RECOMMENDED: the projected balance goes below zero, or a bill or
 *    repayment would be left without the money for it.
 * 3. POSSIBLE_WITH_CAUTION: the balance dips below the safety buffer, or
 *    the purchase uses more than CAUTION_HEADROOM_PERCENT of the room the
 *    baseline has above the buffer.
 * 4. COMFORTABLE otherwise.
 */
export function classifyAffordability(
  c: ClassificationInput,
): AffordabilityStatus {
  if (c.liquidAccounts === 0) return 'INSUFFICIENT_INFORMATION';
  if (c.lowestProjectedBalance < 0n || c.uncoveredObligations > 0) {
    return 'NOT_RECOMMENDED';
  }
  if (c.lowestProjectedBalance < c.safetyBuffer) return 'POSSIBLE_WITH_CAUTION';
  const headroom = c.baselineLowestBalance - c.safetyBuffer;
  if (c.purchaseAmount * 100n > headroom * CAUTION_HEADROOM_PERCENT) {
    return 'POSSIBLE_WITH_CAUTION';
  }
  return 'COMFORTABLE';
}

export interface AffordabilityFigures extends ClassificationInput {
  currency: string;
  status: AffordabilityStatus;
  lowestBalanceDate: Date;
  uncovered: readonly Obligation[];
  /** Expected income left out of the forecast as too uncertain. */
  excludedIncome: number;
}

/** Plain-language reasons for the status, in the order they matter. */
export function affordabilityExplanations(f: AffordabilityFigures): string[] {
  const m = (v: bigint) => moneyText(v, f.currency);
  if (f.status === 'INSUFFICIENT_INFORMATION') {
    return [
      'Add your cash, bank or Mobile Money accounts so the purchase can be assessed against real balances.',
    ];
  }
  const lines: string[] = [];
  for (const o of f.uncovered) {
    lines.push(
      `${o.name} (${m(o.amount)}) on ${formatDateOnly(o.dueDate)} would not be covered.`,
    );
  }
  if (f.lowestProjectedBalance < 0n) {
    lines.push(
      `Your balance is projected to fall to ${m(f.lowestProjectedBalance)} on ${formatDateOnly(f.lowestBalanceDate)}.`,
    );
  } else if (f.lowestProjectedBalance < f.safetyBuffer) {
    lines.push(
      `Your balance is projected to dip to ${m(f.lowestProjectedBalance)} on ${formatDateOnly(f.lowestBalanceDate)}, below your ${m(f.safetyBuffer)} safety buffer.`,
    );
  } else if (f.status === 'POSSIBLE_WITH_CAUTION') {
    lines.push(
      'The purchase uses more than half of the money you could spend while keeping your safety buffer, leaving little room for surprises.',
    );
  } else {
    lines.push(
      `Your bills stay covered and your balance stays at or above ${m(f.lowestProjectedBalance)}, above your safety buffer.`,
    );
  }
  if (f.excludedIncome > 0) {
    lines.push(
      'Expected income you are not yet sure about is not counted, so the projection is cautious.',
    );
  }
  return lines;
}
