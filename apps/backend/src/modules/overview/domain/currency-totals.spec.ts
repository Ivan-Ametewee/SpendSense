import { describe, expect, it } from 'vitest';
import { subtractByCurrency, sumByCurrency } from './currency-totals.js';

describe('sumByCurrency', () => {
  it('never adds different currencies together', () => {
    const totals = sumByCurrency([
      { currency: 'USD', amount: 100n },
      { currency: 'GHS', amount: 250n },
      { currency: 'GHS', amount: -50n },
      { currency: 'USD', amount: 1n },
    ]);
    expect([...totals]).toEqual([
      ['GHS', 200n],
      ['USD', 101n],
    ]);
  });

  it('is empty for no items, and keeps zero totals', () => {
    expect(sumByCurrency([]).size).toBe(0);
    expect([...sumByCurrency([{ currency: 'GHS', amount: 0n }])]).toEqual([
      ['GHS', 0n],
    ]);
  });
});

describe('subtractByCurrency', () => {
  it('subtracts per currency, treating a missing side as zero', () => {
    const income = new Map([['GHS', 500n]]);
    const expenses = new Map([
      ['GHS', 650n],
      ['USD', 10n],
    ]);
    expect([...subtractByCurrency(income, expenses)]).toEqual([
      ['GHS', -150n],
      ['USD', -10n],
    ]);
  });
});
