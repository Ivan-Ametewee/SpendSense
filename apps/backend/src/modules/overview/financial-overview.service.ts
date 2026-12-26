import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { today } from '../commitments/occurrence-generator.service.js';
import type { CurrencyTotals } from './domain/currency-totals.js';
import {
  FIGURE_BASIS,
  overviewFigures,
  type OverviewFigures,
} from './domain/overview.js';
import { compareTotals } from './domain/comparison.js';
import { subtractByCurrency } from './domain/currency-totals.js';
import {
  currentPeriod,
  monthPeriod,
  previousPeriod,
  type Period,
  type PeriodKind,
} from './domain/period.js';
import { withPercentages, type CategoryShare } from './domain/breakdown.js';
import { FinancialSummaryService } from './financial-summary.service.js';
import { SpendingAnalysisService } from './spending-analysis.service.js';

/** Days ahead that count as "upcoming" for obligations. */
export const OBLIGATION_WINDOW_DAYS = 30;

export interface CurrencyOverview extends OverviewFigures {
  currency: string;
}

export interface FinancialOverview {
  /** The user's default currency: the headline figures. */
  primary: CurrencyOverview;
  /** Figures in any other currency, never converted or added in. */
  otherCurrencies: CurrencyOverview[];
  /** The month that incomeThisMonth/expensesThisMonth cover. */
  month: Period;
  /** Totals for a requested date range, if one was given. */
  range: { period: Period; totals: PeriodTotals[] } | null;
  /** Obligations due from today up to this day count as upcoming. */
  obligationsUntil: Date;
  basis: typeof FIGURE_BASIS;
  asOf: Date;
  /** Always computed live from the records. */
  dataFreshness: 'CURRENT';
}

/**
 * The user's financial position in one place (Task 4.3.1, spec §15.1),
 * assembled from the summary calculations, per currency.
 */
