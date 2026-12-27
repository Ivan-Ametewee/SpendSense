import { describe, expect, it } from 'vitest';
import {
  billReminders,
  delayedIncomeAlerts,
  lowLiquidityAlert,
  repeatWindow,
  shortfallAlert,
} from './alerts.js';

const today = new Date('2026-12-30T00:00:00Z'); // a Wednesday
const day = (n: number) => new Date(today.getTime() + n * 86_400_000);
const bill = (id: string, d: number) => ({
  eventId: id,
  name: 'Rent',
  amount: 100000n,
  currency: 'GHS',
  dueDate: day(d),
});

describe('repeatWindow (9.3.5)', () => {
  it('is the day, or the Monday of the week', () => {
    expect(repeatWindow(today, 'DAILY')).toBe('2026-12-30');
    expect(repeatWindow(today, 'WEEKLY')).toBe('2026-12-28');
    expect(repeatWindow(day(-2), 'WEEKLY')).toBe('2026-12-28');
    expect(repeatWindow(day(-3), 'WEEKLY')).toBe('2026-12-21');
  });
});

describe('billReminders (9.3.1)', () => {
  it('reminds within the lead time once, and repeats overdue bills per window', () => {
    const drafts = billReminders(
      [bill('a', 3), bill('b', 4), bill('c', -1)],
      today,
      3,
      '2026-12-28',
    );
    expect(drafts.map((d) => [d.title, d.dedupeKey])).toEqual([
      ['Rent is due soon', 'bill:a'],
      ['Rent is overdue', 'bill-overdue:c:2026-12-28'],
    ]);
    expect(drafts[0].message).toBe('Rent (GHS 1000.00) is due on 2027-01-02.');
  });
  it('lead time 0 means only bills due today', () => {
    expect(
      billReminders([bill('a', 0), bill('b', 1)], today, 0, 'w').map(
        (d) => d.dedupeKey,
      ),
    ).toEqual(['bill:a']);
  });
});

describe('shortfallAlert (9.3.2)', () => {
  const f = {
    lowestBalance: -25000n,
    lowestDate: day(5),
    firstBelowZero: day(4),
    firstBelowBuffer: day(2),
  };
  it('flags a projected negative balance in calm words', () => {
    expect(shortfallAlert(f, 30000n, 'GHS', 'w')).toMatchObject({
      type: 'CASH_SHORTFALL',
      message:
        'You may run short by GHS 250.00 around 2027-01-04. This is a projection from your records.',
      dedupeKey: 'shortfall:2027-01-03:w',
    });
  });
  it('flags a dip below the buffer, and nothing otherwise', () => {
    expect(
      shortfallAlert(
        { ...f, lowestBalance: 10000n, firstBelowZero: null },
        30000n,
        'GHS',
        'w',
      ),
    ).toMatchObject({
      type: 'SAFETY_BUFFER_BREACH',
      dedupeKey: 'buffer:2027-01-01:w',
    });
    expect(
      shortfallAlert(
        { ...f, firstBelowZero: null, firstBelowBuffer: null },
        30000n,
        'GHS',
        'w',
      ),
    ).toBeNull();
  });
});

describe('delayedIncomeAlerts (9.3.3)', () => {
  it('alerts on delayed, overdue or past-date income only', () => {
    const inc = (id: string, d: number, status: string) => ({
      id,
      amount: 300000n,
      currency: 'GHS',
      expectedDate: day(d),
      status,
    });
    const drafts = delayedIncomeAlerts(
      [
        inc('a', -1, 'EXPECTED'),
        inc('b', 5, 'DELAYED'),
        inc('c', 5, 'EXPECTED'),
      ],
      today,
      'w',
    );
    expect(drafts.map((d) => d.dedupeKey)).toEqual([
      'income:a:w',
      'income:b:w',
    ]);
  });
});

describe('lowLiquidityAlert (9.3.4)', () => {
  it('alerts below the buffer, or below zero without one', () => {
    expect(lowLiquidityAlert(20000n, 30000n, 'GHS', 'w')?.message).toBe(
      "After the bills due in the next 30 days you'd have GHS 200.00, below your GHS 300.00 safety buffer.",
    );
    expect(lowLiquidityAlert(-1n, 0n, 'GHS', 'w')).not.toBeNull();
    expect(lowLiquidityAlert(0n, 0n, 'GHS', 'w')).toBeNull();
    expect(lowLiquidityAlert(30000n, 30000n, 'GHS', 'w')).toBeNull();
  });
});
