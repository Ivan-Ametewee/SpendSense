import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { FinancialOverviewService } from '../overview/financial-overview.service.js';
import { SNAPSHOT_CALCULATION_VERSION } from './domain/forecast-version.js';

/**
 * Builds financial snapshots (Phase 5.2): a frozen record of exactly the
 * figures a forecast is calculated from.
 */
@Injectable()
export class SnapshotService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly overview: FinancialOverviewService,
  ) {}

  /** Creates the user's snapshot in one currency, as of `now`. */
  async create(userId: string, currency: string, now = new Date()) {
    const [prefs, position] = await Promise.all([
      this.prisma.userPreference.findUnique({ where: { userId } }),
      this.overview.overview(userId, { now }),
    ]);
    const figures = [position.primary, ...position.otherCurrencies].find(
      (f) => f.currency === currency,
    );
    return this.prisma.financialSnapshot.create({
      data: {
        userId,
        snapshotDate: now,
        currency,
        totalLiquidAssets: figures?.totalLiquidAssets ?? 0n,
        totalLiabilities: figures?.totalLiabilities ?? 0n,
        availableFunds: figures?.availableFunds ?? 0n,
        safetyBuffer:
          prefs?.defaultCurrency === currency ? prefs.safetyBuffer : 0n,
        sourceVersion: 'unversioned',
        calculationVersion: SNAPSHOT_CALCULATION_VERSION,
      },
    });
  }
}