@Injectable()
export class FinancialOverviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly summary: FinancialSummaryService,
    private readonly analysis: SpendingAnalysisService,
  ) {}

  async overview(
    userId: string,
    options: { range?: Period; now?: Date } = {},
  ): Promise<FinancialOverview> {
    const now = options.now ?? new Date();
    const period = monthPeriod(now);
    const until = new Date(
      today(now).getTime() + OBLIGATION_WINDOW_DAYS * 86_400_000,
    );
    const [
      prefs,
      liquid,
      savings,
      other,
      debts,
      bills,
      debtsDue,
      income,
      expenses,
    ] = await Promise.all([
      this.prisma.userPreference.findUnique({ where: { userId } }),
      this.summary.liquidBalance(userId),
      this.summary.savingsBalance(userId),
      this.summary.otherAssetsBalance(userId),
      this.summary.debtSummary(userId),
      this.summary.upcomingCommitments(userId, OBLIGATION_WINDOW_DAYS, now, {
        mandatoryOnly: true,
      }),
      this.summary.debtsDue(userId, until),
      this.summary.income(userId, period),
      this.summary.expenses(userId, period),
    ]);
    const primaryCurrency = prefs?.defaultCurrency ?? 'GHS';
    const sources: CurrencyTotals[] = [
      liquid,
      savings,
      other,
      debts.owed,
      debts.lent,
      bills.dueSoon,
      bills.overdue,
      debtsDue,
      income,
      expenses,
    ];
    const others = [...new Set(sources.flatMap((t) => [...t.keys()]))]
      .filter((c) => c !== primaryCurrency)
      .sort();
    const figures = (currency: string): CurrencyOverview => {
      const v = (t: CurrencyTotals) => t.get(currency) ?? 0n;
      return {
        currency,
        ...overviewFigures({
          liquid: v(liquid),
          savings: v(savings),
          otherAssets: v(other),
          owed: v(debts.owed),
          lent: v(debts.lent),
          billsDue: v(bills.dueSoon) + v(bills.overdue),
          debtsDue: v(debtsDue),
          safetyBuffer:
            currency === primaryCurrency ? (prefs?.safetyBuffer ?? 0n) : 0n,
          income: v(income),
          expenses: v(expenses),
        }),
      };
    };
    return {
      primary: figures(primaryCurrency),
      otherCurrencies: others.map(figures),
      month: period,
      range: options.range
        ? {
            period: options.range,
            totals: await this.periodTotals(userId, options.range),
          }
        : null,
      obligationsUntil: until,
      basis: FIGURE_BASIS,
      asOf: now,
      dataFreshness: 'CURRENT',
    };
  }

  /**
   * Income, expenses and net cash flow for the current calendar week, month,
   * quarter or year, with the previous one for comparison (spec §15.2).
   */
  async periodSummary(
    userId: string,
    kind: PeriodKind,
    now = new Date(),
  ): Promise<PeriodSummary> {
    const period = currentPeriod(kind, now);
    const before = previousPeriod(period);
    const [current, previous] = await Promise.all([
      this.periodTotals(userId, period),
      this.periodTotals(userId, before),
    ]);
    const byCurrency = (
      list: PeriodTotals[],
      pick: (t: PeriodTotals) => bigint,
    ) => new Map(list.map((t) => [t.currency, pick(t)] as const));
    const income = compareTotals(
      byCurrency(current, (t) => t.income),
      byCurrency(previous, (t) => t.income),
    );
    const expenses = compareTotals(
      byCurrency(current, (t) => t.expenses),
      byCurrency(previous, (t) => t.expenses),
    );
    const currencies = [
      ...new Set([...income.keys(), ...expenses.keys()]),
    ].sort();
    return {
      kind,
      period,
      previousPeriod: before,
      totals: currencies.map((currency) => {
        const now = current.find((t) => t.currency === currency);
        return {
          currency,
          income: now?.income ?? 0n,
          expenses: now?.expenses ?? 0n,
          netCashFlow: now?.netCashFlow ?? 0n,
          previousIncome: income.get(currency)!.previous,
          previousExpenses: expenses.get(currency)!.previous,
          incomeChangePercent: income.get(currency)!.changePercent,
          expensesChangePercent: expenses.get(currency)!.changePercent,
        };
      }),
    };
  }

  /**
   * Income or expenses in a period by category (spec §15.3): the default
   * currency's breakdown, and any other currency's separately.
   */
  async breakdown(
    userId: string,
    type: 'INCOME' | 'EXPENSE',
    period: Period,
  ): Promise<{ primary: Breakdown; otherCurrencies: Breakdown[] }> {
    const [prefs, rows] = await Promise.all([
      this.prisma.userPreference.findUnique({ where: { userId } }),
      type === 'INCOME'
        ? this.analysis.incomeByCategory(userId, period)
        : this.analysis.spendingByCategory(userId, period),
    ]);
    const primaryCurrency = prefs?.defaultCurrency ?? 'GHS';
    const of = (currency: string): Breakdown => ({
      currency,
      ...withPercentages(rows.filter((r) => r.currency === currency)),
    });
    const others = [...new Set(rows.map((r) => r.currency))]
      .filter((c) => c !== primaryCurrency)
      .sort();
    return { primary: of(primaryCurrency), otherCurrencies: others.map(of) };
  }

  /** Income, expenses and net cash flow in a period, per currency. */
  async periodTotals(userId: string, period: Period): Promise<PeriodTotals[]> {
    const [income, expenses] = await Promise.all([
      this.summary.income(userId, period),
      this.summary.expenses(userId, period),
    ]);
    const net = subtractByCurrency(income, expenses);
    return [...net.keys()].map((currency) => ({
      currency,
      income: income.get(currency) ?? 0n,
      expenses: expenses.get(currency) ?? 0n,
      netCashFlow: net.get(currency) ?? 0n,
    }));
  }
}

export interface PeriodTotals {
  currency: string;
  income: bigint;
  expenses: bigint;
  netCashFlow: bigint;
}

export interface PeriodSummary {
  kind: PeriodKind;
  period: Period;
  previousPeriod: Period;
  totals: (PeriodTotals & {
    previousIncome: bigint;
    previousExpenses: bigint;
    incomeChangePercent: number | null;
    expensesChangePercent: number | null;
  })[];
}

export interface Breakdown {
  currency: string;
  total: bigint;
  categories: CategoryShare[];
}
