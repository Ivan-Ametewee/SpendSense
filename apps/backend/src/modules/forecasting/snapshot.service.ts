import { Injectable } from '@nestjs/common';
import type {
  ConfidenceLevel,
  FinancialEventStatus,
  ForecastEventType,
} from '../../generated/prisma/enums.js';
import type { DbClient } from '../../infrastructure/database/db-client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { LedgerBalanceService } from '../accounting/application/services/ledger-balance.service.js';
import {
  OccurrenceGeneratorService,
  today,
} from '../commitments/occurrence-generator.service.js';
import {
  debtBalances,
  OPEN_STATUSES as OPEN_DEBT_STATUSES,
} from '../debts/debt-balances.js';
import { OPEN_STATUSES as OPEN_INCOME_STATUSES } from '../income/expected-income.service.js';
import { FinancialOverviewService } from '../overview/financial-overview.service.js';
import { LIQUID_ACCOUNT_TYPES } from '../overview/financial-summary.service.js';
import { FORECAST_HORIZONS } from './domain/forecast-input.js';
import { SNAPSHOT_CALCULATION_VERSION } from './domain/forecast-version.js';
import { snapshotFingerprint } from './domain/snapshot-fingerprint.js';

/** Snapshots cover the longest forecast horizon, so any forecast can use one. */
export const SNAPSHOT_HORIZON_DAYS = Math.max(...FORECAST_HORIZONS);
const DAY_MS = 86_400_000;

type SnapshotEventData = {
  eventType: ForecastEventType;
  amount: bigint;
  currency: string;
  eventDate: Date;
  status: FinancialEventStatus;
  confidence: ConfidenceLevel | null;
  sourceId: string;
};

/**
 * Builds financial snapshots (Phase 5.2): a frozen record of exactly the
 * figures a forecast is calculated from.
 */
