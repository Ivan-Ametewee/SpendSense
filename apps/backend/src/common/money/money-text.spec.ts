import { describe, expect, it } from 'vitest';
import { moneyText } from './money-text.js';

describe('moneyText', () => {
  it('formats minor units with two decimals and a sign', () => {
    expect(moneyText(80000n, 'GHS')).toBe('GHS 800.00');
    expect(moneyText(-550n, 'GHS')).toBe('-GHS 5.50');
    expect(moneyText(7n, 'GHS')).toBe('GHS 0.07');
  });
});
