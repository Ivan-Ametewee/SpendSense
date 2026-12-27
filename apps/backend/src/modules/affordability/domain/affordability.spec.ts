import { describe, expect, it } from 'vitest';
import { DEFAULT_ASSUMPTIONS } from '../../forecasting/domain/forecast-assumptions.js';
import { calculateForecast } from '../../forecasting/domain/forecast-engine.js';
import type {
  ForecastEvent,
  ForecastInput,
} from '../../forecasting/domain/forecast-input.js';
import {
  affordabilityExplanations,
  classifyAffordability,
  nextCriticalObligation,
  obligationCoverage,
  postPurchaseBalances,
  purchaseProblems,
  withPurchase,
} from './affordability.js';

const START = new Date('2026-12-19T00:00:00Z');
const day = (n: number) => new Date(START.getTime() + n * 86_400_000);
const event = (
  type: ForecastEvent['type'],
  amount: bigint,
  d: number,
  description: string,
): ForecastEvent => ({
  type,
  direction: type.endsWith('INCOME') ? 'INFLOW' : 'OUTFLOW',
  amount,
  currency: 'GHS',
  date: day(d),
  status: type === 'CONFIRMED_INCOME' ? 'CONFIRMED' : 'EXPECTED',
  confidence: type.endsWith('INCOME') ? 'HIGH' : null,
  sourceId: description,
  description,
});
/** 250000 now; rent 100000 on day 13; salary 300000 on day 20. */
const input: ForecastInput = {
  currency: 'GHS',
  startDate: START,
  horizonDays: 30,
  openingBalance: 250000n,
  events: [
    event('COMMITMENT', 100000n, 13, 'Monthly Rent'),
    event('EXPECTED_INCOME', 300000n, 20, 'Salary'),
  ],
};
const purchase = (amount: bigint, d = 1) => ({
  amount,
  currency: 'GHS',
  date: day(d),
  description: 'New smartphone',
});
const assumptions = { ...DEFAULT_ASSUMPTIONS, safetyBuffer: 30000n };
const run = (amount: bigint, d = 1) =>
  calculateForecast(withPurchase(input, purchase(amount, d)), assumptions);

describe('purchaseProblems (7.1.2)', () => {
  it('accepts a purchase within the forecast', () => {
    expect(purchaseProblems(purchase(80000n), input)).toEqual([]);
  });
  it('rejects non-positive amounts, other currencies and dates outside the horizon', () => {
    const p = { amount: 0n, currency: 'USD', date: day(30), description: null };
    expect(purchaseProblems(p, input).map((x) => x.field)).toEqual([
      'purchaseAmount',
      'currency',
      'purchaseDate',
    ]);
    expect(
      purchaseProblems({ ...purchase(1n), date: day(-1) }, input)[0].message,
    ).toBe('purchaseDate must be between 2026-12-19 and 2027-01-17.');
  });
});

describe('withPurchase (7.1.4)', () => {
  it('adds the purchase without changing the baseline', () => {
    const changed = withPurchase(input, purchase(80000n));
    expect(input.events).toHaveLength(2);
    expect(changed.events.at(-1)).toMatchObject({
      type: 'CONFIRMED_EXPENSE',
      amount: 80000n,
      date: day(1),
    });
  });
});

describe('obligation coverage and post-purchase balances (7.1.5-7.1.6)', () => {
  it('covers rent with the spec example purchase', () => {
    const r = run(80000n);
    expect(obligationCoverage(r, day(1)).uncovered).toEqual([]);
    expect(nextCriticalObligation(r, day(1))).toMatchObject({
      name: 'Monthly Rent',
      amount: 100000n,
      dueDate: day(13),
    });
    expect(postPurchaseBalances(r, day(1))).toMatchObject({
      projectedPostPurchaseBalance: 170000n,
      lowestProjectedBalance: 70000n,
      lowestBalanceDate: day(13),
    });
  });
  it('flags rent the purchase would leave unpaid', () => {
    const r = run(200000n);
    expect(obligationCoverage(r, day(1)).uncovered).toMatchObject([
      { name: 'Monthly Rent', dueDate: day(13) },
    ]);
  });
  it('ignores obligations before the purchase date', () => {
    expect(nextCriticalObligation(run(1000n, 14), day(14))).toBeNull();
  });
});

describe('classifyAffordability (7.1.7)', () => {
  const base = {
    liquidAccounts: 1,
    purchaseAmount: 10000n,
    safetyBuffer: 30000n,
    baselineLowestBalance: 150000n,
    lowestProjectedBalance: 140000n,
    uncoveredObligations: 0,
  };
  it.each([
    ['no accounts', { liquidAccounts: 0 }, 'INSUFFICIENT_INFORMATION'],
    ['a negative balance', { lowestProjectedBalance: -1n }, 'NOT_RECOMMENDED'],
    ['an unpaid bill', { uncoveredObligations: 1 }, 'NOT_RECOMMENDED'],
    [
      'a dip below the buffer',
      { lowestProjectedBalance: 29999n },
      'POSSIBLE_WITH_CAUTION',
    ],
    [
      'more than half the headroom',
      { purchaseAmount: 60001n, lowestProjectedBalance: 89999n },
      'POSSIBLE_WITH_CAUTION',
    ],
    [
      'exactly half the headroom',
      { purchaseAmount: 60000n, lowestProjectedBalance: 90000n },
      'COMFORTABLE',
    ],
    ['a small purchase', {}, 'COMFORTABLE'],
  ] as const)('%s', (_, change, status) => {
    expect(classifyAffordability({ ...base, ...change })).toBe(status);
  });
  it('the spec example (80000 against 125000-30000 room) is POSSIBLE_WITH_CAUTION', () => {
    expect(
      classifyAffordability({
        ...base,
        purchaseAmount: 80000n,
        baselineLowestBalance: 125000n,
        lowestProjectedBalance: 45000n,
      }),
    ).toBe('POSSIBLE_WITH_CAUTION');
  });
});

describe('affordabilityExplanations', () => {
  const figures = {
    currency: 'GHS',
    liquidAccounts: 1,
    purchaseAmount: 200000n,
    safetyBuffer: 30000n,
    baselineLowestBalance: 150000n,
    lowestProjectedBalance: -50000n,
    lowestBalanceDate: day(13),
    uncoveredObligations: 1,
    uncovered: [
      {
        name: 'Monthly Rent',
        amount: 100000n,
        dueDate: day(13),
        type: 'COMMITMENT' as const,
        sourceId: null,
      },
    ],
    excludedIncome: 1,
    status: 'NOT_RECOMMENDED' as const,
  };
  it('explains unpaid bills, the low point and cautious income', () => {
    expect(affordabilityExplanations(figures)).toEqual([
      'Monthly Rent (GHS 1000.00) on 2027-01-01 would not be covered.',
      'Your balance is projected to fall to -GHS 500.00 on 2027-01-01.',
      'Expected income you are not yet sure about is not counted, so the projection is cautious.',
    ]);
  });
  it('asks for accounts when there is no basis', () => {
    expect(
      affordabilityExplanations({
        ...figures,
        status: 'INSUFFICIENT_INFORMATION',
      }),
    ).toHaveLength(1);
  });
});
