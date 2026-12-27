import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { today } from '../commitments/occurrence-generator.service.js';
import { spendingAllowance, type AllowancePeriod } from './domain/allowance.js';
import { DEFAULT_ASSUMPTIONS } from './domain/forecast-assumptions.js';
import {
  calculateForecast,
  forecastInputFromSnapshot,
} from './domain/forecast-engine.js';
import { DEFAULT_HORIZON_DAYS } from './forecast.service.js';
import { SnapshotService } from './snapshot.service.js';

/**
 * The suggested spending allowance (spec §16.5), derived from a fresh
 * forecast with the default (conservative) assumptions, calculated in
 * memory: reading an allowance stores nothing.
 */
@Injectable()
export class AllowanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly snapshots: SnapshotService,
  ) {}

  async allowance(userId: string, period: AllowancePeriod, now = new Date()) {
    const prefs = await this.prisma.userPreference.findUnique({
      where: { userId },
    });
    const currency = prefs?.defaultCurrency ?? 'GHS';
    const snapshot = await this.snapshots.capture(userId, currency, now);
    const assumptions = {
      ...DEFAULT_ASSUMPTIONS,
      safetyBuffer: snapshot.safetyBuffer,
    };
    const result = calculateForecast(
      forecastInputFromSnapshot(snapshot, today(now), DEFAULT_HORIZON_DAYS),
      assumptions,
    );
    return {
      currency,
      period,
      safetyBuffer: snapshot.safetyBuffer,
      horizonDays: DEFAULT_HORIZON_DAYS,
      assumptions,
      outcome: spendingAllowance(
        { liquidAccounts: snapshot.accounts.length },
        result,
        snapshot.safetyBuffer,
        period,
      ),
    };
  }
}
