import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { today } from '../commitments/occurrence-generator.service.js';
import { DEFAULT_ASSUMPTIONS } from '../forecasting/domain/forecast-assumptions.js';
import {
  calculateForecast,
  forecastInputFromSnapshot,
} from '../forecasting/domain/forecast-engine.js';
import { SnapshotService } from '../forecasting/snapshot.service.js';
import { FinancialSummaryService } from '../overview/financial-summary.service.js';
import {
  assessResilience,
  INDICATOR_FORMULAS,
  type Indicator,
} from './domain/resilience.js';

/** Cash-flow stability looks this far ahead. */
const RESILIENCE_HORIZON_DAYS = 90;

/**
 * Financial resilience (spec §19): indicators from the user's records,
 * calculated on request and stored for history (Task 7.2.7).
 */
@Injectable()
export class ResilienceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly snapshots: SnapshotService,
    private readonly summary: FinancialSummaryService,
  ) {}

  async assess(userId: string, now = new Date()) {
    const prefs = await this.prisma.userPreference.findUnique({
      where: { userId },
    });
    const currency = prefs?.defaultCurrency ?? 'GHS';
    const [snapshot, savings, savingsAccounts] = await Promise.all([
      this.snapshots.capture(userId, currency, now),
      this.summary.savingsBalance(userId),
      this.prisma.account.count({
        where: { userId, accountType: 'SAVINGS', currency },
      }),
    ]);
    const forecastInput = forecastInputFromSnapshot(
      snapshot,
      today(now),
      RESILIENCE_HORIZON_DAYS,
    );
    const forecast = calculateForecast(forecastInput, {
      ...DEFAULT_ASSUMPTIONS,
      safetyBuffer: snapshot.safetyBuffer,
    });
    const a = assessResilience({
      liquidAccounts: snapshot.accounts.length,
      savingsAccounts,
      savingsBalance: savings.get(currency) ?? 0n,
      forecastInput,
      forecast,
      safetyBuffer: snapshot.safetyBuffer,
    });
    const i = a.indicators;
    return this.prisma.resilienceSnapshot.create({
      data: {
        userId,
        currency,
        emergencyFundCoverage: i.emergencyFundCoverageMonths.value,
        obligationCoverage: i.upcomingObligationCoverage.value,
        incomeReliability: i.incomeReliability.value,
        debtPressure: i.debtPressure.value,
        cashFlowStability: i.cashFlowStability.value,
        calculatedAt: now,
        explanationData: {
          indicators: Object.fromEntries(
            Object.entries(i).map(([k, v]) => [k, detail(k, v)]),
          ),
          availableLiquidFunds: a.availableLiquidFunds?.toString() ?? null,
          safetyBuffer: snapshot.safetyBuffer.toString(),
          recommendations: a.recommendations,
        } satisfies Prisma.InputJsonObject,
      },
    });
  }

  history(userId: string, limit: number) {
    return this.prisma.resilienceSnapshot.findMany({
      where: { userId },
      orderBy: [{ calculatedAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
  }
}

const detail = (key: string, v: Indicator<string>) => ({
  status: v.status,
  value: v.value,
  formula: INDICATOR_FORMULAS[key as keyof typeof INDICATOR_FORMULAS],
  reason: v.reason ?? null,
});
