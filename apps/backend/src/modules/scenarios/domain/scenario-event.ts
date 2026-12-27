import { parseDateOnly } from '../../../common/validation/date-only.js';
import {
  SUPPORTED_FREQUENCIES,
  type SupportedFrequency,
} from '../../commitments/dto/create-commitment.dto.js';

/**
 * Hypothetical changes a scenario can make (Task 6.1.2, spec §17.2).
 * Amounts are positive minor units; dates are UTC calendar days. They exist
 * only in scenario tables and in memory, never as real records.
 */
export type ScenarioEventInput =
  /** A purchase or unexpected expense on a day. */
  | {
      type: 'ONE_TIME_EXPENSE';
      amount: bigint;
      currency: string;
      eventDate: Date;
    }
  /** Extra money arriving on a day. */
  | {
      type: 'ONE_TIME_INCOME';
      amount: bigint;
      currency: string;
      eventDate: Date;
    }
  /** A recorded expected income arriving `delayDays` later. */
  | {
      type: 'INCOME_DELAY';
      delayDays: number;
      parameters: { expectedIncomeId: string };
    }
  /**
   * With a commitmentId: an existing bill costs `newAmount` from
   * `effectiveDate`. Without: an additional recurring bill of `amount`
   * starting on `eventDate`.
   */
  | {
      type: 'RECURRING_EXPENSE_CHANGE';
      parameters: {
        commitmentId: string;
        newAmount: bigint;
        effectiveDate: Date;
      };
    }
  | {
      type: 'RECURRING_EXPENSE_CHANGE';
      amount: bigint;
      currency: string;
      eventDate: Date;
      parameters: { frequency: SupportedFrequency };
    }
  /** Setting aside `amount` into savings every period from `eventDate`. */
  | {
      type: 'SAVINGS_ADJUSTMENT';
      amount: bigint;
      currency: string;
      eventDate: Date;
      parameters: { frequency: SupportedFrequency };
    };

export type ScenarioEventType = ScenarioEventInput['type'];

export const SCENARIO_EVENT_TYPES: readonly ScenarioEventType[] = [
  'ONE_TIME_EXPENSE',
  'ONE_TIME_INCOME',
  'INCOME_DELAY',
  'RECURRING_EXPENSE_CHANGE',
  'SAVINGS_ADJUSTMENT',
];

/** Most hypothetical events one scenario may hold. */
export const MAX_SCENARIO_EVENTS = 20;

/** A scenario event as received (strings, as in the API and JSON storage). */
export interface RawScenarioEvent {
  type: ScenarioEventType;
  amount?: string | null;
  currency?: string | null;
  eventDate?: string | null;
  delayDays?: number | null;
  parameters?: Record<string, unknown> | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AMOUNT = /^[1-9]\d{0,17}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Checks a raw event has what its type needs and converts it; returns the
 * problems instead when it does not.
 */
export function parseScenarioEvent(
  raw: RawScenarioEvent,
): { event: ScenarioEventInput } | { problems: string[] } {
  const problems: string[] = [];
  const p = raw.parameters ?? {};
  const need = (ok: boolean, message: string) => {
    if (!ok) problems.push(message);
  };
  const amount = (v: unknown, field: string) => {
    need(
      typeof v === 'string' && AMOUNT.test(v),
      `${field} must be a positive amount in minor units`,
    );
    return typeof v === 'string' && AMOUNT.test(v) ? BigInt(v) : 0n;
  };
  const date = (v: unknown, field: string) => {
    const ok =
      typeof v === 'string' && DATE.test(v) && !Number.isNaN(Date.parse(v));
    need(ok, `${field} must be a date (YYYY-MM-DD)`);
    return ok ? parseDateOnly(v) : new Date(0);
  };
  const currency = () => {
    need(typeof raw.currency === 'string', 'currency is required');
    return raw.currency ?? '';
  };
  const frequency = () => {
    const f = p.frequency;
    const ok =
      typeof f === 'string' &&
      (SUPPORTED_FREQUENCIES as readonly string[]).includes(f);
    need(
      ok,
      `parameters.frequency must be one of ${SUPPORTED_FREQUENCIES.join(', ')}`,
    );
    return (ok ? f : 'MONTHLY') as SupportedFrequency;
  };

  let event: ScenarioEventInput;
  switch (raw.type) {
    case 'ONE_TIME_EXPENSE':
    case 'ONE_TIME_INCOME':
      event = {
        type: raw.type,
        amount: amount(raw.amount, 'amount'),
        currency: currency(),
        eventDate: date(raw.eventDate, 'eventDate'),
      };
      break;
    case 'INCOME_DELAY': {
      const id = p.expectedIncomeId;
      need(
        typeof id === 'string' && UUID.test(id),
        'parameters.expectedIncomeId must identify the expected income',
      );
      need(
        Number.isInteger(raw.delayDays) && (raw.delayDays ?? 0) >= 1,
        'delayDays must be at least 1',
      );
      event = {
        type: 'INCOME_DELAY',
        delayDays: raw.delayDays ?? 0,
        parameters: { expectedIncomeId: typeof id === 'string' ? id : '' },
      };
      break;
    }
    case 'RECURRING_EXPENSE_CHANGE':
      if (p.commitmentId !== undefined) {
        need(
          typeof p.commitmentId === 'string' && UUID.test(p.commitmentId),
          'parameters.commitmentId must be an id',
        );
        event = {
          type: 'RECURRING_EXPENSE_CHANGE',
          parameters: {
            commitmentId:
              typeof p.commitmentId === 'string' ? p.commitmentId : '',
            newAmount: amount(p.newAmount, 'parameters.newAmount'),
            effectiveDate: date(p.effectiveDate, 'parameters.effectiveDate'),
          },
        };
      } else {
        event = {
          type: 'RECURRING_EXPENSE_CHANGE',
          amount: amount(raw.amount, 'amount'),
          currency: currency(),
          eventDate: date(raw.eventDate, 'eventDate'),
          parameters: { frequency: frequency() },
        };
      }
      break;
    case 'SAVINGS_ADJUSTMENT':
      event = {
        type: 'SAVINGS_ADJUSTMENT',
        amount: amount(raw.amount, 'amount'),
        currency: currency(),
        eventDate: date(raw.eventDate, 'eventDate'),
        parameters: { frequency: frequency() },
      };
      break;
    default:
      return {
        problems: [`Unsupported scenario event type ${String(raw.type)}`],
      };
  }
  return problems.length > 0 ? { problems } : { event };
}
