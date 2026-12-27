import { describe, expect, it } from 'vitest';
import { DEFAULT_ASSUMPTIONS } from '../../forecasting/domain/forecast-assumptions.js';
import { calculateForecast } from '../../forecasting/domain/forecast-engine.js';
import type {
  ForecastEvent,
  ForecastInput,
} from '../../forecasting/domain/forecast-input.js';
import {
  assessResilience,
  availableLiquidFunds,
  cashFlowStability,
  debtPressure,
  emergencyFundCoverage,
  incomeReliability,
  obligationCoverage,
  type ResilienceInput,
} from './resilience.js';

const START = new Date('2026-12-19T00:00:00Z');
const day = (n: number) => new Date(START.getTime() + n * 86_400_000);
const ev = (
  type: ForecastEvent['type'],
  amount: bigint,
  d: number,
  extra: Partial<ForecastEvent> = {},
): ForecastEvent => ({
  type,
  direction: type.endsWith('INCOME') ? 'INFLOW' : 'OUTFLOW',
  amount,
  currency: 'GHS',
  date: day(d),
  status: 'EXPECTED',
  confidence: type.endsWith('INCOME') ? 'HIGH' : null,
  sourceId: null,
  description: type,
  ...extra,
});
const BUFFER = 30000n;
function make(
  opening: bigint,
  events: ForecastEvent[],
  over: Partial<ResilienceInput> = {},
): ResilienceInput {
  const forecastInput: ForecastInput = {
    currency: 'GHS',
    startDate: START,
    horizonDays: 90,
    openingBalance: opening,
    events,
  };
  return {
    liquidAccounts: 1,
    savingsAccounts: 1,
    savingsBalance: 150000n,
    forecastInput,
    forecast: calculateForecast(forecastInput, {
      ...DEFAULT_ASSUMPTIONS,
      safetyBuffer: BUFFER,
    }),
    safetyBuffer: BUFFER,
    ...over,
  };
}
const rent = ev('COMMITMENT', 100000n, 5);
const salary = ev('EXPECTED_INCOME', 300000n, 10);

describe('obligationCoverage (7.2.2)', () => {
  it('covered by money on hand', () => {
    expect(obligationCoverage(make(200000n, [rent]))).toEqual({
      status: 'COVERED',
      value: 2,
    });
  });
  it('covered only thanks to income arriving first', () => {
    const lateRent = ev('COMMITMENT', 100000n, 12);
    expect(obligationCoverage(make(50000n, [salary, lateRent]))).toEqual({
      status: 'COVERED_BY_EXPECTED_INCOME',
      value: 0.5,
    });
  });
  it('not covered when the balance goes negative', () => {
    expect(obligationCoverage(make(50000n, [rent, salary])).status).toBe(
      'NOT_COVERED',
    );
  });
  it('counts overdue bills and ignores those after 30 days', () => {
    const overdue = ev('COMMITMENT', 100000n, -3, { status: 'OVERDUE' });
    expect(
      obligationCoverage(
        make(100000n, [overdue, ev('COMMITMENT', 999999n, 40)]),
      ).value,
    ).toBe(1);
  });
  it('unavailable without accounts', () => {
    expect(
      obligationCoverage(make(0n, [rent], { liquidAccounts: 0 })).status,
    ).toBe('UNAVAILABLE');
  });
});

describe('emergencyFundCoverage (7.2.3)', () => {
  it('months of bills the savings cover', () => {
    expect(emergencyFundCoverage(make(0n, [rent]))).toEqual({
      status: 'MONTHS',
      value: 1.5,
    });
  });
  it('unavailable without savings accounts or bills to measure against', () => {
    expect(
      emergencyFundCoverage(make(0n, [rent], { savingsAccounts: 0 })).reason,
    ).toBe('No savings accounts have been added yet.');
    expect(emergencyFundCoverage(make(0n, [])).status).toBe('UNAVAILABLE');
  });
});

describe('incomeReliability (7.2.4)', () => {
  it.each([
    [[salary], 'HIGH', 0],
    [
      [salary, ev('EXPECTED_INCOME', 100000n, 12, { confidence: 'MEDIUM' })],
      'MODERATE',
      25,
    ],
    [
      [
        ev('EXPECTED_INCOME', 100000n, 12, {
          status: 'DELAYED',
          confidence: 'HIGH',
        }),
        ev('CONFIRMED_INCOME', 50000n, 3, { status: 'CONFIRMED' }),
      ],
      'LOW',
      66.66,
    ],
  ] as const)('%#', (events, status, value) => {
    expect(incomeReliability(make(0n, [...events]))).toEqual({ status, value });
  });
  it('unavailable with no expected income', () => {
    expect(incomeReliability(make(0n, [rent])).status).toBe('UNAVAILABLE');
  });
});

describe('debtPressure', () => {
  it('repayments against cash on hand plus income', () => {
    const repay = ev('DEBT_REPAYMENT', 100000n, 7);
    expect(debtPressure(make(200000n, [repay, salary]))).toEqual({
      status: 'LOW',
      value: 20,
    });
    expect(debtPressure(make(0n, [repay, salary]))).toEqual({
      status: 'MODERATE',
      value: 33.33,
    });
    expect(debtPressure(make(0n, [repay]))).toEqual({
      status: 'HIGH',
      value: null,
    });
    expect(debtPressure(make(0n, []))).toEqual({ status: 'LOW', value: 0 });
  });
});

describe('cashFlowStability and liquidity (7.2.5)', () => {
  it('stable, needs attention, at risk', () => {
    expect(cashFlowStability(make(200000n, [])).status).toBe('STABLE');
    expect(cashFlowStability(make(120000n, [rent]))).toEqual({
      status: 'NEEDS_ATTENTION',
      value: 94.44,
    });
    expect(cashFlowStability(make(50000n, [rent])).status).toBe('AT_RISK');
  });
  it('available liquid funds after near-term bills', () => {
    expect(availableLiquidFunds(make(120000n, [rent]))).toBe(20000n);
    expect(
      availableLiquidFunds(make(0n, [], { liquidAccounts: 0 })),
    ).toBeNull();
  });
});

describe('assessResilience (7.2.6)', () => {
  it('aggregates indicators and recommends only where needed', () => {
    const a = assessResilience(make(120000n, [rent, salary]));
    expect(a.indicators.upcomingObligationCoverage.status).toBe('COVERED');
    expect(a.recommendations.map((r) => r.indicator)).toEqual([
      'emergencyFundCoverageMonths',
      'cashFlowStability',
    ]);
    expect(a.recommendations[0].message).toBe(
      'Building additional emergency savings could improve your financial preparedness.',
    );
  });
});
