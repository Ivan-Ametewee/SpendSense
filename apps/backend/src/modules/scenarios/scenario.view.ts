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

interface StoredResult {
  id: string;
  baselineMinimumBalance: bigint;
  scenarioMinimumBalance: bigint;
  difference: bigint;
  safetyBufferBreached: boolean;
  resultData: unknown;
  calculatedAt: Date;
}

interface ResultData {
  snapshotId: string;
  currency: string;
  horizonDays: number;
  engineVersion: string;
  baselineRiskDate: string | null;
  scenarioRiskDate: string | null;
  affectedCommitments: unknown[];
  assumptionText: string[];
  events: unknown[];
  points: unknown[];
}

/** A scenario result as in api-specification.md §17.1. */
export function toScenarioResultView(
  scenarioId: string,
  r: StoredResult,
  options: { points?: boolean } = {},
) {
  const d = r.resultData as ResultData;
  return {
    resultId: r.id,
    scenarioId,
    snapshotId: d.snapshotId,
    currency: d.currency,
    horizonDays: d.horizonDays,
    baselineMinimumBalance: r.baselineMinimumBalance.toString(),
    scenarioMinimumBalance: r.scenarioMinimumBalance.toString(),
    difference: r.difference.toString(),
    safetyBufferBreached: r.safetyBufferBreached,
    baselineRiskDate: d.baselineRiskDate,
    scenarioRiskDate: d.scenarioRiskDate,
    affectedCommitments: d.affectedCommitments,
    assumptions: d.assumptionText,
    /** The events this result was calculated from. */
    events: d.events,
    engineVersion: d.engineVersion,
    ...(options.points ? { points: d.points } : {}),
    calculatedAt: r.calculatedAt,
  };
}

export function toScenarioWithResultView(
  s: StoredScenario & { results?: StoredResult[] },
) {
  const latest = s.results?.[0];
  return {
    ...toScenarioView(s),
    latestResult: latest ? toScenarioResultView(s.id, latest) : null,
  };
}
