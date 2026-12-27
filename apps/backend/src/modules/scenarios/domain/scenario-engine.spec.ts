import { describe, expect, it } from 'vitest';
import type {
  ForecastEvent,
  ForecastInput,
} from '../../forecasting/domain/forecast-input.js';
import { applyScenario } from './scenario-engine.js';

const D = (d: string) => new Date(`${d}T00:00:00Z`);
const SALARY = '00000000-0000-4000-8000-000000000001';
const RENT = '00000000-0000-4000-8000-000000000002';
const real = (over: Partial<ForecastEvent>): ForecastEvent => ({
  type: 'COMMITMENT',
  direction: 'OUTFLOW',
  amount: 100_000n,
  currency: 'GHS',
  date: D('2027-01-05'),
  status: 'EXPECTED',
  confidence: null,
  sourceId: 'occ-1',
  description: 'COMMITMENT',
  ...over,
});
const input: ForecastInput = {
  currency: 'GHS',
  startDate: D('2027-01-01'),
  horizonDays: 30,
  openingBalance: 250_000n,
  events: [
    real({}),
    real({ sourceId: 'occ-2', date: D('2027-01-20') }),
    real({
      type: 'EXPECTED_INCOME',
      direction: 'INFLOW',
      amount: 300_000n,
      date: D('2027-01-25'),
      confidence: 'HIGH',
      sourceId: SALARY,
    }),
  ],
};
const context = {
  occurrenceCommitment: new Map([
    ['occ-1', RENT],
    ['occ-2', RENT],
  ]),
};
const added = (i: ForecastInput) =>
  i.events.filter((e) => e.description.startsWith('scenario#'));

describe('applyScenario', () => {
  it('never changes the input it is given', () => {
    const copy = structuredClone(input);
    applyScenario(
      input,
      [
        {
          type: 'ONE_TIME_EXPENSE',
          amount: 1n,
          currency: 'GHS',
          eventDate: D('2027-01-02'),
        },
      ],
      context,
    );
    expect(input).toEqual(copy);
  });

  it('adds a hypothetical purchase that always counts (6.2.1)', () => {
    const r = applyScenario(
      input,
      [
        {
          type: 'ONE_TIME_EXPENSE',
          amount: 80_000n,
          currency: 'GHS',
          eventDate: D('2027-01-02'),
        },
      ],
      context,
    );
    expect(added(r)).toEqual([
      expect.objectContaining({
        type: 'CONFIRMED_EXPENSE',
        direction: 'OUTFLOW',
        amount: 80_000n,
        description: 'scenario#0',
      }),
    ]);
  });

  it('adds hypothetical income as confirmed (6.2.2)', () => {
    const r = applyScenario(
      input,
      [
        {
          type: 'ONE_TIME_INCOME',
          amount: 50_000n,
          currency: 'GHS',
          eventDate: D('2027-01-03'),
        },
      ],
      context,
    );
    expect(added(r)).toEqual([
      expect.objectContaining({
        type: 'CONFIRMED_INCOME',
        status: 'CONFIRMED',
        confidence: 'HIGH',
      }),
    ]);
  });

  it('delays only the identified expected income (6.2.3)', () => {
    const r = applyScenario(
      input,
      [
        {
          type: 'INCOME_DELAY',
          delayDays: 5,
          parameters: { expectedIncomeId: SALARY },
        },
      ],
      context,
    );
    expect(r.events[2]).toMatchObject({
      date: D('2027-01-30'),
      description: 'scenario#0',
    });
    expect(r.events[0].date).toEqual(D('2027-01-05'));
  });

  it('changes an existing bill from its effective date (6.2.4)', () => {
    const r = applyScenario(
      input,
      [
        {
          type: 'RECURRING_EXPENSE_CHANGE',
          parameters: {
            commitmentId: RENT,
            newAmount: 130_000n,
            effectiveDate: D('2027-01-10'),
          },
        },
      ],
      context,
    );
    expect(r.events.map((e) => e.amount)).toEqual([
      100_000n,
      130_000n,
      300_000n,
    ]);
  });

  it('adds an additional recurring commitment and savings within the horizon (6.2.4)', () => {
    const r = applyScenario(
      input,
      [
        {
          type: 'RECURRING_EXPENSE_CHANGE',
          amount: 15_000n,
          currency: 'GHS',
          eventDate: D('2027-01-03'),
          parameters: { frequency: 'WEEKLY' },
        },
        {
          type: 'SAVINGS_ADJUSTMENT',
          amount: 20_000n,
          currency: 'GHS',
          eventDate: D('2027-01-15'),
          parameters: { frequency: 'MONTHLY' },
        },
      ],
      context,
    );
    const a = added(r);
    expect(a.filter((e) => e.type === 'COMMITMENT').map((e) => e.date)).toEqual(
      [D('2027-01-03'), D('2027-01-10'), D('2027-01-17'), D('2027-01-24')], // weekly from 3 Jan; the 30-day horizon ends 30 Jan
    );
    expect(
      a
        .filter((e) => e.type === 'SAVINGS_CONTRIBUTION')
        .map((e) => [e.date, e.description]),
    ).toEqual([[D('2027-01-15'), 'scenario#1']]);
  });
});
