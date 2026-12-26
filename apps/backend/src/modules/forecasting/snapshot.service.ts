import { Injectable } from '@nestjs/common';
import type { DbClient } from '../../infrastructure/database/db-client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { LedgerBalanceService } from '../accounting/application/services/ledger-balance.service.js';
import { FinancialOverviewService } from '../overview/financial-overview.service.js';
import { LIQUID_ACCOUNT_TYPES } from '../overview/financial-summary.service.js';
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
    private readonly ledgerBalances: LedgerBalanceService,
  ) {}

  /** Creates the user's snapshot in one currency, as of `now`. */
  async create(userId: string, currency: string, now = new Date()) {
    const [prefs, position, accounts] = await Promise.all([
      this.prisma.userPreference.findUnique({ where: { userId } }),
      this.overview.overview(userId, { now }),
      this.liquidAccounts(userId, currency, this.prisma),
    ]);
    const figures = [position.primary, ...position.otherCurrencies].find(
      (f) => f.currency === currency,
    );
    const liquid = accounts.reduce((n, a) => n + a.balance, 0n);
    return this.prisma.financialSnapshot.create({
      data: {
        userId,
        snapshotDate: now,
        currency,
        totalLiquidAssets: liquid,
        totalLiabilities: figures?.totalLiabilities ?? 0n,
        availableFunds: liquid - (figures?.upcomingObligations ?? 0n),
        safetyBuffer:
          prefs?.defaultCurrency === currency ? prefs.safetyBuffer : 0n,
        sourceVersion: 'unversioned',
        calculationVersion: SNAPSHOT_CALCULATION_VERSION,
        accounts: { create: accounts },
      },
      include: { accounts: true },
    });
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
}
