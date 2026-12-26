import { Currency, InvalidCurrencyError } from './currency.vo.js';

describe('Currency', () => {
  it.each([
    ['GHS', 2],
    ['USD', 2],
    ['JPY', 0],
    ['KWD', 3],
  ])('accepts ISO code %s with %i minor units', (code, minorUnits) => {
    const c = Currency.of(code);
    expect(c.code).toBe(code);
    expect(c.minorUnits).toBe(minorUnits);
  });

  it.each(['ghs', 'GH', 'CEDI', 'XYZ', 'AAA', '', '12A', null, 233])(
    'rejects invalid code %j',
    (code) => {
      expect(() => Currency.of(code as never)).toThrow(InvalidCurrencyError);
      expect(Currency.isValidCode(code)).toBe(false);
    },
  );

  it('compares by code', () => {
    expect(Currency.of('GHS').equals(Currency.of('GHS'))).toBe(true);
    expect(Currency.of('GHS').equals(Currency.of('USD'))).toBe(false);
  });
});
