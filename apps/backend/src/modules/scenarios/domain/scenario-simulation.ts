import { formatDateOnly } from '../../../common/validation/date-only.js';
import type { ForecastAssumptions } from '../../forecasting/domain/forecast-assumptions.js';
import { calculateForecast } from '../../forecasting/domain/forecast-engine.js';
import type { ForecastInput } from '../../forecasting/domain/forecast-input.js';
import type { ForecastResult } from '../../forecasting/domain/forecast-output.js';
import { applyScenario, type ScenarioContext } from './scenario-engine.js';
import type { ScenarioEventInput } from './scenario-event.js';

/**
 * Scenario balance calculation (Task 6.2.6): the baseline and the
 * scenario run through the same deterministic forecast engine with the
 * same assumptions; only the hypothetical events differ.
 */
export function simulate(
  input: ForecastInput,
  events: readonly ScenarioEventInput[],
  context: ScenarioContext,
  assumptions: ForecastAssumptions,
): { baseline: ForecastResult; scenario: ForecastResult } {
  return {
    baseline: calculateForecast(input, assumptions),
    scenario: calculateForecast(
      applyScenario(input, events, context),
      assumptions,
    ),
  };
}

/** A real bill or repayment the scenario leaves without the money for it. */
export interface AffectedCommitment {
  sourceId: string;
  type: string;
  amount: bigint;
  date: Date;
}

/**
 * Scenario shortfall detection (Task 6.2.7): the real obligations due on a
 * day the scenario balance is below zero while the baseline was not, i.e.
 * the bills the scenario makes unaffordable.
 */
export function affectedCommitments(
  baseline: ForecastResult,
  scenario: ForecastResult,
): AffectedCommitment[] {
  return scenario.points.flatMap((p, i) => {
    if (p.projectedBalance >= 0n || baseline.points[i].projectedBalance < 0n) {
      return [];
    }
    return p.events
      .filter(
        (e) =>
          e.direction === 'OUTFLOW' &&
          e.sourceId !== null &&
          (e.type === 'COMMITMENT' || e.type === 'DEBT_REPAYMENT'),
      )
      .map((e) => ({
        sourceId: e.sourceId!,
        type: e.type,
        amount: e.amount,
        date: p.date,
      }));
  });
}

export interface ScenarioComparison {
  baselineMinimumBalance: bigint;
  scenarioMinimumBalance: bigint;
  /** scenario - baseline (negative: the scenario leaves less). */
  difference: bigint;
  /** The scenario's lowest balance is below the safety buffer. */
  safetyBufferBreached: boolean;
  baselineRiskDate: Date | null;
  scenarioRiskDate: Date | null;
  affectedCommitments: AffectedCommitment[];
}

/** Scenario comparison against the baseline (Task 6.2.8). */
export function compareWithBaseline(
  baseline: ForecastResult,
  scenario: ForecastResult,
  safetyBuffer: bigint,
): ScenarioComparison {
  return {
    baselineMinimumBalance: baseline.lowestProjectedBalance,
    scenarioMinimumBalance: scenario.lowestProjectedBalance,
    difference:
      scenario.lowestProjectedBalance - baseline.lowestProjectedBalance,
    safetyBufferBreached: scenario.lowestProjectedBalance < safetyBuffer,
    baselineRiskDate: baseline.riskDate,
    scenarioRiskDate: scenario.riskDate,
    affectedCommitments: affectedCommitments(baseline, scenario),
  };
}

const money = (minor: bigint, currency: string) => {
  const sign = minor < 0n ? '-' : '';
  const abs = minor < 0n ? -minor : minor;
  return `${sign}${currency} ${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`;
};

/** Plain-language assumptions behind a result (spec §17.1). */
export function scenarioAssumptions(
  events: readonly ScenarioEventInput[],
  assumptions: ForecastAssumptions,
  currency: string,
): string[] {
  const lines = events.map((e) => {
    switch (e.type) {
      case 'ONE_TIME_EXPENSE':
        return `${money(e.amount, currency)} is spent on ${formatDateOnly(e.eventDate)}.`;
      case 'ONE_TIME_INCOME':
        return `${money(e.amount, currency)} arrives on ${formatDateOnly(e.eventDate)} for certain.`;
      case 'INCOME_DELAY':
        return `The selected expected income arrives ${e.delayDays} day(s) late.`;
      case 'RECURRING_EXPENSE_CHANGE':
        if ('amount' in e) {
          return `An additional ${e.parameters.frequency.toLowerCase()} commitment of ${money(e.amount, currency)} starts on ${formatDateOnly(e.eventDate)}.`;
        }
        return `The selected commitment costs ${money(e.parameters.newAmount, currency)} from ${formatDateOnly(e.parameters.effectiveDate)}.`;
      case 'SAVINGS_ADJUSTMENT':
        return `${money(e.amount, currency)} is saved ${e.parameters.frequency.toLowerCase()} from ${formatDateOnly(e.eventDate)}.`;
    }
  });
  if (!events.some((e) => e.type === 'INCOME_DELAY')) {
    lines.push('Existing expected income remains unchanged.');
  }
  lines.push(
    assumptions.includeExpectedIncome
      ? `Only expected income with ${assumptions.minimumIncomeConfidence} confidence or better is counted.`
      : 'No future income is counted.',
  );
  return lines;
}
