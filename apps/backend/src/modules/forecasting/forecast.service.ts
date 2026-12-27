import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { today } from '../commitments/occurrence-generator.service.js';
import {
  DEFAULT_ASSUMPTIONS,
  serializeAssumptions,
  type ForecastAssumptions,
} from './domain/forecast-assumptions.js';
import {
  calculateForecast,
  forecastInputFromSnapshot,
} from './domain/forecast-engine.js';
import type { ForecastHorizon } from './domain/forecast-input.js';
import type { ForecastResult } from './domain/forecast-output.js';
import {
  FORECAST_ENGINE_VERSION,
  nextForecastVersion,
} from './domain/forecast-version.js';
import type { GenerateForecastDto } from './dto/generate-forecast.dto.js';
import { SnapshotService } from './snapshot.service.js';

export const DEFAULT_HORIZON_DAYS: ForecastHorizon = 30;

/**
 * Generates and stores forecasts (Task 5.3.9): snapshot the user's data,
 * run the deterministic engine on it, persist the result with its
 * assumptions and engine version.
 */
@Injectable()
export class ForecastService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly snapshots: SnapshotService,
  ) {}

  async generate(
    userId: string,
    request: GenerateForecastDto,
    now = new Date(),
  ) {
    const prefs = await this.prisma.userPreference.findUnique({
      where: { userId },
    });
    const currency = request.currency ?? prefs?.defaultCurrency ?? 'GHS';
    const horizonDays = request.horizonDays ?? DEFAULT_HORIZON_DAYS;
    const snapshot = await this.snapshots.create(userId, currency, now);
    const assumptions: ForecastAssumptions = {
      includeExpectedIncome:
        request.includeExpectedIncome ??
        DEFAULT_ASSUMPTIONS.includeExpectedIncome,
      includePlannedExpenses:
        request.includePlannedExpenses ??
        DEFAULT_ASSUMPTIONS.includePlannedExpenses,
      minimumIncomeConfidence:
        request.minimumIncomeConfidence ??
        DEFAULT_ASSUMPTIONS.minimumIncomeConfidence,
      excludedIncomeIds: request.excludeIncomeIds ?? [],
      incomeDelayDays:
        request.incomeDelayDays ?? DEFAULT_ASSUMPTIONS.incomeDelayDays,
      safetyBuffer: snapshot.safetyBuffer,
      shortfallRule: DEFAULT_ASSUMPTIONS.shortfallRule,
    };
    const result = calculateForecast(
      forecastInputFromSnapshot(snapshot, today(now), horizonDays),
      assumptions,
    );
    return this.persist(
      userId,
      snapshot.id,
      horizonDays,
      assumptions,
      result,
      now,
    );
  }

  /** Stores a completed forecast; versions are per user, without gaps. */
  private persist(
    userId: string,
    snapshotId: string,
    horizonDays: number,
    assumptions: ForecastAssumptions,
    result: ForecastResult,
    now: Date,
  ) {
    return this.prisma.$transaction(async (tx) => {
      // Serialise this user's generations so versions stay unique.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      const latest = await tx.forecast.aggregate({
        where: { userId },
        _max: { version: true },
      });
      return tx.forecast.create({
        data: {
          userId,
          snapshotId,
          version: nextForecastVersion(latest._max.version),
          engineVersion: FORECAST_ENGINE_VERSION,
          assumptions: serializeAssumptions(assumptions),
          currency: result.currency,
          horizonDays,
          status: 'COMPLETED',
          startingBalance: result.startingBalance,
          lowestProjectedBalance: result.lowestProjectedBalance,
          shortfallRisk: result.shortfallRisk,
          riskDate: result.riskDate,
          calculatedAt: now,
          points: {
            create: result.points.map((p) => ({
              pointDate: p.date,
              projectedBalance: p.projectedBalance,
              projectedInflow: p.projectedInflow,
              estimatedInflow: p.estimatedInflow,
              projectedOutflow: p.projectedOutflow,
            })),
          },
        },
        include: { points: { orderBy: { pointDate: 'asc' } } },
      });
    });
  }

  /** One of the user's forecasts, with its points (Task 5.3.10). */
  async get(userId: string, forecastId: string) {
    const forecast = await this.prisma.forecast.findFirst({
      where: { id: forecastId, userId },
      include: { points: { orderBy: { pointDate: 'asc' } } },
    });
    if (!forecast) throw notFound('We could not find that forecast.');
    return forecast;
  }

  /** The user's most recent forecast, optionally for one horizon. */
  async latest(userId: string, horizonDays?: number) {
    const forecast = await this.prisma.forecast.findFirst({
      where: { userId, status: 'COMPLETED', horizonDays },
      orderBy: { version: 'desc' },
      include: { points: { orderBy: { pointDate: 'asc' } } },
    });
    if (!forecast) {
      throw notFound('There is no forecast yet. Generate one first.');
    }
    return forecast;
  }

  /** The user's forecasts, newest first, without points. */
  history(userId: string, limit: number) {
    return this.prisma.forecast.findMany({
      where: { userId },
      orderBy: { version: 'desc' },
      take: limit,
    });
  }
}

function notFound(message: string) {
  return new AppException(
    ErrorCode.RESOURCE_NOT_FOUND,
    message,
    HttpStatus.NOT_FOUND,
  );
}
