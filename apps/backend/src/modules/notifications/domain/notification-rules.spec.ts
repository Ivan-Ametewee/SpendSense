import { describe, expect, it } from 'vitest';
import {
  DEFAULT_NOTIFICATION_SETTINGS as D,
  deliverAt,
  isEnabled,
} from './notification-rules.js';

describe('isEnabled', () => {
  it('follows the matching switch; general notices are always on', () => {
    const off = { ...D, billsEnabled: false, shortfallEnabled: false };
    expect(isEnabled('UPCOMING_BILL', off)).toBe(false);
    expect(isEnabled('SAFETY_BUFFER_BREACH', off)).toBe(false);
    expect(isEnabled('INCOME_DELAY', off)).toBe(true);
    expect(isEnabled('GENERAL', off)).toBe(true);
  });
});

describe('deliverAt (quiet hours in the user timezone)', () => {
  const quiet = { ...D, quietHoursEnabled: true };
  const at = (iso: string) => new Date(iso);
  it('delivers now outside quiet hours or when disabled', () => {
    expect(
      deliverAt(at('2026-12-27T12:00:00Z'), quiet, 'Africa/Accra'),
    ).toEqual(at('2026-12-27T12:00:00Z'));
    expect(deliverAt(at('2026-12-27T23:00:00Z'), D, 'Africa/Accra')).toEqual(
      at('2026-12-27T23:00:00Z'),
    );
  });
  it('holds until the window ends, across midnight', () => {
    expect(
      deliverAt(at('2026-12-27T23:30:20Z'), quiet, 'Africa/Accra'),
    ).toEqual(at('2026-12-28T07:00:00Z'));
    expect(
      deliverAt(at('2026-12-28T06:59:00Z'), quiet, 'Africa/Accra'),
    ).toEqual(at('2026-12-28T07:00:00Z'));
    expect(
      deliverAt(at('2026-12-28T07:00:00Z'), quiet, 'Africa/Accra'),
    ).toEqual(at('2026-12-28T07:00:00Z'));
  });
  it('uses the timezone, not UTC', () => {
    // 21:30 UTC is 22:30 in Lagos (UTC+1): inside quiet hours there.
    expect(
      deliverAt(at('2026-12-27T21:30:00Z'), quiet, 'Africa/Lagos'),
    ).toEqual(at('2026-12-28T06:00:00Z'));
    expect(
      deliverAt(at('2026-12-27T21:30:00Z'), quiet, 'Africa/Accra'),
    ).toEqual(at('2026-12-27T21:30:00Z'));
  });
  it('handles same-day windows', () => {
    const lunch = {
      ...quiet,
      quietHoursStart: '12:00',
      quietHoursEnd: '13:00',
    };
    expect(
      deliverAt(at('2026-12-27T12:15:00Z'), lunch, 'Africa/Accra'),
    ).toEqual(at('2026-12-27T13:00:00Z'));
  });
});
