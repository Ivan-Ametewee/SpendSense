import { formatDateOnly } from '../../common/validation/date-only.js';

interface StoredScenarioEvent {
  id: string;
  type: string;
  amount: bigint | null;
  currency: string | null;
  eventDate: Date | null;
  delayDays: number | null;
  parameters: unknown;
}

interface StoredScenario {
  id: string;
  name: string;
  description: string | null;
  snapshotId: string;
  currency: string;
  horizonDays: number;
  isSaved: boolean;
  createdAt: Date;
  updatedAt: Date;
  events: StoredScenarioEvent[];
}

export function toScenarioEventView(e: StoredScenarioEvent) {
  return {
    type: e.type,
    ...(e.amount === null ? {} : { amount: e.amount.toString() }),
    ...(e.currency === null ? {} : { currency: e.currency }),
    ...(e.eventDate === null ? {} : { eventDate: formatDateOnly(e.eventDate) }),
    ...(e.delayDays === null ? {} : { delayDays: e.delayDays }),
    ...(e.parameters === null ? {} : { parameters: e.parameters }),
  };
}

export function toScenarioView(s: StoredScenario) {
  return {
    scenarioId: s.id,
    name: s.name,
    description: s.description,
    snapshotId: s.snapshotId,
    currency: s.currency,
    horizonDays: s.horizonDays,
    isSaved: s.isSaved,
    events: s.events.map(toScenarioEventView),
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}
