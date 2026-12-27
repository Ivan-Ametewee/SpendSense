import { describe, expect, it } from 'vitest';
import { parseScenarioEvent } from './scenario-event.js';

const ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const D = (d: string) => new Date(`${d}T00:00:00Z`);

describe('parseScenarioEvent (6.1.2)', () => {
  it('parses the spec 17.2 examples', () => {
    expect(
      parseScenarioEvent({
        type: 'ONE_TIME_EXPENSE',
        amount: '80000',
        currency: 'GHS',
        eventDate: '2026-12-20',
      }),
    ).toEqual({
      event: {
        type: 'ONE_TIME_EXPENSE',
        amount: 80000n,
        currency: 'GHS',
        eventDate: D('2026-12-20'),
      },
    });
    expect(
      parseScenarioEvent({
        type: 'INCOME_DELAY',
        delayDays: 5,
        parameters: { expectedIncomeId: ID },
      }),
    ).toEqual({
      event: {
        type: 'INCOME_DELAY',
        delayDays: 5,
        parameters: { expectedIncomeId: ID },
      },
    });
    expect(
      parseScenarioEvent({
        type: 'RECURRING_EXPENSE_CHANGE',
        parameters: {
          commitmentId: ID,
          newAmount: '150000',
          effectiveDate: '2027-01-01',
        },
      }),
    ).toEqual({
      event: {
        type: 'RECURRING_EXPENSE_CHANGE',
        parameters: {
          commitmentId: ID,
          newAmount: 150000n,
          effectiveDate: D('2027-01-01'),
        },
      },
    });
    expect(
      parseScenarioEvent({
        type: 'SAVINGS_ADJUSTMENT',
        amount: '20000',
        currency: 'GHS',
        eventDate: '2027-01-01',
        parameters: { frequency: 'MONTHLY' },
      }),
    ).toMatchObject({
      event: { amount: 20000n, parameters: { frequency: 'MONTHLY' } },
    });
  });

  it('an additional recurring bill needs amount, currency, start and frequency', () => {
    expect(
      parseScenarioEvent({
        type: 'RECURRING_EXPENSE_CHANGE',
        amount: '15000',
        currency: 'GHS',
        eventDate: '2027-01-03',
        parameters: { frequency: 'MONTHLY' },
      }),
    ).toMatchObject({ event: { amount: 15000n, eventDate: D('2027-01-03') } });
  });

  it('reports what is missing', () => {
    expect(parseScenarioEvent({ type: 'ONE_TIME_EXPENSE' })).toEqual({
      problems: [
        'amount must be a positive amount in minor units',
        'currency is required',
        'eventDate must be a date (YYYY-MM-DD)',
      ],
    });
    expect(parseScenarioEvent({ type: 'INCOME_DELAY', delayDays: 5 })).toEqual({
      problems: [
        'parameters.expectedIncomeId must identify the expected income',
      ],
    });
    expect(
      parseScenarioEvent({
        type: 'SAVINGS_ADJUSTMENT',
        amount: '1',
        currency: 'GHS',
        eventDate: '2027-01-01',
        parameters: { frequency: 'CUSTOM' },
      }),
    ).toMatchObject({
      problems: [expect.stringContaining('parameters.frequency')],
    });
  });
});
