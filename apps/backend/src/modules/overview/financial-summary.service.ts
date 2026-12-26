import { Injectable } from '@nestjs/common';
import type { AccountType } from '../../generated/prisma/enums.js';
import type { DbClient } from '../../infrastructure/database/db-client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { LedgerBalanceService } from '../accounting/application/services/ledger-balance.service.js';
import { SystemAccountCode } from '../accounting/domain/chart-of-accounts.js';
import { debtBalances } from '../debts/debt-balances.js';
import type { Period } from './domain/period.js';
import {
  subtractByCurrency,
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

  /**
   * Total income in a period (Task 4.1.2): net credits to the Income ledger
   * from posted entries dated in the period. This includes interest received
   * on money lent, and a reversal cancels what it reverses.
   */
  async income(userId: string, period: Period, db: DbClient = this.prisma) {
    const flow = await this.ledgerFlow(
      userId,
      SystemAccountCode.INCOME,
      period,
      db,
    );
    return new Map([...flow].map(([c, net]) => [c, -net] as const));
  }

  /**
   * Total expenses in a period (Task 4.1.3): net debits to the Expenses
   * ledger from posted entries dated in the period. Loan interest and fees
   * count; repaid principal and money lent do not (they are liabilities and
   * assets, not spending).
   */
  expenses(userId: string, period: Period, db: DbClient = this.prisma) {
    return this.ledgerFlow(userId, SystemAccountCode.EXPENSES, period, db);
  }

  /**
   * Net cash flow in a period (Task 4.1.4): income minus expenses, per
   * currency. Negative means more went out than came in. Transfers between
   * the user's accounts, savings contributions, and borrowing or repaying
   * principal are not cash flow: they move money between the user's own
   * balances and debts.
   */
  async netCashFlow(
    userId: string,
    period: Period,
    db: DbClient = this.prisma,
  ): Promise<CurrencyTotals> {
    const [income, expenses] = await Promise.all([
      this.income(userId, period, db),
      this.expenses(userId, period, db),
    ]);
    return subtractByCurrency(income, expenses);
  }

  /**
   * Debits minus credits posted to a system ledger by entries dated in the
   * period, per currency.
   */
  protected async ledgerFlow(
    userId: string,
    code: string,
    period: Period,
    db: DbClient,
  ): Promise<CurrencyTotals> {
    const sums = await db.journalLine.groupBy({
      by: ['currency'],
      where: {
        ledgerAccount: { userId, code },
        journalEntry: {
          userId,
          status: 'POSTED',
          entryDate: { gte: period.from, lt: period.to },
        },
      },
      _sum: { debitAmount: true, creditAmount: true },
    });
    return sumByCurrency(
      sums.map((s) => ({
        currency: s.currency,
        amount: (s._sum.debitAmount ?? 0n) - (s._sum.creditAmount ?? 0n),
      })),
    );
  }

  /**
   * Savings balance (Task 4.1.5): the balances of the user's savings
   * accounts. Goal progress is not added on top: contributions are transfers
   * into these same accounts, so adding them would count the money twice.
   */
  savingsBalance(userId: string, db: DbClient = this.prisma) {
    return this.accountBalances(userId, ['SAVINGS'], db);
  }

  /**
   * Outstanding debt summary (Task 4.1.6): what the user still owes and is
   * still owed, per currency, derived from recorded repayments. Kept apart:
   * money owed to the user does not cancel money they owe.
   */
  async debtSummary(
    userId: string,
    db: DbClient = this.prisma,
  ): Promise<{ owed: CurrencyTotals; lent: CurrencyTotals }> {
    const debts = await db.debt.findMany({
      where: { userId, status: { not: 'CANCELLED' } },
      select: {
        id: true,
        type: true,
        currency: true,
        principalAmount: true,
        status: true,
      },
    });
    const balances = await debtBalances(db, debts);
    const outstanding = (type: string) =>
      sumByCurrency(
        debts
          .filter((d) => d.type === type)
          .map((d) => ({
            currency: d.currency,
            amount: balances.get(d.id)?.outstanding ?? 0n,
          })),
      );
    return { owed: outstanding('MONEY_OWED'), lent: outstanding('MONEY_LENT') };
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
