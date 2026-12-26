import {
  DEFAULT_CHART_OF_ACCOUNTS,
  financialAccountLedgerCode,
} from './chart-of-accounts.js';

describe('default chart of accounts', () => {
  it('has unique codes', () => {
    const codes = DEFAULT_CHART_OF_ACCOUNTS.map((a) => a.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it.each([
    ['cash', '1000', 'ASSET'],
    ['bank', '1010', 'ASSET'],
    ['Mobile Money', '1020', 'ASSET'],
    ['receivables', '1100', 'ASSET'],
    ['payables', '2000', 'LIABILITY'],
    ['opening equity', '3000', 'EQUITY'],
    ['income', '4000', 'INCOME'],
    ['expenses', '5000', 'EXPENSE'],
  ])('covers %s (%s, %s)', (_label, code, type) => {
    expect(DEFAULT_CHART_OF_ACCOUNTS).toContainEqual(
      expect.objectContaining({ code, accountType: type }),
    );
  });

  it('gives each account the normal balance of its type', () => {
    for (const a of DEFAULT_CHART_OF_ACCOUNTS) {
      const debitNormal =
        a.accountType === 'ASSET' || a.accountType === 'EXPENSE';
      expect(a.normalBalance, a.code).toBe(debitNormal ? 'DEBIT' : 'CREDIT');
    }
  });

  it('formats financial-account ledger codes', () => {
    expect(financialAccountLedgerCode('1020', 1)).toBe('1020-001');
    expect(financialAccountLedgerCode('1000', 12)).toBe('1000-012');
  });
});
