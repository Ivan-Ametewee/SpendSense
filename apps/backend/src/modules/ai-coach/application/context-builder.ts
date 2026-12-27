import { moneyText } from '../../../common/money/money-text.js';
import type {
  ExplanationInput,
  Fact,
  FactKind,
} from '../domain/explanation.js';
import type { ToolOutcome } from './tools/tool-executor.service.js';

type Json = Record<string, unknown>;
const str = (o: Json, k: string) => (typeof o[k] === 'string' ? o[k] : null);

/**
 * Context preparation (Task 8.4.2): turns verified tool results into a
 * short list of labelled facts. Money is formatted here so the model
 * never does arithmetic, and each fact says whether it is recorded,
 * projected, estimated or hypothetical.
 */
export function buildExplanationContext(
  question: string,
  intent: string,
  outcomes: readonly ToolOutcome[],
): ExplanationInput {
  const facts: Fact[] = [];
  const assumptions: string[] = [];
  const notes: string[] = [];
  const add = (label: string, value: string, kind: FactKind, amount?: bigint) =>
    facts.push({
      id: `F${facts.length + 1}`,
      label,
      value,
      kind,
      ...(amount === undefined ? {} : { amount }),
    });
  const money = (
    o: Json,
    k: string,
    currency: string,
    label: string,
    kind: FactKind,
  ) => {
    const v = str(o, k);
    if (v !== null && /^-?\d+$/.test(v))
      add(label, moneyText(BigInt(v), currency), kind, BigInt(v));
  };

  for (const outcome of outcomes) {
    if (outcome.status !== 'OK') {
      notes.push(
        outcome.status === 'ERROR'
          ? `The ${outcome.tool} calculation could not run: ${outcome.message}`
          : `The ${outcome.tool} calculation could not run with the details given.`,
      );
      continue;
    }
    const o = outcome.output as Json;
    const c = str(o, 'currency') ?? 'GHS';
    switch (outcome.tool) {
      case 'get_financial_overview':
        money(
          o,
          'totalLiquidAssets',
          c,
          'Cash, bank and Mobile Money balance',
          'RECORDED',
        );
        money(o, 'totalSavings', c, 'Savings balance', 'RECORDED');
        money(
          o,
          'upcomingObligations',
          c,
          'Bills and repayments due soon',
          'RECORDED',
        );
        money(
          o,
          'availableFunds',
          c,
          'Available after bills due soon',
          'RECORDED',
        );
        money(o, 'incomeThisMonth', c, 'Income this month', 'RECORDED');
        money(o, 'expensesThisMonth', c, 'Spending this month', 'RECORDED');
        money(o, 'totalLiabilities', c, 'Debts owed', 'RECORDED');
        break;
      case 'get_spending_analysis': {
        const b = o.breakdown as Json;
        const bc = str(b, 'currency') ?? c;
        money(
          b,
          'total',
          bc,
          `Spending ${str(b, 'startDate')} to ${str(b, 'endDate')}`,
          'RECORDED',
        );
        for (const cat of ((b.categories as Json[]) ?? []).slice(0, 5)) {
          money(
            cat,
            'amount',
            bc,
            `Spending on ${str(cat, 'name')}`,
            'RECORDED',
          );
        }
        const t = ((o.comparison as Json).totals as Json[] | undefined)?.[0];
        if (t)
          money(
            t,
            'previousExpenses',
            bc,
            'Spending in the previous period',
            'RECORDED',
          );
        break;
      }
      case 'get_cash_flow_forecast':
        money(o, 'startingBalance', c, 'Balance today', 'RECORDED');
        money(
          o,
          'lowestProjectedBalance',
          c,
          `Lowest projected balance in ${String(o.horizonDays)} days`,
          'PROJECTED',
        );
        add(
          'Projected shortfall date',
          str(o, 'riskDate') ?? 'none in the forecast period',
          'PROJECTED',
        );
        assumptions.push(
          'Forecasts count only income marked as highly certain.',
        );
        break;
      case 'assess_affordability': {
        add(
          'Affordability outcome',
          str(o, 'status') ?? 'UNKNOWN',
          'PROJECTED',
        );
        money(o, 'purchaseAmount', c, 'Purchase amount', 'HYPOTHETICAL');
        money(o, 'currentAvailableFunds', c, 'Balance today', 'RECORDED');
        money(
          o,
          'projectedPostPurchaseBalance',
          c,
          'Balance right after the purchase',
          'PROJECTED',
        );
        money(
          o,
          'lowestProjectedBalance',
          c,
          'Lowest projected balance after the purchase',
          'PROJECTED',
        );
        money(o, 'safetyBuffer', c, 'Safety buffer', 'RECORDED');
        const next = o.nextCriticalObligation as Json | null;
        if (next)
          money(
            next,
            'amount',
            c,
            `Next bill: ${str(next, 'name')} due ${str(next, 'dueDate')}`,
            'RECORDED',
          );
        notes.push(...((o.explanations as string[]) ?? []));
        break;
      }
      case 'simulate_financial_scenario':
        money(
          o,
          'baselineMinimumBalance',
          c,
          'Lowest projected balance without the change',
          'PROJECTED',
        );
        money(
          o,
          'scenarioMinimumBalance',
          c,
          'Lowest projected balance with the change',
          'HYPOTHETICAL',
        );
        money(o, 'difference', c, 'Difference', 'HYPOTHETICAL');
        add(
          'Shortfall date with the change',
          str(o, 'scenarioRiskDate') ?? 'none',
          'HYPOTHETICAL',
        );
        assumptions.push(...((o.assumptions as string[]) ?? []));
        break;
    }
  }
  return { question, intent, facts, assumptions, notes };
}
