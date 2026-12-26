import { formatDateOnly } from '../../common/validation/date-only.js';
import type { Period } from './domain/period.js';
import type {
  Breakdown,
  CurrencyOverview,
  FinancialOverview,
  PeriodSummary,
  PeriodTotals,
} from './financial-overview.service.js';

const DAY_MS = 86_400_000;

/** A period as inclusive calendar days. */
export function toPeriodView(p: Period) {
  return {
    startDate: formatDateOnly(p.from),
    endDate: formatDateOnly(new Date(p.to.getTime() - DAY_MS)),
  };
}

function totalsView(t: PeriodTotals) {
  return {
    currency: t.currency,
    income: t.income.toString(),
    expenses: t.expenses.toString(),
    netCashFlow: t.netCashFlow.toString(),
  };
}

export interface CurrencyOverviewView {
  currency: string;
  totalLiquidAssets: string;
  totalSavings: string;
  totalLiabilities: string;
  moneyOwedToYou: string;
  netWorth: string;
  upcomingObligations: string;
  availableFunds: string;
  safetyBuffer: string;
  incomeThisMonth: string;
  expensesThisMonth: string;
}

function currencyView(c: CurrencyOverview): CurrencyOverviewView {
  return {
    currency: c.currency,
    totalLiquidAssets: c.totalLiquidAssets.toString(),
    totalSavings: c.totalSavings.toString(),
    totalLiabilities: c.totalLiabilities.toString(),
    moneyOwedToYou: c.moneyOwedToYou.toString(),
    netWorth: c.netWorth.toString(),
    upcomingObligations: c.upcomingObligations.toString(),
    availableFunds: c.availableFunds.toString(),
    safetyBuffer: c.safetyBuffer.toString(),
    incomeThisMonth: c.income.toString(),
    expensesThisMonth: c.expenses.toString(),
  };
}

/** api-specification.md §15.1: the default currency's figures, flat. */
export function toFinancialOverviewView(o: FinancialOverview) {
  return {
    ...currencyView(o.primary),
    otherCurrencies: o.otherCurrencies.map(currencyView),
    /** Present when startDate/endDate were given. */
    range: o.range
      ? {
          ...toPeriodView(o.range.period),
          totals: o.range.totals.map(totalsView),
        }
      : null,
    /** Obligations due up to this day (YYYY-MM-DD) count as upcoming. */
    obligationsUntil: formatDateOnly(o.obligationsUntil),
    basis: o.basis,
    asOf: o.asOf,
    dataFreshness: o.dataFreshness,
  };
}

/** api-specification.md §15.2. */
export function toPeriodSummaryView(s: PeriodSummary) {
  return {
    period: s.kind,
    ...toPeriodView(s.period),
    previous: toPeriodView(s.previousPeriod),
    totals: s.totals.map((t) => ({
      ...totalsView(t),
      previousIncome: t.previousIncome.toString(),
      previousExpenses: t.previousExpenses.toString(),
      incomeChangePercent: t.incomeChangePercent,
      expensesChangePercent: t.expensesChangePercent,
    })),
  };
}

function breakdownView(b: Breakdown) {
  return {
    currency: b.currency,
    total: b.total.toString(),
    categories: b.categories.map((c) => ({
      categoryId: c.categoryId,
      name: c.name,
      amount: c.amount.toString(),
      percentage: c.percentage,
    })),
  };
}

/** api-specification.md §15.3. */
export function toBreakdownView(
  type: string,
  period: Period,
  b: { primary: Breakdown; otherCurrencies: Breakdown[] },
) {
  return {
    type,
    ...toPeriodView(period),
    ...breakdownView(b.primary),
    otherCurrencies: b.otherCurrencies.map(breakdownView),
  };
}
