import { moneyText } from '../../../common/money/money-text.js';
import { formatDateOnly } from '../../../common/validation/date-only.js';
import type { NotificationType } from '../../../generated/prisma/enums.js';
import type { AlertFrequency } from './notification-rules.js';

/** A notification an alert rule wants to send. */
export interface AlertDraft {
  type: NotificationType;
  title: string;
  message: string;
  data: Record<string, string | null>;
  dedupeKey: string;
}

const DAY_MS = 86_400_000;
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY_MS);

/**
 * The repeat window for an ongoing problem (Task 9.3.5): the day, or the
 * Monday of the week. Part of the dedupe key, so the same problem is
 * repeated at most once per window.
 */
export function repeatWindow(today: Date, frequency: AlertFrequency): string {
  if (frequency === 'DAILY') return formatDateOnly(today);
  const sinceMonday = (today.getUTCDay() + 6) % 7;
  return formatDateOnly(addDays(today, -sinceMonday));
}

export interface UnpaidBill {
  eventId: string;
  name: string;
  amount: bigint;
  currency: string;
  dueDate: Date;
}

/**
 * Upcoming commitment reminders (Task 9.3.1): one per bill due within
 * `daysBefore` days, once; overdue bills are repeated per window.
 */
export function billReminders(
  bills: readonly UnpaidBill[],
  today: Date,
  daysBefore: number,
  window: string,
): AlertDraft[] {
  const last = addDays(today, daysBefore);
  return bills.flatMap((b): AlertDraft[] => {
    const due = formatDateOnly(b.dueDate);
    const data = {
      eventId: b.eventId,
      amount: b.amount.toString(),
      currency: b.currency,
      dueDate: due,
    };
    if (b.dueDate < today) {
      return [
        {
          type: 'UPCOMING_BILL',
          title: `${b.name} is overdue`,
          message: `${b.name} (${moneyText(b.amount, b.currency)}) was due on ${due} and isn't marked as paid.`,
          data,
          dedupeKey: `bill-overdue:${b.eventId}:${window}`,
        },
      ];
    }
    if (b.dueDate > last) return [];
    return [
      {
        type: 'UPCOMING_BILL',
        title: `${b.name} is due soon`,
        message: `${b.name} (${moneyText(b.amount, b.currency)}) is due on ${due}.`,
        data,
        dedupeKey: `bill:${b.eventId}`,
      },
    ];
  });
}

/**
 * Forecast shortfall alert (Task 9.3.2) from the deterministic forecast:
 * below zero is a CASH_SHORTFALL; below the safety buffer only is a
 * SAFETY_BUFFER_BREACH.
 */
export function shortfallAlert(
  f: {
    lowestBalance: bigint;
    lowestDate: Date;
    firstBelowZero: Date | null;
    firstBelowBuffer: Date | null;
  },
  safetyBuffer: bigint,
  currency: string,
  window: string,
): AlertDraft | null {
  if (f.firstBelowZero) {
    const date = formatDateOnly(f.firstBelowZero);
    return {
      type: 'CASH_SHORTFALL',
      title: 'You may run short',
      message: `You may run short by ${moneyText(-f.lowestBalance, currency)} around ${formatDateOnly(f.lowestDate)}. This is a projection from your records.`,
      data: {
        riskDate: date,
        lowestProjectedBalance: f.lowestBalance.toString(),
        currency,
      },
      dedupeKey: `shortfall:${date}:${window}`,
    };
  }
  if (f.firstBelowBuffer && safetyBuffer > 0n) {
    const date = formatDateOnly(f.firstBelowBuffer);
    return {
      type: 'SAFETY_BUFFER_BREACH',
      title: 'Your balance may dip below your buffer',
      message: `Your balance is projected to dip to ${moneyText(f.lowestBalance, currency)} around ${formatDateOnly(f.lowestDate)}, below your ${moneyText(safetyBuffer, currency)} safety buffer.`,
      data: {
        riskDate: date,
        lowestProjectedBalance: f.lowestBalance.toString(),
        currency,
      },
      dedupeKey: `buffer:${date}:${window}`,
    };
  }
  return null;
}

export interface PendingIncome {
  id: string;
  amount: bigint;
  currency: string;
  expectedDate: Date;
  status: string;
}

/**
 * Delayed income alert (Task 9.3.3): expected income marked delayed or
 * overdue, or past its date and not received; repeated per window.
 */
export function delayedIncomeAlerts(
  incomes: readonly PendingIncome[],
  today: Date,
  window: string,
): AlertDraft[] {
  return incomes
    .filter(
      (i) =>
        i.status === 'DELAYED' ||
        i.status === 'OVERDUE' ||
        i.expectedDate < today,
    )
    .map((i) => ({
      type: 'INCOME_DELAY' as const,
      title: 'Expected income is late',
      message: `${moneyText(i.amount, i.currency)} expected on ${formatDateOnly(i.expectedDate)} hasn't been recorded as received. Forecasts no longer count on it.`,
      data: {
        expectedIncomeId: i.id,
        amount: i.amount.toString(),
        currency: i.currency,
      },
      dedupeKey: `income:${i.id}:${window}`,
    }));
}

/**
 * Low liquidity alert (Task 9.3.4): money available after bills due in
 * the next 30 days is below the safety buffer (or below zero without one).
 */
export function lowLiquidityAlert(
  availableFunds: bigint,
  safetyBuffer: bigint,
  currency: string,
  window: string,
): AlertDraft | null {
  if (availableFunds >= safetyBuffer && availableFunds >= 0n) return null;
  const below =
    safetyBuffer > 0n
      ? `, below your ${moneyText(safetyBuffer, currency)} safety buffer`
      : '';
  return {
    type: 'SAFETY_BUFFER_BREACH',
    title: 'Money available is low',
    message: `After the bills due in the next 30 days you'd have ${moneyText(availableFunds, currency)}${below}.`,
    data: { availableFunds: availableFunds.toString(), currency },
    dedupeKey: `liquidity:${window}`,
  };
}
