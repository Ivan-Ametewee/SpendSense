import { describe, expect, it } from 'vitest';
import {
  calculateForecast,
  forecastDays,
  insufficientFunds,
  forecastInputFromSnapshot,
  lowestBalance,
  negativeBalance,
  openingBalance,
  projectBalances,
  selectExpenses,
  selectIncome,
} from './forecast-engine.js';
import { DEFAULT_ASSUMPTIONS } from './forecast-assumptions.js';
import type { ForecastEvent, ForecastInput } from './forecast-input.js';

const iso = (d: Date) => d.toISOString().slice(0, 10);

describe('forecastDays (5.3.1)', () => {
  it('gives horizonDays consecutive days from the start day', () => {
    const days = forecastDays(new Date('2026-12-30T00:00:00Z'), 7);
    expect(days.map(iso)).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
      '2027-01-04',
      '2027-01-05',
    ]);
  });

  it('starts on the calendar day of a mid-day start time', () => {
    expect(iso(forecastDays(new Date('2026-12-30T18:45:00Z'), 30)[29])).toBe(
      '2027-01-28',
    );
  });
});

describe('openingBalance (5.3.2)', () => {
  it('sums the captured account balances', () => {
    expect(
      openingBalance({
        totalLiquidAssets: 268_000n,
        accounts: [{ balance: 250_000n }, { balance: 18_000n }],
      }),
    ).toBe(268_000n);
    expect(openingBalance({ totalLiquidAssets: 0n, accounts: [] })).toBe(0n);
  });

  it('refuses an inconsistent snapshot', () => {
    expect(() =>
      openingBalance({ totalLiquidAssets: 1n, accounts: [{ balance: 2n }] }),
    ).toThrow(/do not add up/);
  });
});

describe('forecastInputFromSnapshot', () => {
  it('maps events with income as inflows and everything else as outflows', () => {
    const event = (
      eventType: 'EXPECTED_INCOME' | 'COMMITMENT' | 'DEBT_REPAYMENT',
    ) => ({
      eventType,
      amount: 100n,
      currency: 'GHS',
      eventDate: new Date('2027-01-02T00:00:00Z'),
      status: 'EXPECTED' as const,
      confidence: null,
      sourceId: 'x',
    });
    const input = forecastInputFromSnapshot(
      {
        currency: 'GHS',
        totalLiquidAssets: 5n,
        accounts: [{ balance: 5n }],
        events: [
          event('EXPECTED_INCOME'),
          event('COMMITMENT'),
          event('DEBT_REPAYMENT'),
        ],
      },
      new Date('2026-12-30T15:00:00Z'),
      30,
    );
    expect(input.startDate.toISOString()).toBe('2026-12-30T00:00:00.000Z');
    expect(input.openingBalance).toBe(5n);
    expect(input.events.map((e) => e.direction)).toEqual([
      'INFLOW',
      'OUTFLOW',
      'OUTFLOW',
    ]);
  });
});

const D = (d: string) => new Date(`${d}T00:00:00Z`);
const ev = (over: Partial<ForecastEvent>): ForecastEvent => ({
  type: 'EXPECTED_INCOME',
  direction: 'INFLOW',
  amount: 1000n,
  currency: 'GHS',
  date: D('2027-01-05'),
  status: 'EXPECTED',
  confidence: 'HIGH',
  sourceId: null,
  description: '',
  ...over,
});
const inputWith = (events: ForecastEvent[]): ForecastInput => ({
  currency: 'GHS',
  startDate: D('2027-01-01'),
  horizonDays: 7,
  openingBalance: 0n,
  events,
});
const amounts = (es: { amount: bigint }[]) => es.map((e) => e.amount);

