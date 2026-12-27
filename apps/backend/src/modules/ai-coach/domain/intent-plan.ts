import {
  toMinorUnits,
  UNSUPPORTED_REPLY,
  type IntentClassification,
} from './intent.js';

export interface ToolCall {
  tool: string;
  args: Record<string, unknown>;
}

export type IntentPlan =
  | { kind: 'TOOLS'; calls: ToolCall[] }
  | { kind: 'CLARIFY'; text: string; missingInformation: string[] }
  | { kind: 'REPLY'; text: string };

/**
 * Identifies the financial services a question needs (spec §20.7 step 5)
 * from the validated classification: a fixed mapping, so the model never
 * chooses an operation. Missing details become a clarifying question.
 */
export function planFor(c: IntentClassification): IntentPlan {
  const e = c.entities;
  const amount = e.amount ? toMinorUnits(e.amount).toString() : null;
  const horizon = e.horizonDays ?? 30;
  switch (c.intent) {
    case 'FINANCIAL_SUMMARY':
    case 'SAVINGS_PLANNING':
      return {
        kind: 'TOOLS',
        calls: [{ tool: 'get_financial_overview', args: {} }],
      };
    case 'SPENDING_EXPLANATION':
      return {
        kind: 'TOOLS',
        calls: [
          {
            tool: 'get_spending_analysis',
            args: { period: e.period ?? 'MONTH' },
          },
        ],
      };
    case 'CASH_FLOW_FORECAST':
      return {
        kind: 'TOOLS',
        calls: [
          { tool: 'get_cash_flow_forecast', args: { horizonDays: horizon } },
        ],
      };
    case 'COMMITMENT_PRIORITIZATION':
      return {
        kind: 'TOOLS',
        calls: [
          { tool: 'get_financial_overview', args: {} },
          { tool: 'get_cash_flow_forecast', args: { horizonDays: horizon } },
        ],
      };
    case 'AFFORDABILITY_CHECK':
      if (!amount) {
        return {
          kind: 'CLARIFY',
          text: 'How much would it cost? Tell me the price and I can check it against your records.',
          missingInformation: ['purchaseAmount'],
        };
      }
      return {
        kind: 'TOOLS',
        calls: [
          {
            tool: 'assess_affordability',
            args: {
              purchaseAmount: amount,
              ...(e.date ? { purchaseDate: e.date } : {}),
              ...(e.description ? { description: e.description } : {}),
              horizonDays: horizon,
            },
          },
        ],
      };
    case 'SCENARIO_SIMULATION': {
      if (e.scenarioType === 'INCOME_DELAY') {
        return {
          kind: 'REPLY',
          text: 'To see what a late payment would do, open Plan and choose which expected income is delayed. I can then explain the result.',
        };
      }
      const missing = [
        ...(amount ? [] : ['amount']),
        ...(e.date ? [] : ['date']),
      ];
      if (missing.length > 0) {
        return {
          kind: 'CLARIFY',
          text: 'How much is involved, and on what date? Then I can show what would change.',
          missingInformation: missing,
        };
      }
      return {
        kind: 'TOOLS',
        calls: [
          {
            tool: 'simulate_financial_scenario',
            args: {
              horizonDays: horizon,
              events: [
                {
                  type: e.scenarioType ?? 'ONE_TIME_EXPENSE',
                  amount,
                  eventDate: e.date,
                  ...(e.currency ? { currency: e.currency } : {}),
                },
              ],
            },
          },
        ],
      };
    }
    case 'UNSUPPORTED':
      return { kind: 'REPLY', text: UNSUPPORTED_REPLY };
  }
}
