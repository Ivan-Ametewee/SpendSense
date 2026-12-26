import { Injectable } from '@nestjs/common';
import type { DbClient } from '../../../../infrastructure/database/db-client.js';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { signedBalance } from '../../domain/services/ledger-balance.js';

/** Balances derived from posted journal lines only; drafts never count. */
@Injectable()
export class LedgerBalanceService {
  constructor(private readonly prisma: PrismaService) {}

  /** Balances (minor units) of the user's ledger accounts, by id. */
  async balances(
    userId: string,
    ledgerAccountIds: readonly string[],
    db: DbClient = this.prisma,
  ): Promise<Map<string, bigint>> {
    const result = new Map<string, bigint>();
    if (ledgerAccountIds.length === 0) return result;
    const [accounts, totals] = await Promise.all([
      db.ledgerAccount.findMany({
        where: { userId, id: { in: [...ledgerAccountIds] } },
        select: { id: true, normalBalance: true },
      }),
      db.journalLine.groupBy({
        by: ['ledgerAccountId'],
        where: {
          ledgerAccountId: { in: [...ledgerAccountIds] },
          journalEntry: { userId, status: 'POSTED' },
        },
        _sum: { debitAmount: true, creditAmount: true },
      }),
    ]);
    const byId = new Map(totals.map((t) => [t.ledgerAccountId, t._sum]));
    for (const a of accounts) {
      const sum = byId.get(a.id);
      result.set(
        a.id,
        signedBalance(
          a.normalBalance,
          sum?.debitAmount ?? 0n,
          sum?.creditAmount ?? 0n,
        ),
      );
    }
    return result;
  }
}