describe('selectIncome (5.3.3)', () => {
  const events = [
    ev({ amount: 1n, confidence: 'HIGH' }),
    ev({ amount: 2n, confidence: 'MEDIUM' }),
    ev({
      amount: 3n,
      type: 'CONFIRMED_INCOME',
      status: 'CONFIRMED',
      confidence: 'LOW',
    }),
    ev({ amount: 4n, date: D('2027-01-08') }), // beyond the 7 days
    ev({ amount: 5n, date: D('2026-12-28') }), // overdue
    ev({ amount: 6n, type: 'COMMITMENT', direction: 'OUTFLOW' }),
  ];

  it('by default counts confirmed and HIGH-confidence income only', () => {
    const r = selectIncome(inputWith(events), DEFAULT_ASSUMPTIONS);
    expect(amounts(r.included)).toEqual([1n, 3n]);
    expect(r.excluded.map((x) => [x.event.amount, x.reason])).toEqual([
      [2n, 'BELOW_CONFIDENCE'],
      [5n, 'BELOW_CONFIDENCE'], // overdue: no longer HIGH
    ]);
  });

  it('dates overdue income on the first day when it is allowed in', () => {
    const r = selectIncome(inputWith(events), {
      ...DEFAULT_ASSUMPTIONS,
      minimumIncomeConfidence: 'LOW',
    });
    expect(amounts(r.included)).toEqual([1n, 2n, 3n, 5n]);
    expect(r.included[3].date).toEqual(D('2027-01-01'));
  });

  it('a lower minimum confidence admits more expected income', () => {
    const r = selectIncome(inputWith(events), {
      ...DEFAULT_ASSUMPTIONS,
      minimumIncomeConfidence: 'MEDIUM',
    });
    expect(amounts(r.included)).toEqual([1n, 2n, 3n]);
  });

  it('delayed HIGH income is no longer counted by default (5.4.2)', () => {
    const r = selectIncome(
      inputWith([ev({ status: 'DELAYED', confidence: 'HIGH' })]),
      DEFAULT_ASSUMPTIONS,
    );
    expect(r.included).toEqual([]);
    expect(r.excluded[0].reason).toBe('BELOW_CONFIDENCE');
  });

  it('leaves out income records the user excluded (5.4.3)', () => {
    const r = selectIncome(
      inputWith([
        ev({ amount: 1n, sourceId: 'a' }),
        ev({ amount: 2n, sourceId: 'b' }),
      ]),
      {
        ...DEFAULT_ASSUMPTIONS,
        excludedIncomeIds: ['b'],
      },
    );
    expect(amounts(r.included)).toEqual([1n]);
    expect(r.excluded.map((x) => [x.event.amount, x.reason])).toEqual([
      [2n, 'EXCLUDED_BY_USER'],
    ]);
  });

  it('assumes income arrives late when asked (5.4.4)', () => {
    const r = selectIncome(
      inputWith([
        ev({ amount: 1n, date: D('2027-01-02') }),
        ev({ amount: 2n, date: D('2027-01-05') }),
      ]),
      { ...DEFAULT_ASSUMPTIONS, incomeDelayDays: 3 },
    );
    expect(r.included.map((e) => [e.amount, e.date])).toEqual([
      [1n, D('2027-01-05')],
    ]);
    expect(
      r.excluded.map((x) => [x.event.amount, x.reason, x.event.date]),
    ).toEqual([[2n, 'DELAYED_BEYOND_HORIZON', D('2027-01-08')]]);
  });

  it('without expected income, no future income counts', () => {
    const r = selectIncome(inputWith(events), {
      ...DEFAULT_ASSUMPTIONS,
      includeExpectedIncome: false,
    });
    expect(r.included).toEqual([]);
    expect(
      r.excluded.every((x) => x.reason === 'EXPECTED_INCOME_EXCLUDED'),
    ).toBe(true);
  });
});

