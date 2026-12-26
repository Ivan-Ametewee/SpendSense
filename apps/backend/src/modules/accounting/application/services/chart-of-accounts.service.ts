import { Injectable } from '@nestjs/common';
import type { DbClient } from '../../../../infrastructure/database/db-client.js';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import {
  ASSET_GROUP_BY_ACCOUNT_TYPE,
  DEFAULT_CHART_OF_ACCOUNTS,
  financialAccountLedgerCode,
} from '../../domain/chart-of-accounts.js';

export interface FinancialAccountRef {
  id: string;
  userId: string;
  name: string;
  accountType: keyof typeof ASSET_GROUP_BY_ACCOUNT_TYPE;
  currency: string;
}

@Injectable()
export class ChartOfAccountsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Gives the user the default system ledger accounts. Safe to retry:
   * existing codes are skipped (unique per user + code).
   * Pass `db` to run inside the caller's transaction.
   */
  async initialize(
    userId: string,
    currency: string,
    db: DbClient = this.prisma,
  ): Promise<void> {
    await db.ledgerAccount.createMany({
      data: DEFAULT_CHART_OF_ACCOUNTS.map((a) => ({
        userId,
        code: a.code,
        name: a.name,
        accountType: a.accountType,
        normalBalance: a.normalBalance,
        currency,
        isSystem: true,
      })),
      skipDuplicates: true,
    });
  }

  /**
   * Creates the asset ledger account that holds a financial account's money,
   * coded under its group ("1020-001", "1020-002", ...). Must run inside the
   * caller's transaction: a per-user advisory lock serialises code allocation.
   */
  async createFinancialAccountLedger(
    account: FinancialAccountRef,
    db: DbClient,
  ) {
    await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'ledger-codes:' + account.userId}))`;
    const group = ASSET_GROUP_BY_ACCOUNT_TYPE[account.accountType];
    const last = await db.ledgerAccount.findFirst({
      where: { userId: account.userId, code: { startsWith: `${group}-` } },
      orderBy: { code: 'desc' },
      select: { code: true },
    });
    const next = last ? Number(last.code.slice(group.length + 1)) + 1 : 1;
    return db.ledgerAccount.create({
      data: {
        userId: account.userId,
        code: financialAccountLedgerCode(group, next),
        name: account.name,
        accountType: 'ASSET',
        normalBalance: 'DEBIT',
        currency: account.currency,
        financialAccountId: account.id,
      },
    });
  }
}
