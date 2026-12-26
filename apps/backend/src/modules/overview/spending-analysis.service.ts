import { Injectable } from '@nestjs/common';
import type { DbClient } from '../../infrastructure/database/db-client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { SystemAccountCode } from '../accounting/domain/chart-of-accounts.js';
import type { Period } from './domain/period.js';

export interface CategoryTotal {
  /** Null for spending without a category (e.g. loan interest). */
  categoryId: string | null;
  name: string;
  currency: string;
  amount: bigint;
}

/**
 * Spending and income analysis. Aggregates the Income/Expenses ledger lines
 * of posted entries, so the figures always agree with the financial summary
 * (a reversal copies its original's category and cancels it there).
 */
@Injectable()
export class SpendingAnalysisService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Spending by category in a period (Task 4.2.1), largest first within each
   * currency. Categories that net to zero are left out; spending without a
   * category is reported as "Uncategorized", so the rows add up to the
   * period's total expenses.
   */
  async spendingByCategory(
    userId: string,
    period: Period,
    db: DbClient = this.prisma,
  ): Promise<CategoryTotal[]> {
    const rows = await db.$queryRaw<
      {
        category_id: string | null;
        name: string | null;
        currency: string;
        amount: bigint;
      }[]
    >`
      SELECT t.category_id, c.name, jl.currency,
             SUM(jl.debit_amount - jl.credit_amount)::bigint AS amount
      FROM journal_lines jl
      JOIN journal_entries je ON je.id = jl.journal_entry_id
      JOIN ledger_accounts la ON la.id = jl.ledger_account_id
      JOIN transactions t ON t.id = je.transaction_id
      LEFT JOIN transaction_categories c ON c.id = t.category_id
      WHERE je.user_id = ${userId}::uuid
        AND la.user_id = ${userId}::uuid
        AND je.status = 'POSTED'
        AND la.code = ${SystemAccountCode.EXPENSES}
        AND je.entry_date >= ${period.from}
        AND je.entry_date < ${period.to}
      GROUP BY t.category_id, c.name, jl.currency`;
    return rows
      .filter((r) => r.amount !== 0n)
      .map((r) => ({
        categoryId: r.category_id,
        name: r.name ?? 'Uncategorized',
        currency: r.currency,
        amount: r.amount,
      }))
      .sort(
        (a, b) =>
          a.currency.localeCompare(b.currency) ||
          (a.amount === b.amount ? 0 : a.amount > b.amount ? -1 : 1) ||
          a.name.localeCompare(b.name),
      );
  }
}