describe('selectExpenses (5.3.4)', () => {
  const out = (
    amount: bigint,
    type: ForecastEvent['type'],
    date = D('2027-01-03'),
  ) => ev({ amount, type, direction: 'OUTFLOW', confidence: null, date });
  const events = [
    out(1n, 'COMMITMENT'),
    out(2n, 'EXPECTED_EXPENSE'),
    out(3n, 'DEBT_REPAYMENT', D('2026-12-20')), // overdue
    out(4n, 'COMMITMENT', D('2027-02-01')), // beyond
    ev({ amount: 5n }), // income
  ];

  it('applies obligations and planned expenses, overdue on the first day', () => {
    const r = selectExpenses(inputWith(events), DEFAULT_ASSUMPTIONS);
    expect(amounts(r.included)).toEqual([1n, 2n, 3n]);
    expect(r.included[2].date).toEqual(D('2027-01-01'));
  });

  it('leaving out planned expenses never drops obligations', () => {
    const r = selectExpenses(inputWith(events), {
      ...DEFAULT_ASSUMPTIONS,
      includePlannedExpenses: false,
    });
    expect(amounts(r.included)).toEqual([1n, 3n]);
    expect(r.excluded.map((x) => [x.event.amount, x.reason])).toEqual([
      [2n, 'PLANNED_EXPENSES_EXCLUDED'],
    ]);
  });
});

describe('projectBalances (5.3.5)', () => {
  it('carries the balance forward day by day (architecture §10.3 example)', () => {
    const input = { ...inputWith([]), openingBalance: 250_000n };
    const out = (amount: bigint, date: string) =>
      ev({ amount, direction: 'OUTFLOW', type: 'COMMITMENT', date: D(date) });
    const points = projectBalances(input, [
      out(100_000n, '2027-01-02'), // rent
      out(20_000n, '2027-01-02'), // electricity
      ev({ amount: 150_000n, date: D('2027-01-04') }), // income
      out(30_000n, '2027-01-05'), // transport
    ]);
    expect(points).toHaveLength(7);
    expect(
      points.map((p) => [
        p.projectedInflow,
        p.projectedOutflow,
        p.projectedBalance,
      ]),
    ).toEqual([
      [0n, 0n, 250_000n],
      [0n, 120_000n, 130_000n],
      [0n, 0n, 130_000n],
      [150_000n, 0n, 280_000n],
      [0n, 30_000n, 250_000n],
      [0n, 0n, 250_000n],
      [0n, 0n, 250_000n],
    ]);
    expect(points[1].events).toHaveLength(2);
    expect(points[3].estimatedInflow).toBe(150_000n); // expected, not confirmed
  });

  it('confirmed income is not an estimate', () => {
    const points = projectBalances(inputWith([]), [
      ev({
        type: 'CONFIRMED_INCOME',
        status: 'CONFIRMED',
        amount: 7n,
        date: D('2027-01-01'),
      }),
      ev({ amount: 5n, date: D('2027-01-01') }),
    ]);
    expect([points[0].projectedInflow, points[0].estimatedInflow]).toEqual([
      12n,
      5n,
    ]);
  });

  it('with no events, every day keeps the opening balance', () => {
    const points = projectBalances(
      { ...inputWith([]), openingBalance: 5n },
      [],
    );
    expect(
      points.every((p) => p.projectedBalance === 5n && p.events.length === 0),
    ).toBe(true);
  });
});

const pointsOf = (...balances: bigint[]) =>
  balances.map((b, i) => ({
    date: new Date(D('2027-01-01').getTime() + i * 86_400_000),
    projectedInflow: 0n,
    estimatedInflow: 0n,
    projectedOutflow: 0n,
    projectedBalance: b,
    events: [],
  }));

describe('lowestBalance (5.3.6)', () => {
  it('finds the lowest balance and the first day it occurs', () => {
    expect(lowestBalance(pointsOf(500n, 120n, 300n, 120n))).toEqual({
      balance: 120n,
      date: D('2027-01-02'),
    });
  });

  it('can be negative', () => {
    expect(lowestBalance(pointsOf(10n, -40n)).balance).toBe(-40n);
  });

  it('needs at least one day', () => {
    expect(() => lowestBalance([])).toThrow(RangeError);
  });
});

describe('negativeBalance (5.3.7)', () => {
  it('reports the first negative day and the deepest shortfall', () => {
    expect(negativeBalance(pointsOf(100n, -10n, 50n, -60n))).toEqual({
      date: D('2027-01-02'),
      amount: 60n,
    });
  });

  it('zero is not negative', () => {
    expect(negativeBalance(pointsOf(100n, 0n, 0n))).toBeNull();
  });
});

