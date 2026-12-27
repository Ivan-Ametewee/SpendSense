import { z } from 'zod';
import { AffordabilityService } from '../../../affordability/affordability.service.js';
import { toAssessmentView } from '../../../affordability/affordability.view.js';
import { ForecastService } from '../../../forecasting/forecast.service.js';
import { toForecastView } from '../../../forecasting/forecast.view.js';
import { currentPeriod } from '../../../overview/domain/period.js';
import { FinancialOverviewService } from '../../../overview/financial-overview.service.js';
import {
  toBreakdownView,
  toFinancialOverviewView,
  toPeriodSummaryView,
} from '../../../overview/financial-overview.view.js';
import { ScenarioSimulationService } from '../../../scenarios/scenario-simulation.service.js';
import { toScenarioResultView } from '../../../scenarios/scenario.view.js';
import { defineTool } from './financial-tool.js';

const minorAmount = z
  .string()
  .regex(/^[1-9]\d{0,17}$/, 'a positive amount in whole minor units');
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'a YYYY-MM-DD date');
const horizon = z
  .union([
    z.literal(7),
    z.literal(14),
    z.literal(30),
    z.literal(60),
    z.literal(90),
  ])
  .default(30);
const periodKind = z
  .enum(['WEEK', 'MONTH', 'QUARTER', 'YEAR'])
  .default('MONTH');

/** Task 8.3.2: where the user stands now. */
export const financialOverviewTool = (overview: FinancialOverviewService) =>
  defineTool({
    name: 'get_financial_overview',
    description: 'Balances, available funds, this month and upcoming bills.',
    input: z.object({}).strict(),
    execute: async (userId) =>
      toFinancialOverviewView(await overview.overview(userId)),
  });

/** Task 8.3.3: spending by category for this period, against the last. */
export const spendingAnalysisTool = (overview: FinancialOverviewService) =>
  defineTool({
    name: 'get_spending_analysis',
    description:
      'Spending by category this week, month, quarter or year, and how totals compare with the previous one.',
    input: z.object({ period: periodKind }).strict(),
    execute: async (userId, input) => {
      const period = currentPeriod(input.period, new Date());
      const [breakdown, summary] = await Promise.all([
        overview.breakdown(userId, 'EXPENSE', period),
        overview.periodSummary(userId, input.period),
      ]);
      return {
        breakdown: toBreakdownView('EXPENSE', period, breakdown),
        comparison: toPeriodSummaryView(summary),
      };
    },
  });

/** Task 8.3.4: projected balances, from a new stored forecast. */
export const cashFlowForecastTool = (forecasts: ForecastService) =>
  defineTool({
    name: 'get_cash_flow_forecast',
    description: 'Projected daily balances and any shortfall ahead.',
    input: z.object({ horizonDays: horizon }).strict(),
    execute: async (userId, input) =>
      toForecastView(
        await forecasts.generate(userId, { horizonDays: input.horizonDays }),
        'WEEKLY',
      ),
    createdId: (f) => f.forecastId,
  });

/** Task 8.3.5: the deterministic affordability assessment. */
export const affordabilityTool = (affordability: AffordabilityService) =>
  defineTool({
    name: 'assess_affordability',
    description: 'Whether a purchase is affordable, with the reasons.',
    input: z
      .object({
        purchaseAmount: minorAmount,
        purchaseDate: isoDate.optional(),
        description: z.string().max(200).optional(),
        horizonDays: horizon,
      })
      .strict(),
    execute: async (userId, input) =>
      toAssessmentView(await affordability.assess(userId, input)),
    createdId: (a) => a.assessmentId,
  });

const currency = z
  .string()
  .regex(/^[A-Z]{3}$/)
  .default('GHS');
const scenarioEvent = z.discriminatedUnion('type', [
  z
    .object({
      type: z.enum(['ONE_TIME_EXPENSE', 'ONE_TIME_INCOME']),
      amount: minorAmount,
      currency,
      eventDate: isoDate,
    })
    .strict(),
  z
    .object({
      type: z.literal('INCOME_DELAY'),
      delayDays: z.number().int().min(1).max(90),
      expectedIncomeId: z.uuid(),
    })
    .strict(),
]);

/**
 * Task 8.3.6: a one-off what-if, calculated against a fresh snapshot and
 * kept unsaved (traceable, not listed). Income to delay must be the
 * user's: the scenario engine refuses anything outside their snapshot.
 */
export const scenarioSimulationTool = (simulation: ScenarioSimulationService) =>
  defineTool({
    name: 'simulate_financial_scenario',
    description:
      'What happens to projected balances if an expense or income is added, or expected income is delayed.',
    input: z
      .object({
        name: z.string().min(1).max(100).default('Coach what-if'),
        horizonDays: horizon,
        events: z.array(scenarioEvent).min(1).max(5),
      })
      .strict(),
    execute: async (userId, input) => {
      const scenario = await simulation.createCalculated(
        userId,
        {
          name: input.name,
          horizonDays: input.horizonDays,
          events: input.events.map((e) =>
            e.type === 'INCOME_DELAY'
              ? {
                  type: e.type,
                  delayDays: e.delayDays,
                  parameters: { expectedIncomeId: e.expectedIncomeId },
                }
              : e,
          ),
        },
        false,
      );
      return toScenarioResultView(scenario.id, scenario.results[0]);
    },
    createdId: (r) => r.scenarioId,
  });
