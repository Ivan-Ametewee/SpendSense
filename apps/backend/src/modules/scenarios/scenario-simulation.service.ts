import { Injectable } from '@nestjs/common';
import { formatDateOnly } from '../../common/validation/date-only.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { today } from '../commitments/occurrence-generator.service.js';
import {
  DEFAULT_ASSUMPTIONS,
  serializeAssumptions,
} from '../forecasting/domain/forecast-assumptions.js';
import { forecastInputFromSnapshot } from '../forecasting/domain/forecast-engine.js';
import type { ForecastHorizon } from '../forecasting/domain/forecast-input.js';
import { FORECAST_ENGINE_VERSION } from '../forecasting/domain/forecast-version.js';
import {
  parseScenarioEvent,
  type RawScenarioEvent,
  type ScenarioEventInput,
} from './domain/scenario-event.js';
import {
  compareWithBaseline,
  scenarioAssumptions,
  simulate,
} from './domain/scenario-simulation.js';
import { scenarioProblems } from './domain/scenario-validation.js';
import { toScenarioEventView } from './scenario.view.js';
import type { CreateScenarioDto } from './dto/create-scenario.dto.js';
import { scenarioInvalid, ScenariosService } from './scenarios.service.js';

type ScenarioWithEvents = Prisma.ScenarioGetPayload<{
  include: { events: true };
}>;

/**
 * Runs a scenario against its snapshot and stores the result (Task 6.2.9).
 * Calculation is in memory on the immutable snapshot: real records are
 * never read for amounts, let alone written.
 */
@Injectable()
export class ScenarioSimulationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scenarios: ScenariosService,
  ) {}

  /**
   * Creates and calculates a scenario; if it cannot be simulated, nothing
   * is kept and the validation error is returned.
   */
  async createCalculated(
    userId: string,
    body: CreateScenarioDto,
    isSaved: boolean,
  ) {
    const created = await this.scenarios.create(userId, body, isSaved);
    try {
      await this.calculate(created);
    } catch (error) {
      await this.scenarios.remove(userId, created.id);
      throw error;
    }
    return this.scenarios.get(userId, created.id);
  }

  async calculate(scenario: ScenarioWithEvents, now = new Date()) {
    const snapshot = await this.prisma.financialSnapshot.findUniqueOrThrow({
      where: { id: scenario.snapshotId },
      include: { accounts: true, events: true },
    });
    const events = [...scenario.events]
      .sort((a, b) => a.position - b.position)
      .map((e) => parseScenarioEvent(toRaw(e)))
      .map((p, i) => {
        if ('problems' in p) {
          throw scenarioInvalid(
            p.problems.map((message) => ({ field: `events[${i}]`, message })),
          );
        }
        return p.event;
      });
    // Simulated from the snapshot's own day, so a result is reproducible.
    const input = forecastInputFromSnapshot(
      snapshot,
      today(snapshot.snapshotDate),
      scenario.horizonDays as ForecastHorizon,
    );
    const occurrences = await this.prisma.scheduledEvent.findMany({
      where: {
        userId: scenario.userId,
        id: {
          in: snapshot.events.flatMap((e) => (e.sourceId ? [e.sourceId] : [])),
        },
        commitmentId: { not: null },
      },
      select: { id: true, commitmentId: true },
    });
    const context = {
      occurrenceCommitment: new Map(
        occurrences.map((o) => [o.id, o.commitmentId!] as const),
      ),
    };
    const problems = scenarioProblems(events, input, context);
    if (problems.length > 0) {
      throw scenarioInvalid(
        problems.map((message) => ({ field: 'events', message })),
      );
    }
    const assumptions = {
      ...DEFAULT_ASSUMPTIONS,
      safetyBuffer: snapshot.safetyBuffer,
    };
    const { baseline, scenario: projected } = simulate(
      input,
      events,
      context,
      assumptions,
    );
    const comparison = compareWithBaseline(
      baseline,
      projected,
      snapshot.safetyBuffer,
    );
    return this.prisma.scenarioResult.create({
      data: {
        scenarioId: scenario.id,
        baselineMinimumBalance: comparison.baselineMinimumBalance,
        scenarioMinimumBalance: comparison.scenarioMinimumBalance,
        difference: comparison.difference,
        safetyBufferBreached: comparison.safetyBufferBreached,
        calculatedAt: now,
        resultData: {
          snapshotId: snapshot.id,
          currency: snapshot.currency,
          horizonDays: scenario.horizonDays,
          engineVersion: FORECAST_ENGINE_VERSION,
          startDate: formatDateOnly(input.startDate),
          events: scenario.events.map(toScenarioEventView),
          assumptions: serializeAssumptions(assumptions),
          assumptionText: scenarioAssumptions(
            events,
            assumptions,
            snapshot.currency,
          ),
          baselineRiskDate: dateOrNull(comparison.baselineRiskDate),
          scenarioRiskDate: dateOrNull(comparison.scenarioRiskDate),
          affectedCommitments: comparison.affectedCommitments.map((c) => ({
            sourceId: c.sourceId,
            type: c.type,
            amount: c.amount.toString(),
            date: formatDateOnly(c.date),
          })),
          points: baseline.points.map((b, i) => ({
            date: formatDateOnly(b.date),
            baselineBalance: b.projectedBalance.toString(),
            scenarioBalance: projected.points[i].projectedBalance.toString(),
          })),
        } satisfies Prisma.InputJsonObject,
      },
    });
  }
}

/** A stored event in the raw form the parser reads. */
function toRaw(e: ScenarioWithEvents['events'][number]): RawScenarioEvent {
  return {
    type: e.type as ScenarioEventInput['type'],
    amount: e.amount?.toString() ?? null,
    currency: e.currency,
    eventDate: e.eventDate ? formatDateOnly(e.eventDate) : null,
    delayDays: e.delayDays,
    parameters: (e.parameters as Record<string, unknown> | null) ?? null,
  };
}

const dateOrNull = (d: Date | null) => (d ? formatDateOnly(d) : null);
