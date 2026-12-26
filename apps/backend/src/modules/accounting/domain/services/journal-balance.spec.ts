import { AccountingValidationError } from '../accounting.errors.js';
import type { JournalLineSpec } from '../journal-line.js';
import { Money } from '../value-objects/money.vo.js';
import { assertBalanced, totalsByCurrency } from './journal-balance.js';

const line = (
  side: 'DEBIT' | 'CREDIT',
  amount: bigint,
  currency = 'GHS',
): JournalLineSpec => ({
  ledgerAccountId: crypto.randomUUID(),
  side,
  amount: Money.of(amount, currency),
});

describe('journal balancing', () => {
  it('totals debits and credits per currency', () => {
    const totals = totalsByCurrency([
      line('DEBIT', 500n),
      line('CREDIT', 300n),
      line('CREDIT', 200n),
      line('DEBIT', 10n, 'USD'),
    ]);
    expect(totals.get('GHS')).toEqual({ debits: 500n, credits: 500n });
    expect(totals.get('USD')).toEqual({ debits: 10n, credits: 0n });
  });

  it.each([
    ['a simple expense', [line('DEBIT', 120_000n), line('CREDIT', 120_000n)]],
    [
      'a split entry',
      [line('DEBIT', 70n), line('DEBIT', 30n), line('CREDIT', 100n)],
    ],
    [
      'two currencies each balanced',
      [
        line('DEBIT', 100n),
        line('CREDIT', 100n),
        line('DEBIT', 5n, 'USD'),
        line('CREDIT', 5n, 'USD'),
      ],
    ],
  ])('accepts %s', (_label, lines) => {
    expect(() => assertBalanced(lines)).not.toThrow();
  });

  it.each([
    ['debits exceed credits', [line('DEBIT', 101n), line('CREDIT', 100n)]],
    ['one-sided', [line('DEBIT', 100n), line('DEBIT', 100n)]],
    [
      'balanced in total but not per currency',
      [line('DEBIT', 100n), line('CREDIT', 100n, 'USD')],
    ],
    ['a single line', [line('DEBIT', 100n)]],
  ])('rejects %s', (_label, lines) => {
    expect(() => assertBalanced(lines)).toThrow(AccountingValidationError);
  });

  it('explains which currency is out of balance', () => {
    const error = (() => {
      try {
        assertBalanced([line('DEBIT', 101n), line('CREDIT', 100n)]);
      } catch (e) {
        return e as AccountingValidationError;
      }
    })();
    expect(error?.details[0]?.message).toContain('GHS');
  });
});
