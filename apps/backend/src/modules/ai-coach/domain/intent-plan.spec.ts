import { describe, expect, it } from 'vitest';
import type { IntentClassification } from './intent.js';
import { planFor } from './intent-plan.js';

const c = (
  intent: IntentClassification['intent'],
  entities: IntentClassification['entities'] = {},
) => ({ intent, entities, missingInformation: [] }) as IntentClassification;

describe('planFor', () => {
  it('maps each intent to fixed tools', () => {
    expect(planFor(c('FINANCIAL_SUMMARY'))).toEqual({
      kind: 'TOOLS',
      calls: [{ tool: 'get_financial_overview', args: {} }],
    });
    expect(
      planFor(c('SPENDING_EXPLANATION', { period: 'WEEK' })),
    ).toMatchObject({
      calls: [{ tool: 'get_spending_analysis', args: { period: 'WEEK' } }],
    });
    expect(planFor(c('CASH_FLOW_FORECAST'))).toMatchObject({
      calls: [{ args: { horizonDays: 30 } }],
    });
    expect(planFor(c('COMMITMENT_PRIORITIZATION'))).toMatchObject({
      calls: [{}, {}],
    });
  });

  it('converts amounts to minor units for affordability', () => {
    expect(
      planFor(
        c('AFFORDABILITY_CHECK', {
          amount: '800.5',
          date: '2027-01-02',
          description: 'phone',
        }),
      ),
    ).toEqual({
      kind: 'TOOLS',
      calls: [
        {
          tool: 'assess_affordability',
          args: {
            purchaseAmount: '80050',
            purchaseDate: '2027-01-02',
            description: 'phone',
            horizonDays: 30,
          },
        },
      ],
    });
  });

  it('asks for what is missing instead of guessing', () => {
    expect(planFor(c('AFFORDABILITY_CHECK'))).toMatchObject({
      kind: 'CLARIFY',
      missingInformation: ['purchaseAmount'],
    });
    expect(planFor(c('SCENARIO_SIMULATION', { amount: '50' }))).toMatchObject({
      kind: 'CLARIFY',
      missingInformation: ['date'],
    });
  });

  it('builds a scenario event, and gives fixed replies otherwise', () => {
    expect(
      planFor(
        c('SCENARIO_SIMULATION', {
          amount: '50',
          date: '2027-01-03',
          scenarioType: 'ONE_TIME_INCOME',
        }),
      ),
    ).toMatchObject({
      calls: [
        {
          tool: 'simulate_financial_scenario',
          args: { events: [{ type: 'ONE_TIME_INCOME', amount: '5000' }] },
        },
      ],
    });
    expect(
      planFor(c('SCENARIO_SIMULATION', { scenarioType: 'INCOME_DELAY' })).kind,
    ).toBe('REPLY');
    expect(planFor(c('UNSUPPORTED')).kind).toBe('REPLY');
  });
});
