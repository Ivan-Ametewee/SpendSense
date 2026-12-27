import { describe, expect, it } from 'vitest';
import type { ForecastInput } from '../../forecasting/domain/forecast-input.js';
import { scenarioProblems } from './scenario-validation.js';

const D = (d: string) => new Date(`${d}T00:00:00Z`);
const SALARY = '00000000-0000-4000-8000-000000000001';
const RENT = '00000000-0000-4000-8000-000000000002';
const input: ForecastInput = {
  currency: 'GHS',
  startDate: D('2027-01-01'),
  horizonDays: 30,
  openingBalance: 0n,
  events: [
    {
      type: 'EXPECTED_INCOME',
      direction: 'INFLOW',
      amount: 1n,
      currency: 'GHS',
      date: D('2027-01-25'),
      status: 'EXPECTED',
      confidence: 'HIGH',
      sourceId: SALARY,
      description: '',
    },
    {
      type: 'COMMITMENT',
      direction: 'OUTFLOW',
      amount: 1n,
      currency: 'GHS',
      date: D('2027-01-05'),
      status: 'EXPECTED',
      confidence: null,
      sourceId: 'occ-1',
      description: '',
    },
  ],
};
const ctx = { occurrenceCommitment: new Map([['occ-1', RENT]]) };
const buy = (eventDate: string, currency = 'GHS') => ({
  type: 'ONE_TIME_EXPENSE' as const,
  amount: 1n,
  currency,
  eventDate: D(eventDate),
});

describe('scenarioProblems (6.2.5)', () => {
  it('accepts valid events', () => {
    expect(
      scenarioProblems(
        [
          buy('2027-01-01'),
          buy('2027-01-30'),
          {
            type: 'INCOME_DELAY',
            delayDays: 5,
            parameters: { expectedIncomeId: SALARY },
          },
          {
            type: 'RECURRING_EXPENSE_CHANGE',
            parameters: {
              commitmentId: RENT,
              newAmount: 2n,
              effectiveDate: D('2027-01-05'),
            },
          },
        ],
        input,
        ctx,
      ),
    ).toEqual([]);
  });

  it('refuses empty, past, out-of-horizon and wrong-currency events', () => {
    expect(scenarioProblems([], input, ctx)).toEqual([
      'Add at least one event.',
    ]);
    expect(
      scenarioProblems(
        [buy('2026-12-31'), buy('2027-01-31'), buy('2027-01-02', 'USD')],
        input,
        ctx,
      ),
    ).toEqual([
      'events[0].eventDate must be between 2027-01-01 and 2027-01-30.',
      'events[1].eventDate must be between 2027-01-01 and 2027-01-30.',
      'events[2].currency must be GHS.',
    ]);
  });

  it('refuses delays of unknown income and changes to bills with nothing due', () => {
    expect(
      scenarioProblems(
        [
          {
            type: 'INCOME_DELAY',
            delayDays: 5,
            parameters: { expectedIncomeId: RENT },
          },
          {
            type: 'RECURRING_EXPENSE_CHANGE',
            parameters: {
              commitmentId: RENT,
              newAmount: 2n,
              effectiveDate: D('2027-01-06'),
            },
          },
        ],
        input,
        ctx,
      ),
    ).toEqual([
      'events[0] must identify expected income that is due within the forecast.',
      'events[1] must identify a commitment with payments due within the forecast.',
    ]);
  });
});
