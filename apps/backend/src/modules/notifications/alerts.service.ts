import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { today as dayOf } from '../commitments/occurrence-generator.service.js';
import { DEFAULT_ASSUMPTIONS } from '../forecasting/domain/forecast-assumptions.js';
import {
  calculateForecast,
  firstBelow,
  forecastInputFromSnapshot,
  negativeBalance,
} from '../forecasting/domain/forecast-engine.js';
import { DEFAULT_HORIZON_DAYS } from '../forecasting/forecast.service.js';
import { SnapshotService } from '../forecasting/snapshot.service.js';
import { FinancialOverviewService } from '../overview/financial-overview.service.js';
import {
  billReminders,
  delayedIncomeAlerts,
  lowLiquidityAlert,
  repeatWindow,
  shortfallAlert,
  type AlertDraft,
} from './domain/alerts.js';
import { NotificationsService } from './notifications.service.js';

const DAY_MS = 86_400_000;

/**
 * Financial alerts (Phase 9.3), from the user's records and the
 * deterministic forecast only. Safe to run as often as wanted: each alert
 * has a dedupe key, and preferences and quiet hours are applied by
 * NotificationsService.
 */
@Injectable()
export class AlertsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly snapshots: SnapshotService,
    private readonly overview: FinancialOverviewService,
  ) {}

  /** Evaluates every alert for the user; returns those created. */
  async evaluate(userId: string, now = new Date()) {
    const settings = await this.notifications.settings(userId);
    const prefs = await this.prisma.userPreference.findUnique({
      where: { userId },
    });
    const currency = prefs?.defaultCurrency ?? 'GHS';
    const today = dayOf(now);
    const window = repeatWindow(today, settings.alertFrequency);

    // The capture also brings bill occurrences up to date.
    const snapshot = await this.snapshots.capture(userId, currency, now);
    const [bills, incomes, overview] = await Promise.all([
      this.unpaidBills(userId, currency, today, settings.billReminderDays),
      this.prisma.expectedIncome.findMany({
        where: {
          userId,
          currency,
          receivedAt: null,
          status: { in: ['EXPECTED', 'CONFIRMED', 'DELAYED', 'OVERDUE'] },
          expectedDate: { lt: new Date(today.getTime() + 90 * DAY_MS) },
        },
        orderBy: [{ expectedDate: 'asc' }, { id: 'asc' }],
      }),
      this.overview.overview(userId, { now }),
    ]);

    const drafts: AlertDraft[] = [
      ...billReminders(bills, today, settings.billReminderDays, window),
      ...delayedIncomeAlerts(incomes, today, window),
    ];
    if (snapshot.accounts.length > 0) {
      const forecast = calculateForecast(
        forecastInputFromSnapshot(snapshot, today, DEFAULT_HORIZON_DAYS),
        { ...DEFAULT_ASSUMPTIONS, safetyBuffer: snapshot.safetyBuffer },
      );
      const shortfall = shortfallAlert(
        {
          lowestBalance: forecast.lowestProjectedBalance,
          lowestDate: forecast.lowestBalanceDate,
          firstBelowZero: negativeBalance(forecast.points)?.date ?? null,
          firstBelowBuffer:
            firstBelow(forecast.points, snapshot.safetyBuffer)?.date ?? null,
        },
        snapshot.safetyBuffer,
        currency,
        window,
      );
      if (shortfall) drafts.push(shortfall);
      const low = lowLiquidityAlert(
        overview.primary.availableFunds,
        overview.primary.safetyBuffer,
        currency,
        window,
      );
      if (low) drafts.push(low);
    }

    const created = [];
    for (const d of drafts) {
      const n = await this.notifications.create(userId, d, now);
      if (n) created.push(n);
    }
    return created;
  }

  /** Unpaid bill occurrences due by the reminder day, overdue included. */
  private async unpaidBills(
    userId: string,
    currency: string,
    today: Date,
    daysBefore: number,
  ) {
    const rows = await this.prisma.scheduledEvent.findMany({
      where: {
        userId,
        currency,
        type: 'EXPENSE',
        actualTransactionId: null,
        status: { in: ['EXPECTED', 'CONFIRMED', 'DELAYED', 'OVERDUE'] },
        dueDate: { lte: new Date(today.getTime() + daysBefore * DAY_MS) },
        OR: [
          { commitmentId: null },
          { commitment: { status: { not: 'PAUSED' } } },
        ],
      },
      include: { commitment: { select: { name: true } } },
      orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
    });
    return rows.map((r) => ({
      eventId: r.id,
      name: r.commitment?.name ?? 'A bill',
      amount: r.amount,
      currency: r.currency,
      dueDate: r.dueDate,
    }));
  }
}