describe('insufficientFunds (5.3.8)', () => {
  const points = pointsOf(50_000n, 15_000n, 30_000n);

  it('no risk while the balance stays at or above the (zero) buffer', () => {
    expect(insufficientFunds(points, DEFAULT_ASSUMPTIONS)).toBeNull();
    expect(
      insufficientFunds(points, {
        ...DEFAULT_ASSUMPTIONS,
        shortfallRule: 'BELOW_ZERO',
        safetyBuffer: 20_000n,
      }),
    ).toBeNull();
  });

  it('BELOW_SAFETY_BUFFER: dipping under the buffer is a shortfall', () => {
    expect(
      insufficientFunds(points, {
        ...DEFAULT_ASSUMPTIONS,
        shortfallRule: 'BELOW_SAFETY_BUFFER',
        safetyBuffer: 20_000n,
      }),
    ).toEqual({ date: D('2027-01-02'), amount: 5_000n });
  });
});

describe('calculateForecast', () => {
  const rent = ev({
    type: 'COMMITMENT',
    direction: 'OUTFLOW',
    amount: 100_000n,
    date: D('2027-01-03'),
    confidence: null,
  });
  const salary = ev({
    amount: 150_000n,
    date: D('2027-01-05'),
    confidence: 'MEDIUM',
  });

  it('reports a shortfall with its date when uncertain income is left out', () => {
    const input = { ...inputWith([rent, salary]), openingBalance: 80_000n };
    const r = calculateForecast(input, DEFAULT_ASSUMPTIONS);
    expect(r).toMatchObject({
      startingBalance: 80_000n,
      lowestProjectedBalance: -20_000n,
      lowestBalanceDate: D('2027-01-03'),
      shortfallRisk: true,
      riskDate: D('2027-01-03'),
      shortfallAmount: 20_000n,
    });
    expect(r.excludedEvents.map((x) => x.reason)).toEqual(['BELOW_CONFIDENCE']);
    expect(r.points.at(-1)!.projectedBalance).toBe(-20_000n);
  });

  it('riskDate stays null when no shortfall occurs', () => {
    const early = { ...salary, date: D('2027-01-02') }; // salary before rent
    const input = { ...inputWith([rent, early]), openingBalance: 80_000n };
    const r = calculateForecast(input, {
      ...DEFAULT_ASSUMPTIONS,
      minimumIncomeConfidence: 'MEDIUM',
    });
    expect(r.shortfallRisk).toBe(false);
    expect(r.riskDate).toBeNull();
    expect(r.shortfallAmount).toBe(0n);
    expect(r.lowestProjectedBalance).toBe(80_000n); // day 1, before anything moves
  });

  it('is reproducible: same input and assumptions, same result', () => {
    const input = { ...inputWith([rent, salary]), openingBalance: 80_000n };
    expect(calculateForecast(input, DEFAULT_ASSUMPTIONS)).toEqual(
      calculateForecast(input, DEFAULT_ASSUMPTIONS),
    );
  });

  it('refuses an invalid input', () => {
    expect(() =>
      calculateForecast(
        { ...inputWith([]), horizonDays: 3 as never },
        DEFAULT_ASSUMPTIONS,
      ),
    ).toThrow(/horizonDays/);
  });
});

describe('delayed salary', () => {
  it('a late salary can turn a safe month into a shortfall', () => {
    const rent = ev({
      type: 'COMMITMENT',
      direction: 'OUTFLOW',
      amount: 100_000n,
      date: D('2027-01-04'),
      confidence: null,
    });
    const salary = ev({ amount: 150_000n, date: D('2027-01-03') });
    const input = { ...inputWith([rent, salary]), openingBalance: 50_000n };
    expect(calculateForecast(input, DEFAULT_ASSUMPTIONS).shortfallRisk).toBe(
      false,
    );
    const late = calculateForecast(input, {
      ...DEFAULT_ASSUMPTIONS,
      incomeDelayDays: 2,
    });
    expect(late).toMatchObject({
      shortfallRisk: true,
      riskDate: D('2027-01-04'),
      shortfallAmount: 50_000n,
    });
  });
});
