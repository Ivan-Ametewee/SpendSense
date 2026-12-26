import { AccountingValidationError } from '../accounting.errors.js';
import {
  assertLedgerReferences,
  parseJournalLines,
  type LedgerAccountRef,
} from './journal-lines.js';

const CASH = '8f6c2b1e-4a2d-4c3b-9e1f-2a7d5c6b8e90';
const FOOD = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';

describe('parseJournalLines', () => {
  it('converts debit and credit lines into specs', () => {
    const [d, c] = parseJournalLines([
      { ledgerAccountId: FOOD, debitAmount: '2550', currency: 'GHS' },
      { ledgerAccountId: CASH, creditAmount: 2550n, currency: 'GHS' },
    ]);
    expect(d).toMatchObject({ side: 'DEBIT', ledgerAccountId: FOOD });
    expect(d!.amount.amount).toBe(2550n);
    expect(c).toMatchObject({ side: 'CREDIT', ledgerAccountId: CASH });
  });

  it('treats a zero on the other side as absent', () => {
    const [l] = parseJournalLines([
      {
        ledgerAccountId: FOOD,
        debitAmount: '5',
        creditAmount: '0',
        currency: 'GHS',
      },
    ]);
    expect(l!.side).toBe('DEBIT');
  });

  it.each([
    ['both sides', { debitAmount: '1', creditAmount: '1' }],
    ['neither side', {}],
    ['zero only', { debitAmount: '0' }],
    ['a negative amount', { debitAmount: '-5' }],
    ['a decimal amount', { debitAmount: '25.50' }],
    ['garbage', { creditAmount: 'ten' }],
    ['an invalid currency', { debitAmount: '5', currency: 'XYZ' }],
  ])('rejects a line with %s', (_label, patch) => {
    expect(() =>
      parseJournalLines([{ ledgerAccountId: FOOD, currency: 'GHS', ...patch }]),
    ).toThrow(AccountingValidationError);
  });
});

describe('assertLedgerReferences', () => {
  const account = (
    patch: Partial<LedgerAccountRef> = {},
  ): LedgerAccountRef => ({
    id: CASH,
    currency: 'GHS',
    isActive: true,
    isSystem: false,
    code: '1000-001',
    ...patch,
  });
  const lines = parseJournalLines([
    { ledgerAccountId: CASH, debitAmount: '1', currency: 'GHS' },
  ]);

  it('accepts a line on an active, matching account', () => {
    expect(() => assertLedgerReferences(lines, [account()])).not.toThrow();
  });

  it.each([
    ['an unknown (or foreign) account', []],
    ['an inactive account', [account({ isActive: false })]],
    ['a currency mismatch', [account({ currency: 'USD' })]],
    ['a system group account', [account({ isSystem: true, code: '1000' })]],
  ])('rejects %s', (_label, accounts) => {
    expect(() => assertLedgerReferences(lines, accounts)).toThrow(
      AccountingValidationError,
    );
  });

  it('allows postings to non-group system accounts such as income', () => {
    expect(() =>
      assertLedgerReferences(lines, [
        account({ isSystem: true, code: '4000' }),
      ]),
    ).not.toThrow();
  });
});
