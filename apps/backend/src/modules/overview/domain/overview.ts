/** Everything the overview needs for one currency, in minor units. */
export interface OverviewInputs {
  liquid: bigint;
  savings: bigint;
  otherAssets: bigint;
  /** Outstanding money the user owes. */
  owed: bigint;
  /** Outstanding money owed to the user. */
  lent: bigint;
  /** Unpaid mandatory bills due within the window or overdue. */
  billsDue: bigint;
  /** Outstanding owed debts due within the window or overdue. */
  debtsDue: bigint;
  safetyBuffer: bigint;
  income: bigint;
  expenses: bigint;
}

export interface OverviewFigures {
  totalLiquidAssets: bigint;
  totalSavings: bigint;
  totalLiabilities: bigint;
  moneyOwedToYou: bigint;
  netWorth: bigint;
  upcomingObligations: bigint;
  availableFunds: bigint;
  safetyBuffer: bigint;
  income: bigint;
  expenses: bigint;
}

/** What each figure is: a recorded fact, a plan, or derived from both. */
export const FIGURE_BASIS = {
  totalLiquidAssets: 'ACTUAL',
  totalSavings: 'ACTUAL',
  totalLiabilities: 'ACTUAL',
  moneyOwedToYou: 'ACTUAL',
  netWorth: 'DERIVED',
  upcomingObligations: 'PLANNED',
  availableFunds: 'DERIVED',
  safetyBuffer: 'SETTING',
  income: 'ACTUAL',
  expenses: 'ACTUAL',
} as const;

/**
 * The overview's figures (api-specification.md §15.1):
 * - netWorth = every account balance + money lent - money owed;
 * - upcomingObligations = mandatory bills and owed debts falling due in
 *   the window (or overdue) and not yet paid;
 * - availableFunds = liquid assets - upcoming obligations. Savings are in
 *   their own accounts (not in liquid assets), so nothing is counted twice;
 *   it may be negative, meaning the obligations exceed spendable money. The
 *   safety buffer is reported, not subtracted.
 */
export function overviewFigures(i: OverviewInputs): OverviewFigures {
  const upcomingObligations = i.billsDue + i.debtsDue;
  return {
    totalLiquidAssets: i.liquid,
    totalSavings: i.savings,
    totalLiabilities: i.owed,
    moneyOwedToYou: i.lent,
    netWorth: i.liquid + i.savings + i.otherAssets + i.lent - i.owed,
    upcomingObligations,
    availableFunds: i.liquid - upcomingObligations,
    safetyBuffer: i.safetyBuffer,
    income: i.income,
    expenses: i.expenses,
  };
}
