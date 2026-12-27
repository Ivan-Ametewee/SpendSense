import { occurrencesBetween } from '../../commitments/domain/recurrence.js';
import type {
  ForecastEvent,
  ForecastInput,
} from '../../forecasting/domain/forecast-input.js';
import type { ScenarioEventInput } from './scenario-event.js';

const DAY_MS = 86_400_000;

/** What the scenario needs to know about the user's real records. */
export interface ScenarioContext {
  /** Commitment of each bill occurrence in the snapshot (by occurrence id). */
  occurrenceCommitment: ReadonlyMap<string, string>;
}

/** Marks a hypothetical event with the scenario event it came from. */
export const scenarioTag = (index: number) => `scenario#${index}`;

function lastDay(input: ForecastInput): Date {
  return new Date(input.startDate.getTime() + (input.horizonDays - 1) * DAY_MS);
}

function hypothetical(
  index: number,
  event: Omit<ForecastEvent, 'sourceId' | 'description'>,
): ForecastEvent {
  return { ...event, sourceId: null, description: scenarioTag(index) };
}

/**
 * Applies hypothetical events to a forecast input, returning a new input
 * (the original, and the user's records, are untouched). Every added or
 * changed event carries the tag of the scenario event that caused it.
 */
export function applyScenario(
  input: ForecastInput,
  events: readonly ScenarioEventInput[],
  context: ScenarioContext,
): ForecastInput {
  let result: ForecastEvent[] = [...input.events];
  events.forEach((e, index) => {
    const tag = scenarioTag(index);
    switch (e.type) {
      case 'ONE_TIME_EXPENSE':
        result.push(
          hypothetical(index, {
            type: 'CONFIRMED_EXPENSE',
            direction: 'OUTFLOW',
            amount: e.amount,
            currency: e.currency,
            date: e.eventDate,
            status: 'EXPECTED',
            confidence: null,
          }),
        );
        break;
      case 'ONE_TIME_INCOME':
        result.push(
          hypothetical(index, {
            type: 'CONFIRMED_INCOME',
            direction: 'INFLOW',
            amount: e.amount,
            currency: e.currency,
            date: e.eventDate,
            status: 'CONFIRMED',
            confidence: 'HIGH',
          }),
        );
        break;
      case 'INCOME_DELAY':
        result = result.map((x) =>
          x.direction === 'INFLOW' &&
          x.sourceId === e.parameters.expectedIncomeId
            ? {
                ...x,
                date: new Date(x.date.getTime() + e.delayDays * DAY_MS),
                description: tag,
              }
            : x,
        );
        break;
      case 'RECURRING_EXPENSE_CHANGE':
        if ('commitmentId' in e.parameters) {
          const { commitmentId, newAmount, effectiveDate } = e.parameters;
          result = result.map((x) =>
            x.sourceId !== null &&
            context.occurrenceCommitment.get(x.sourceId) === commitmentId &&
            x.date >= effectiveDate
              ? { ...x, amount: newAmount, description: tag }
              : x,
          );
        } else if ('amount' in e) {
          for (const date of occurrencesBetween(
            e.eventDate,
            e.parameters.frequency,
            input.startDate,
            lastDay(input),
          )) {
            result.push(
              hypothetical(index, {
                type: 'COMMITMENT',
                direction: 'OUTFLOW',
                amount: e.amount,
                currency: e.currency,
                date,
                status: 'EXPECTED',
                confidence: null,
              }),
            );
          }
        }
        break;
      case 'SAVINGS_ADJUSTMENT':
        for (const date of occurrencesBetween(
          e.eventDate,
          e.parameters.frequency,
          input.startDate,
          lastDay(input),
        )) {
          result.push(
            hypothetical(index, {
              type: 'SAVINGS_CONTRIBUTION',
              direction: 'OUTFLOW',
              amount: e.amount,
              currency: e.currency,
              date,
              status: 'EXPECTED',
              confidence: null,
            }),
          );
        }
        break;
    }
  });
  return { ...input, events: result };
}
