import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { today } from '../commitments/occurrence-generator.service.js';
import type { CurrencyTotals } from './domain/currency-totals.js';
import {
  FIGURE_BASIS,
  overviewFigures,
  type OverviewFigures,
} from './domain/overview.js';
import { monthPeriod, type Period } from './domain/period.js';
import { FinancialSummaryService } from './financial-summary.service.js';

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
  /** The period income and expenses cover (default: this month). */
  period: Period;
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
  ) {}

  async overview(
    userId: string,
    options: { period?: Period; now?: Date } = {},
  ): Promise<FinancialOverview> {
    const now = options.now ?? new Date();
    const period = options.period ?? monthPeriod(now);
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
      period,
      obligationsUntil: until,
      basis: FIGURE_BASIS,
      asOf: now,
      dataFreshness: 'CURRENT',
    };
  }
}
