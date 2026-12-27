import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import {
  formatDateOnly,
  parseDateOnly,
} from '../../common/validation/date-only.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { today } from '../commitments/occurrence-generator.service.js';
import {
  DEFAULT_ASSUMPTIONS,
  serializeAssumptions,
} from '../forecasting/domain/forecast-assumptions.js';
import {
  calculateForecast,
  forecastInputFromSnapshot,
} from '../forecasting/domain/forecast-engine.js';
import { FORECAST_ENGINE_VERSION } from '../forecasting/domain/forecast-version.js';
import { DEFAULT_HORIZON_DAYS } from '../forecasting/forecast.service.js';
import { SnapshotService } from '../forecasting/snapshot.service.js';
import {
  affordabilityExplanations,
  classifyAffordability,
  nextCriticalObligation,
  obligationCoverage,
  postPurchaseBalances,
  purchaseProblems,
  withPurchase,
  type Obligation,
} from './domain/affordability.js';
import type { AssessAffordabilityDto } from './dto/assess-affordability.dto.js';

/**
 * Purchase affordability (spec §18): deterministic rules on a fresh,
 * stored snapshot, never an AI judgement. Real records are not changed.
 */
@Injectable()
export class AffordabilityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly snapshots: SnapshotService,
  ) {}

  async assess(userId: string, dto: AssessAffordabilityDto, now = new Date()) {
    const prefs = await this.prisma.userPreference.findUnique({
      where: { userId },
    });
    const currency = prefs?.defaultCurrency ?? 'GHS';
    const horizonDays = dto.horizonDays ?? DEFAULT_HORIZON_DAYS;
    const startDate = today(now);
    const purchase = {
      amount: BigInt(dto.purchaseAmount),
      currency: dto.currency ?? currency,
      date: dto.purchaseDate ? parseDateOnly(dto.purchaseDate) : startDate,
      description: dto.description ?? null,
    };
    const problems = purchaseProblems(purchase, {
      currency,
      startDate,
      horizonDays,
    });
    if (problems.length > 0) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'We could not assess that purchase.',
        HttpStatus.BAD_REQUEST,
        problems,
      );
    }

    // Task 7.1.3: the baseline forecast, from a snapshot kept for tracing.
    const snapshot = await this.snapshots.create(userId, currency, now);
    const input = forecastInputFromSnapshot(snapshot, startDate, horizonDays);
    const assumptions = {
      ...DEFAULT_ASSUMPTIONS,
      safetyBuffer: snapshot.safetyBuffer,
    };
    const baseline = calculateForecast(input, assumptions);
    const after = calculateForecast(withPurchase(input, purchase), assumptions);

    const coverage = await this.named(
      userId,
      obligationCoverage(after, purchase.date),
    );
    const balances = postPurchaseBalances(after, purchase.date);
    const figures = {
      currency,
      liquidAccounts: snapshot.accounts.length,
      purchaseAmount: purchase.amount,
      safetyBuffer: snapshot.safetyBuffer,
      baselineLowestBalance: baseline.lowestProjectedBalance,
      lowestProjectedBalance: balances.lowestProjectedBalance,
      lowestBalanceDate: balances.lowestBalanceDate,
      uncoveredObligations: coverage.uncovered.length,
      uncovered: coverage.uncovered,
      excludedIncome: after.excludedEvents.filter(
        (x) => x.event.direction === 'INFLOW',
      ).length,
    };
    const status = classifyAffordability(figures);
    const found = nextCriticalObligation(after, purchase.date);
    const next = found
      ? (await this.named(userId, { covered: [found], uncovered: [] }))
          .covered[0]
      : null;

    // Task 7.1.8: the assessment and the evidence behind it.
    return this.prisma.affordabilityAssessment.create({
      data: {
        userId,
        snapshotId: snapshot.id,
        purchaseAmount: purchase.amount,
        currency,
        projectedPostPurchaseBalance: balances.projectedPostPurchaseBalance,
        safetyBuffer: snapshot.safetyBuffer,
        lowestProjectedBalance: balances.lowestProjectedBalance,
        status,
        calculatedAt: now,
        assessmentData: {
          description: purchase.description,
          purchaseDate: formatDateOnly(purchase.date),
          horizonDays,
          engineVersion: FORECAST_ENGINE_VERSION,
          currentAvailableFunds: input.openingBalance.toString(),
          baselineLowestBalance: baseline.lowestProjectedBalance.toString(),
          lowestBalanceDate: formatDateOnly(balances.lowestBalanceDate),
          nextCriticalObligation: next ? obligationJson(next) : null,
          uncoveredObligations: coverage.uncovered.map(obligationJson),
          assumptions: serializeAssumptions(assumptions),
          explanations: affordabilityExplanations({ ...figures, status }),
        } satisfies Prisma.InputJsonObject,
      },
    });
  }

  /**
   * Gives obligations their real names: a bill by its commitment (the
   * source is the scheduled occurrence), a repayment by its debt.
   */
  private async named<T extends Record<string, Obligation[]>>(
    userId: string,
    groups: T,
  ): Promise<T> {
    const all = Object.values(groups).flat();
    const ids = (type: Obligation['type']) =>
      all.flatMap((o) => (o.type === type && o.sourceId ? [o.sourceId] : []));
    const [bills, debts] = await Promise.all([
      this.prisma.scheduledEvent.findMany({
        where: { userId, id: { in: ids('COMMITMENT') } },
        select: { id: true, commitment: { select: { name: true } } },
      }),
      this.prisma.debt.findMany({
        where: { userId, id: { in: ids('DEBT_REPAYMENT') } },
        select: { id: true, name: true },
      }),
    ]);
    const names = new Map<string, string>([
      ...bills.flatMap((b) =>
        b.commitment ? [[b.id, b.commitment.name] as const] : [],
      ),
      ...debts.map((d) => [d.id, d.name] as const),
    ]);
    const rename = (o: Obligation) => ({
      ...o,
      name: (o.sourceId && names.get(o.sourceId)) || o.name,
    });
    return Object.fromEntries(
      Object.entries(groups).map(([k, list]) => [k, list.map(rename)]),
    ) as T;
  }

  history(userId: string, limit: number) {
    return this.prisma.affordabilityAssessment.findMany({
      where: { userId },
      orderBy: [{ calculatedAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
  }

  async get(userId: string, assessmentId: string) {
    const found = await this.prisma.affordabilityAssessment.findFirst({
      where: { id: assessmentId, userId },
    });
    if (!found) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        'We could not find that assessment.',
        HttpStatus.NOT_FOUND,
      );
    }
    return found;
  }
}

const obligationJson = (o: Obligation) => ({
  name: o.name,
  amount: o.amount.toString(),
  dueDate: formatDateOnly(o.dueDate),
  type: o.type,
  sourceId: o.sourceId,
});
