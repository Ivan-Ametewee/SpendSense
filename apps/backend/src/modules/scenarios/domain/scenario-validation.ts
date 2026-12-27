import { formatDateOnly } from '../../../common/validation/date-only.js';
import type { ForecastInput } from '../../forecasting/domain/forecast-input.js';
import type { ScenarioContext } from './scenario-engine.js';
import {
  MAX_SCENARIO_EVENTS,
  type ScenarioEventInput,
} from './scenario-event.js';

const DAY_MS = 86_400_000;

/**
 * Scenario input validation (Task 6.2.5): every event must be in the
 * scenario's currency, fall within the forecast (today to its last day),
 * and refer only to the user's own records that the forecast includes.
 * Returns the problems, empty when the scenario can be simulated.
 */
export function scenarioProblems(
  events: readonly ScenarioEventInput[],
  input: ForecastInput,
  context: ScenarioContext,
): string[] {
  const problems: string[] = [];
  if (events.length === 0) problems.push('Add at least one event.');
  if (events.length > MAX_SCENARIO_EVENTS) {
    problems.push(`A scenario can hold at most ${MAX_SCENARIO_EVENTS} events.`);
  }
  const last = new Date(
    input.startDate.getTime() + (input.horizonDays - 1) * DAY_MS,
  );
  const inWindow = (date: Date, field: string, i: number) => {
    if (date < input.startDate || date > last) {
      problems.push(
        `events[${i}].${field} must be between ${formatDateOnly(input.startDate)} and ${formatDateOnly(last)}.`,
      );
    }
  };
  events.forEach((e, i) => {
    if ('currency' in e && e.currency !== input.currency) {
      problems.push(`events[${i}].currency must be ${input.currency}.`);
    }
    if ('eventDate' in e) inWindow(e.eventDate, 'eventDate', i);
    if (e.type === 'INCOME_DELAY') {
      const known = input.events.some(
        (x) =>
          x.direction === 'INFLOW' &&
          x.sourceId === e.parameters.expectedIncomeId,
      );
      if (!known) {
        problems.push(
          `events[${i}] must identify expected income that is due within the forecast.`,
        );
      }
    }
    if (
      e.type === 'RECURRING_EXPENSE_CHANGE' &&
      'commitmentId' in e.parameters
    ) {
      const { commitmentId, effectiveDate } = e.parameters;
      inWindow(effectiveDate, 'parameters.effectiveDate', i);
      const affected = input.events.some(
        (x) =>
          x.sourceId !== null &&
          context.occurrenceCommitment.get(x.sourceId) === commitmentId &&
          x.date >= effectiveDate,
      );
      if (!affected) {
        problems.push(
          `events[${i}] must identify a commitment with payments due within the forecast.`,
        );
      }
    }
  });
  return problems;
}
