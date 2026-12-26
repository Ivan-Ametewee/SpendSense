import { Injectable } from '@nestjs/common';
import type { DbClient } from '../../../../infrastructure/database/db-client.js';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { DEFAULT_CHART_OF_ACCOUNTS } from '../../domain/chart-of-accounts.js';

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
}
