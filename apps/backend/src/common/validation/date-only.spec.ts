import { formatDateOnly, isDateOnly, parseDateOnly } from './date-only.js';

describe('date-only values', () => {
  it.each(['2027-01-25', '2028-02-29', '2026-12-31'])('accepts %s', (v) => {
    expect(isDateOnly(v)).toBe(true);
  });

  it.each([
    '2026-02-31',
    '2027-02-29',
    '2026-13-01',
    '25/01/2027',
    '2027-1-5',
    '',
    20270125,
  ])('rejects %j', (v) => {
    expect(isDateOnly(v)).toBe(false);
  });

  it('round-trips through a DATE value', () => {
    expect(formatDateOnly(parseDateOnly('2027-01-25'))).toBe('2027-01-25');
  });
});
