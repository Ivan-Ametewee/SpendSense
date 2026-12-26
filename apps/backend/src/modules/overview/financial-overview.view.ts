import { formatDateOnly } from '../../common/validation/date-only.js';
import type {
  CurrencyOverview,
  FinancialOverview,
} from './financial-overview.service.js';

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
    /** Obligations due up to this day (YYYY-MM-DD) count as upcoming. */
    obligationsUntil: formatDateOnly(o.obligationsUntil),
    basis: o.basis,
    asOf: o.asOf,
    dataFreshness: o.dataFreshness,
  };
}
