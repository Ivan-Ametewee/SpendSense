import type { NotificationType } from '../../../generated/prisma/enums.js';

export interface NotificationSettings {
  billsEnabled: boolean;
  shortfallEnabled: boolean;
  incomeEnabled: boolean;
  savingsEnabled: boolean;
  quietHoursEnabled: boolean;
  /** "HH:MM" in the user's timezone. */
  quietHoursStart: string;
  quietHoursEnd: string;
  /** Days before a bill is due to remind about it (0-14). */
  billReminderDays: number;
  /** How often an ongoing problem is repeated (Task 9.3.5). */
  alertFrequency: AlertFrequency;
}

export const ALERT_FREQUENCIES = ['DAILY', 'WEEKLY'] as const;
export type AlertFrequency = (typeof ALERT_FREQUENCIES)[number];

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  billsEnabled: true,
  shortfallEnabled: true,
  incomeEnabled: true,
  savingsEnabled: true,
  quietHoursEnabled: false,
  quietHoursStart: '22:00',
  quietHoursEnd: '07:00',
  billReminderDays: 3,
  alertFrequency: 'WEEKLY',
};

type Switch =
  'billsEnabled' | 'shortfallEnabled' | 'incomeEnabled' | 'savingsEnabled';

/** The preference that controls each kind of notification (null: always on). */
export const NOTIFICATION_SWITCH: Record<NotificationType, Switch | null> = {
  UPCOMING_BILL: 'billsEnabled',
  CASH_SHORTFALL: 'shortfallEnabled',
  SAFETY_BUFFER_BREACH: 'shortfallEnabled',
  INCOME_DELAY: 'incomeEnabled',
  SAVINGS_MILESTONE: 'savingsEnabled',
  SPENDING_ALERT: null,
  GENERAL: null,
};

export function isEnabled(type: NotificationType, s: NotificationSettings) {
  const key = NOTIFICATION_SWITCH[type];
  return key === null || s[key];
}

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** Minutes since local midnight at `at` in `timeZone`. */
function localMinutes(at: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return get('hour') * 60 + get('minute');
}

/**
 * When a notification created at `at` may be delivered: `at` itself, or
 * the end of quiet hours (in the user's timezone) when `at` falls inside
 * them. Windows may cross midnight (22:00-07:00).
 */
export function deliverAt(
  at: Date,
  s: NotificationSettings,
  timeZone: string,
): Date {
  if (!s.quietHoursEnabled) return at;
  const start = minutes(s.quietHoursStart);
  const end = minutes(s.quietHoursEnd);
  if (start === end) return at;
  const now = localMinutes(at, timeZone);
  const inside =
    start < end ? now >= start && now < end : now >= start || now < end;
  if (!inside) return at;
  const wait = (end - now + 1440) % 1440;
  const minuteStart = new Date(Math.floor(at.getTime() / 60_000) * 60_000);
  return new Date(minuteStart.getTime() + wait * 60_000);
}
