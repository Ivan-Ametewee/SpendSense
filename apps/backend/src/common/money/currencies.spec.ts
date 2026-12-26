import { isSupportedCurrency } from './currencies.js';

describe('isSupportedCurrency', () => {
  it('accepts GHS', () => expect(isSupportedCurrency('GHS')).toBe(true));
  it.each(['USD', 'ghs', 'XYZ', 'toString', ''])('rejects %j', (code) =>
    expect(isSupportedCurrency(code)).toBe(false),
  );
});
