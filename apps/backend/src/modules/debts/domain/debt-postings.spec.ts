import { describe, expect, it } from 'vitest';
import type { Posting } from '../../transactions/transactions.service.js';
import { openingPostings, paymentPostings } from './debt-postings.js';

const balanced = (ps: Posting[]) =>
  ps.reduce((n, p) => n + (p.side === 'DEBIT' ? p.amount : -p.amount), 0n) ===
  0n;

describe('openingPostings', () => {
  it('a loan received is a liability, not income', () => {
    const ps = openingPostings('MONEY_OWED', 200_000n);
    expect(ps).toEqual([
      { ledger: 'ACCOUNT', side: 'DEBIT', amount: 200_000n },
      { ledger: '2000', side: 'CREDIT', amount: 200_000n },
    ]);
    expect(balanced(ps)).toBe(true);
  });

  it('money lent is a receivable, not an expense', () => {
    expect(openingPostings('MONEY_LENT', 5_000n)).toEqual([
      { ledger: '1100', side: 'DEBIT', amount: 5_000n },
      { ledger: 'ACCOUNT', side: 'CREDIT', amount: 5_000n },
    ]);
  });
});

describe('paymentPostings', () => {
  it('repaying a loan: principal settles payables, interest is an expense', () => {
    const ps = paymentPostings(
      'MONEY_OWED',
      { principal: 45_000n, charges: 5_000n },
      true,
    );
    expect(ps).toEqual([
      { ledger: '2000', side: 'DEBIT', amount: 45_000n },
      { ledger: '5000', side: 'DEBIT', amount: 5_000n },
      { ledger: 'ACCOUNT', side: 'CREDIT', amount: 50_000n },
    ]);
    expect(balanced(ps)).toBe(true);
  });

  it('being repaid: principal recovers the receivable, interest is income', () => {
    const ps = paymentPostings(
      'MONEY_LENT',
      { principal: 3_000n, charges: 200n },
      true,
    );
    expect(ps).toEqual([
      { ledger: 'ACCOUNT', side: 'DEBIT', amount: 3_200n },
      { ledger: '1100', side: 'CREDIT', amount: 3_000n },
      { ledger: '4000', side: 'CREDIT', amount: 200n },
    ]);
    expect(balanced(ps)).toBe(true);
  });

  it('a debt that predates the books settles against opening balance equity', () => {
    expect(
      paymentPostings('MONEY_OWED', { principal: 10n, charges: 0n }, false),
    ).toEqual([
      { ledger: '3000', side: 'DEBIT', amount: 10n },
      { ledger: 'ACCOUNT', side: 'CREDIT', amount: 10n },
    ]);
    expect(
      paymentPostings('MONEY_LENT', { principal: 10n, charges: 0n }, false),
    ).toEqual([
      { ledger: 'ACCOUNT', side: 'DEBIT', amount: 10n },
      { ledger: '3000', side: 'CREDIT', amount: 10n },
    ]);
  });

  it('a fee-only payment does not touch the principal', () => {
    const ps = paymentPostings(
      'MONEY_OWED',
      { principal: 0n, charges: 1_500n },
      true,
    );
    expect(ps.map((p) => p.ledger)).toEqual(['5000', 'ACCOUNT']);
  });

  it('rejects empty or negative payments', () => {
    expect(() =>
      paymentPostings('MONEY_OWED', { principal: 0n, charges: 0n }, true),
    ).toThrow();
    expect(() =>
      paymentPostings('MONEY_LENT', { principal: -1n, charges: 5n }, true),
    ).toThrow();
  });
});
