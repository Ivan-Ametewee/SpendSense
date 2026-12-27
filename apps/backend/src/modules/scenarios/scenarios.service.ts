import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import { parseDateOnly } from '../../common/validation/date-only.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { SnapshotService } from '../forecasting/snapshot.service.js';
import { baselineDifferences } from './domain/scenario-comparison.js';
import { parseScenarioEvent } from './domain/scenario-event.js';
import type { CreateScenarioDto } from './dto/create-scenario.dto.js';
import type { ScenarioEventDto } from './dto/scenario-event.dto.js';
import type { UpdateScenarioDto } from './dto/update-scenario.dto.js';

export const DEFAULT_SCENARIO_HORIZON = 30;

const withEvents = {
  events: { orderBy: { position: 'asc' as const } },
};

/** Events plus the most recent result. */
export const withLatestResult = {
  ...withEvents,
  results: { orderBy: { calculatedAt: 'desc' as const }, take: 1 },
};

/**
 * Saved scenarios (Phase 6.1). Scenario data lives only in the scenario
 * tables: nothing here touches accounts, transactions or the ledger.
 */
@Injectable()
export class ScenariosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly snapshots: SnapshotService,
  ) {}

  /** Creates a scenario on a snapshot (Task 6.1.3). */
  async create(userId: string, input: CreateScenarioDto, isSaved = true) {
    assertParseable(input.events);
    const snapshot = await this.snapshotFor(userId, input.snapshotId);
    return this.prisma.scenario.create({
      data: {
        userId,
        name: input.name,
        description: input.description ?? null,
        snapshotId: snapshot.id,
        currency: snapshot.currency,
        horizonDays: input.horizonDays ?? DEFAULT_SCENARIO_HORIZON,
        isSaved,
        events: { create: input.events.map(toEventRow) },
      },
      include: withEvents,
    });
  }

  /** The user's saved scenarios, newest first (Task 6.1.4). */
  list(userId: string) {
    return this.prisma.scenario.findMany({
      where: { userId, isSaved: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: withLatestResult,
    });
  }

  /** One of the user's scenarios with its events (Task 6.1.5). */
  async get(userId: string, scenarioId: string) {
    const scenario = await this.prisma.scenario.findFirst({
      where: { id: scenarioId, userId },
      include: withLatestResult,
    });
    if (!scenario) throw notFound('We could not find that scenario.');
    return scenario;
  }

  /**
   * Updates a scenario (Task 6.1.6). New events replace the old ones; the
   * snapshot stays (recalculate to use a newer one).
   */
  async update(userId: string, scenarioId: string, input: UpdateScenarioDto) {
    if (input.events) assertParseable(input.events);
    await this.get(userId, scenarioId);
    return this.prisma.$transaction(async (tx) => {
      if (input.events) {
        await tx.scenarioEvent.deleteMany({ where: { scenarioId } });
      }
      return tx.scenario.update({
        where: { id: scenarioId },
        data: {
          name: input.name,
          description: input.description,
          horizonDays: input.horizonDays,
          ...(input.events
            ? { events: { create: input.events.map(toEventRow) } }
            : {}),
        },
        include: withEvents,
      });
    });
  }

  /**
   * Deletes a scenario with its events and results (Task 6.1.7). Real
   * records are untouched, and the snapshot stays (it is immutable and may
   * back forecasts or other scenarios).
   */
  async remove(userId: string, scenarioId: string) {
    const { count } = await this.prisma.scenario.deleteMany({
      where: { id: scenarioId, userId },
    });
    if (count === 0) throw notFound('We could not find that scenario.');
    return { scenarioId, deleted: true as const };
  }

  /**
   * Compares scenarios' latest results (Task 6.3.3). All must be the
   * user's and share one baseline (snapshot and horizon), else 422
   * SCENARIO_BASELINE_MISMATCH naming what differs.
   */
  async compare(userId: string, scenarioIds: readonly string[]) {
    const found = await this.prisma.scenario.findMany({
      where: { id: { in: [...scenarioIds] }, userId },
      include: withLatestResult,
    });
    if (found.length !== scenarioIds.length) {
      throw notFound('We could not find one of those scenarios.');
    }
    const byId = new Map(found.map((s) => [s.id, s] as const));
    const rows = scenarioIds.map((id) => {
      const scenario = byId.get(id)!;
      const result = scenario.results[0];
      const data = result.resultData as {
        snapshotId: string;
        horizonDays: number;
        currency: string;
        scenarioRiskDate: string | null;
      };
      return { scenario, result, data };
    });
    const differences = baselineDifferences(
      rows.map((r) => ({
        scenarioId: r.scenario.id,
        snapshotId: r.data.snapshotId,
        horizonDays: r.data.horizonDays,
      })),
    );
    if (differences.length > 0) {
      throw new AppException(
        ErrorCode.SCENARIO_BASELINE_MISMATCH,
        'These scenarios cannot be compared: their baselines differ.',
        HttpStatus.UNPROCESSABLE_ENTITY,
        differences,
      );
    }
    const first = rows[0];
    return {
      currency: first.data.currency,
      snapshotId: first.data.snapshotId,
      horizonDays: first.data.horizonDays,
      baselineMinimumBalance: first.result.baselineMinimumBalance,
      comparisons: rows.map((r) => ({
        scenarioId: r.scenario.id,
        name: r.scenario.name,
        minimumBalance: r.result.scenarioMinimumBalance,
        difference: r.result.difference,
        safetyBufferBreached: r.result.safetyBufferBreached,
        riskDate: r.data.scenarioRiskDate,
        calculatedAt: r.result.calculatedAt,
      })),
    };
  }

  /** A scenario's results, newest first (Task 6.3.4). */
  async results(userId: string, scenarioId: string, limit: number) {
    await this.get(userId, scenarioId);
    return this.prisma.scenarioResult.findMany({
      where: { scenarioId },
      orderBy: [{ calculatedAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
  }

  /** Points a scenario at a fresh snapshot of the user's records. */
  async refreshSnapshot(userId: string, scenarioId: string) {
    const scenario = await this.get(userId, scenarioId);
    const snapshot = await this.snapshots.create(userId, scenario.currency);
    return this.prisma.scenario.update({
      where: { id: scenarioId },
      data: { snapshotId: snapshot.id },
      include: withLatestResult,
    });
  }

  /** The given snapshot if it is the user's, else a fresh one. */
  private async snapshotFor(userId: string, snapshotId?: string) {
    if (snapshotId) {
      const snapshot = await this.prisma.financialSnapshot.findFirst({
        where: { id: snapshotId, userId },
        select: { id: true, currency: true },
      });
      if (!snapshot) throw notFound('We could not find that snapshot.');
      return snapshot;
    }
    const prefs = await this.prisma.userPreference.findUnique({
      where: { userId },
    });
    return this.snapshots.create(userId, prefs?.defaultCurrency ?? 'GHS');
  }
}

/** Refuses events missing what their type needs (422). */
export function assertParseable(events: readonly ScenarioEventDto[]) {
  const details = events.flatMap((e, i) => {
    const parsed = parseScenarioEvent(e);
    return 'problems' in parsed
      ? parsed.problems.map((message) => ({ field: `events[${i}]`, message }))
      : [];
  });
  if (details.length > 0) {
    throw scenarioInvalid(details);
  }
}

export function scenarioInvalid(details: { field: string; message: string }[]) {
  return new AppException(
    ErrorCode.SCENARIO_VALIDATION_FAILED,
    'Check the scenario events and try again.',
    HttpStatus.UNPROCESSABLE_ENTITY,
    details,
  );
}

export function notFound(message: string) {
  return new AppException(
    ErrorCode.RESOURCE_NOT_FOUND,
    message,
    HttpStatus.NOT_FOUND,
  );
}

function toEventRow(e: ScenarioEventDto, position: number) {
  return {
    position,
    type: e.type,
    amount: e.amount === undefined ? null : BigInt(e.amount),
    currency: e.currency ?? null,
    eventDate: e.eventDate === undefined ? null : parseDateOnly(e.eventDate),
    delayDays: e.delayDays ?? null,
    parameters: e.parameters as Prisma.InputJsonObject | undefined,
  };
}
