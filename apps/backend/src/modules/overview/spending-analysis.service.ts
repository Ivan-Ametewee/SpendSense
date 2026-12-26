import { Injectable } from '@nestjs/common';
import type { DbClient } from '../../infrastructure/database/db-client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { SystemAccountCode } from '../accounting/domain/chart-of-accounts.js';
import { buckets, type Bucket, type Granularity } from './domain/buckets.js';
import {
  sumByCurrency,
  type CurrencyTotals,
} from './domain/currency-totals.js';
import { compareTotals, type Comparison } from './domain/comparison.js';
import { previousPeriod, type Period } from './domain/period.js';
import { trend, type Trend } from './domain/trend.js';

/** One bucket of a series, with a value for every currency in the series. */
export interface SeriesPoint extends Bucket {
  totals: CurrencyTotals;
}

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
  spendingByCategory(
    userId: string,
    period: Period,
    db: DbClient = this.prisma,
  ): Promise<CategoryTotal[]> {
    return this.byCategory(userId, SystemAccountCode.EXPENSES, 1n, period, db);
  }

  /** Posted income in a period per category, as positive amounts. */
  incomeByCategory(
    userId: string,
    period: Period,
    db: DbClient = this.prisma,
  ): Promise<CategoryTotal[]> {
    return this.byCategory(userId, SystemAccountCode.INCOME, -1n, period, db);
  }

  /** Net flow of one system ledger per transaction category and currency. */
  protected async byCategory(
    userId: string,
    code: string,
    sign: 1n | -1n,
    period: Period,
    db: DbClient,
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
        AND la.code = ${code}
        AND je.entry_date >= ${period.from}
        AND je.entry_date < ${period.to}
      GROUP BY t.category_id, c.name, jl.currency`;
    return rows
      .filter((r) => r.amount !== 0n)
      .map((r) => ({
        categoryId: r.category_id,
        name: r.name ?? 'Uncategorized',
        currency: r.currency,
        amount: r.amount * sign,
      }))
      .sort(
        (a, b) =>
          a.currency.localeCompare(b.currency) ||
          (a.amount === b.amount ? 0 : a.amount > b.amount ? -1 : 1) ||
          a.name.localeCompare(b.name),
      );
  }

  /**
   * Spending per day, ISO week or month across a period (Task 4.2.2), from
   * posted Expenses ledger lines. Every bucket is present (zero when nothing
   * was spent) and carries every currency that appears in the series.
   */
  spendingByPeriod(
    userId: string,
    period: Period,
    granularity: Granularity,
    db: DbClient = this.prisma,
  ): Promise<SeriesPoint[]> {
    return this.ledgerSeries(
      userId,
      SystemAccountCode.EXPENSES,
      1n,
      period,
      granularity,
      db,
    );
  }

  /**
   * Income per day, ISO week or month across a period (Task 4.2.3), from
   * posted Income ledger lines (credits count as positive income).
   */
  incomeByPeriod(
    userId: string,
    period: Period,
    granularity: Granularity,
    db: DbClient = this.prisma,
  ): Promise<SeriesPoint[]> {
    return this.ledgerSeries(
      userId,
      SystemAccountCode.INCOME,
      -1n,
      period,
      granularity,
      db,
    );
  }

  /**
   * Spending in a period compared with the period before (Task 4.2.4), per
   * currency: whole calendar months compare with the preceding months,
   * other periods with the same-length window just before.
   */
  async compareSpending(
    userId: string,
    period: Period,
    db: DbClient = this.prisma,
  ): Promise<{
    period: Period;
    previousPeriod: Period;
    totals: Map<string, Comparison>;
  }> {
    const before = previousPeriod(period);
    const total = async (p: Period) =>
      sumByCurrency(
        (await this.spendingByCategory(userId, p, db)).map((r) => ({
          currency: r.currency,
          amount: r.amount,
        })),
      );
    const [now, then] = await Promise.all([total(period), total(before)]);
    return { period, previousPeriod: before, totals: compareTotals(now, then) };
  }

  /**
   * Spending trend across a period (Task 4.2.5), per currency: the fitted
   * direction of the bucket totals, their average and fitted change per
   * bucket. Needs at least three buckets.
   */
  async spendingTrend(
    userId: string,
    period: Period,
    granularity: Granularity,
    db: DbClient = this.prisma,
  ): Promise<Map<string, Trend>> {
    const points = await this.spendingByPeriod(userId, period, granularity, db);
    const currencies = [
      ...new Set(points.flatMap((p) => [...p.totals.keys()])),
    ];
    return new Map(
      currencies
        .sort()
        .map(
          (c) => [c, trend(points.map((p) => p.totals.get(c) ?? 0n))] as const,
        ),
    );
  }

  /**
   * Net ledger flow per bucket: (debits - credits) * sign, for one system
   * ledger, grouped by the UTC calendar bucket of each entry's date.
   */
  protected async ledgerSeries(
    userId: string,
    code: string,
    sign: 1n | -1n,
    period: Period,
    granularity: Granularity,
    db: DbClient,
  ): Promise<SeriesPoint[]> {
    const slices = buckets(period, granularity);
    const unit = granularity.toLowerCase();
    const rows = await db.$queryRaw<
      { bucket: string; currency: string; amount: bigint }[]
    >`
      SELECT to_char(date_trunc(${unit}, je.entry_date AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS bucket,
             jl.currency,
             SUM(jl.debit_amount - jl.credit_amount)::bigint AS amount
      FROM journal_lines jl
      JOIN journal_entries je ON je.id = jl.journal_entry_id
      JOIN ledger_accounts la ON la.id = jl.ledger_account_id
      WHERE je.user_id = ${userId}::uuid
        AND la.user_id = ${userId}::uuid
        AND je.status = 'POSTED'
        AND la.code = ${code}
        AND je.entry_date >= ${period.from}
        AND je.entry_date < ${period.to}
      GROUP BY 1, 2`;
    const currencies = [...new Set(rows.map((r) => r.currency))].sort();
    const value = new Map(
      rows.map((r) => [`${r.bucket}|${r.currency}`, r.amount * sign]),
    );
    return slices.map((b) => ({
      ...b,
      totals: new Map(
        currencies.map((c) => [c, value.get(`${b.key}|${c}`) ?? 0n] as const),
      ),
    }));
  }
}
