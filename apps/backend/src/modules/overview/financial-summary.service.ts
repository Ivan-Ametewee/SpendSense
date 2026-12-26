import { Injectable } from '@nestjs/common';
import type { AccountType } from '../../generated/prisma/enums.js';
import type { DbClient } from '../../infrastructure/database/db-client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { LedgerBalanceService } from '../accounting/application/services/ledger-balance.service.js';
import {
  sumByCurrency,
  type CurrencyTotals,
} from './domain/currency-totals.js';

/** Accounts whose money can be spent right away. */
export const LIQUID_ACCOUNT_TYPES: readonly AccountType[] = [
  'CASH',
  'BANK',
  'MOBILE_MONEY',
];

/**
 * The user's financial position, derived from the underlying records:
 * balances from posted journal lines, never stored totals. Every figure is
 * kept per currency.
 */
@Injectable()
export class FinancialSummaryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledgerBalances: LedgerBalanceService,
  ) {}

  /**
   * Total liquid balance (Task 4.1.1): cash, bank and mobile money accounts.
   * Deactivated accounts still count: hiding an account does not make its
   * money disappear.
   */
  liquidBalance(userId: string, db: DbClient = this.prisma) {
    return this.accountBalances(userId, LIQUID_ACCOUNT_TYPES, db);
  }

  /** Sum of the ledger balances of the user's accounts of these types. */
  protected async accountBalances(
    userId: string,
    types: readonly AccountType[],
    db: DbClient,
  ): Promise<CurrencyTotals> {
    const accounts = await db.account.findMany({
      where: { userId, accountType: { in: [...types] } },
      select: { currency: true, ledgerAccount: { select: { id: true } } },
    });
    const ledgerIds = accounts.flatMap((a) =>
      a.ledgerAccount ? [a.ledgerAccount.id] : [],
    );
    const balances = await this.ledgerBalances.balances(userId, ledgerIds, db);
    return sumByCurrency(
      accounts.map((a) => ({
        currency: a.currency,
        amount: (a.ledgerAccount && balances.get(a.ledgerAccount.id)) ?? 0n,
      })),
    );
  }
}