@Injectable()
export class SnapshotService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly overview: FinancialOverviewService,
    private readonly ledgerBalances: LedgerBalanceService,
    private readonly occurrences: OccurrenceGeneratorService,
  ) {}

  /** Creates the user's snapshot in one currency, as of `now`. */
  async create(userId: string, currency: string, now = new Date()) {
    const { accounts, events, ...figures } = await this.capture(
      userId,
      currency,
      now,
    );
    return this.prisma.financialSnapshot.create({
      data: {
        userId,
        snapshotDate: now,
        ...figures,
        calculationVersion: SNAPSHOT_CALCULATION_VERSION,
        accounts: { create: accounts },
        events: { create: events },
      },
      include: {
        accounts: true,
        events: {
          orderBy: [{ eventDate: 'asc' }, { eventType: 'asc' }, { id: 'asc' }],
        },
      },
    });
  }

  /**
   * Reads everything a snapshot records, without storing it: for
   * calculations that must not write (such as the spending allowance).
   */
  async capture(userId: string, currency: string, now = new Date()) {
    await this.occurrences.generateForUser(userId);
    const until = new Date(
      today(now).getTime() + SNAPSHOT_HORIZON_DAYS * DAY_MS,
    );
    const [prefs, position, accounts, commitments, income, debts] =
      await Promise.all([
        this.prisma.userPreference.findUnique({ where: { userId } }),
        this.overview.overview(userId, { now }),
        this.liquidAccounts(userId, currency, this.prisma),
        this.commitmentEvents(userId, currency, until, this.prisma),
        this.incomeEvents(userId, currency, until, this.prisma),
        this.debtEvents(userId, currency, today(now), until, this.prisma),
      ]);
    const figures = [position.primary, ...position.otherCurrencies].find(
      (f) => f.currency === currency,
    );
    const liquid = accounts.reduce((n, a) => n + a.balance, 0n);
    const events = [...commitments, ...income, ...debts];
    const figuresData = {
      currency,
      totalLiquidAssets: liquid,
      totalLiabilities: figures?.totalLiabilities ?? 0n,
      availableFunds: liquid - (figures?.upcomingObligations ?? 0n),
      safetyBuffer:
        prefs?.defaultCurrency === currency ? prefs.safetyBuffer : 0n,
    };
    return {
      ...figuresData,
      sourceVersion: snapshotFingerprint({ ...figuresData, accounts, events }),
      accounts,
      events: events.sort(
        (a, b) =>
          a.eventDate.getTime() - b.eventDate.getTime() ||
          a.eventType.localeCompare(b.eventType),
      ),
    };
  }

  /**
   * Actual ledger balance of each liquid (cash, bank, Mobile Money) account
   * in the currency (Task 5.2.2): together, the forecast's opening balance.
   * Deactivated accounts count, like in the overview.
   */
  private async liquidAccounts(userId: string, currency: string, db: DbClient) {
    const accounts = await db.account.findMany({
      where: {
        userId,
        currency,
        accountType: { in: [...LIQUID_ACCOUNT_TYPES] },
      },
      select: { id: true, ledgerAccount: { select: { id: true } } },
      orderBy: { id: 'asc' },
    });
    const balances = await this.ledgerBalances.balances(
      userId,
      accounts.flatMap((a) => (a.ledgerAccount ? [a.ledgerAccount.id] : [])),
      db,
    );
    return accounts.map((a) => ({
      accountId: a.id,
      currency,
      balance: (a.ledgerAccount && balances.get(a.ledgerAccount.id)) ?? 0n,
    }));
  }

  /**
   * Unpaid bill occurrences due by `until`, overdue ones included (Task
   * 5.2.3). Mandatory bills are COMMITMENT, optional ones EXPECTED_EXPENSE;
   * paused, completed and cancelled commitments are left out.
   */
  private async commitmentEvents(
    userId: string,
    currency: string,
    until: Date,
    db: DbClient,
  ): Promise<SnapshotEventData[]> {
    const events = await db.scheduledEvent.findMany({
      where: {
        userId,
        currency,
        type: 'EXPENSE',
        status: { notIn: ['PAID', 'CANCELLED'] },
        dueDate: { lte: until },
        commitment: { status: 'ACTIVE' },
      },
      select: {
        id: true,
        amount: true,
        dueDate: true,
        status: true,
        commitment: { select: { isMandatory: true } },
      },
      orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
    });
    return events.map((e) => ({
      eventType: e.commitment?.isMandatory ? 'COMMITMENT' : 'EXPECTED_EXPENSE',
      amount: e.amount,
      currency,
      eventDate: e.dueDate,
      status: e.status,
      confidence: null,
      sourceId: e.id,
    }));
  }

  /**
   * Expected income not yet received or cancelled, due by `until` (overdue
   * included), with the user's confidence (Task 5.2.4). CONFIRMED income
   * is CONFIRMED_INCOME, the rest EXPECTED_INCOME. Nothing is assumed
   * certain here: the forecast's assumptions decide what counts.
   */
  private async incomeEvents(
    userId: string,
    currency: string,
    until: Date,
    db: DbClient,
  ): Promise<SnapshotEventData[]> {
    const incomes = await db.expectedIncome.findMany({
      where: {
        userId,
        currency,
        status: { in: [...OPEN_INCOME_STATUSES] },
        expectedDate: { lte: until },
      },
      select: {
        id: true,
        amount: true,
        expectedDate: true,
        status: true,
        confidence: true,
      },
      orderBy: [{ expectedDate: 'asc' }, { id: 'asc' }],
    });
    return incomes.map((i) => ({
      eventType:
        i.status === 'CONFIRMED' ? 'CONFIRMED_INCOME' : 'EXPECTED_INCOME',
      amount: i.amount,
      currency,
      eventDate: i.expectedDate,
      status: i.status,
      confidence: i.confidence,
      sourceId: i.id,
    }));
  }

  /**
   * Forecast-relevant debt information (Task 5.2.5): what the user still
   * owes on debts due by `until`, as one DEBT_REPAYMENT of the outstanding
   * amount on the due date (OVERDUE when already past). Money owed to the
   * user is not counted on, and savings goals have no schedule: a planned
   * contribution is a commitment, captured with the bills.
   */
  private async debtEvents(
    userId: string,
    currency: string,
    from: Date,
    until: Date,
    db: DbClient,
  ): Promise<SnapshotEventData[]> {
    const debts = await db.debt.findMany({
      where: {
        userId,
        currency,
        type: 'MONEY_OWED',
        status: { not: 'CANCELLED' },
        dueDate: { lte: until },
      },
      select: { id: true, principalAmount: true, status: true, dueDate: true },
      orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
    });
    const balances = await debtBalances(db, debts);
    return debts.flatMap((d) => {
      const balance = balances.get(d.id);
      if (!balance || !OPEN_DEBT_STATUSES.includes(balance.status)) return [];
      if (balance.outstanding <= 0n || !d.dueDate) return [];
      return [
        {
          eventType: 'DEBT_REPAYMENT' as const,
          amount: balance.outstanding,
          currency,
          eventDate: d.dueDate,
          status:
            d.dueDate < from ? ('OVERDUE' as const) : ('EXPECTED' as const),
          confidence: null,
          sourceId: d.id,
        },
      ];
    });
  }
}
