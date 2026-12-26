import { assertBalanced } from '../../accounting/domain/services/journal-balance.js';
import { parseJournalLines } from '../../accounting/domain/services/journal-lines.js';
import type { RawJournalLine } from '../../accounting/domain/services/journal-lines.js';
import { AccountingValidationError } from '../../accounting/domain/accounting.errors.js';
import { signedBalance } from '../../accounting/domain/services/ledger-balance.js';
import { expenseLines, incomeLines, transferLines } from './journal-mapping.js';

const WALLET = 'ledger-wallet';
const INCOME = 'ledger-4000';
const EXPENSES = 'ledger-5000';
const BANK = 'ledger-bank';

/** Validated lines as [ledger, side, amount] for readable assertions. */
function posted(lines: RawJournalLine[]) {
  const specs = parseJournalLines(lines);
  assertBalanced(specs);
  return specs.map((l) => [l.ledgerAccountId, l.side, l.amount.amount]);
}

describe('incomeLines', () => {
  it('debits the receiving account and credits income', () => {
    expect(
      posted(
        incomeLines({
          amount: 500_000n,
          currency: 'GHS',
          accountLedgerId: WALLET,
          incomeLedgerId: INCOME,
        }),
      ),
    ).toEqual([
      [WALLET, 'DEBIT', 500_000n],
      [INCOME, 'CREDIT', 500_000n],
    ]);
  });
});

describe('expenseLines', () => {
  it('debits expenses and credits the paying account', () => {
    expect(
      posted(
        expenseLines({
          amount: 120_000n,
          currency: 'GHS',
          accountLedgerId: WALLET,
          expenseLedgerId: EXPENSES,
        }),
      ),
    ).toEqual([
      [EXPENSES, 'DEBIT', 120_000n],
      [WALLET, 'CREDIT', 120_000n],
    ]);
  });
});

describe('transferLines', () => {
  const transfer = () =>
    transferLines({
      amount: 50_000n,
      currency: 'GHS',
      sourceLedgerId: WALLET,
      destinationLedgerId: BANK,
    });

  it('debits the destination and credits the source', () => {
    expect(posted(transfer())).toEqual([
      [BANK, 'DEBIT', 50_000n],
      [WALLET, 'CREDIT', 50_000n],
    ]);
  });

  it('affects exactly two financial accounts and leaves total assets unchanged', () => {
    const specs = parseJournalLines(transfer());
    const deltas = new Map<string, bigint>();
    for (const l of specs) {
      const d = signedBalance(
        'DEBIT',
        l.side === 'DEBIT' ? l.amount.amount : 0n,
        l.side === 'CREDIT' ? l.amount.amount : 0n,
      );
      deltas.set(l.ledgerAccountId, (deltas.get(l.ledgerAccountId) ?? 0n) + d);
    }
    expect(Object.fromEntries(deltas)).toEqual({
      [BANK]: 50_000n,
      [WALLET]: -50_000n,
    });
    expect([...deltas.values()].reduce((a, b) => a + b, 0n)).toBe(0n);
  });

  it('never touches income or expense', () => {
    const ledgers = transfer().map((l) => l.ledgerAccountId);
    expect(ledgers).not.toContain(INCOME);
    expect(ledgers).not.toContain(EXPENSES);
  });

  it('rejects a transfer to the same account', () => {
    expect(() =>
      transferLines({
        amount: 1n,
        currency: 'GHS',
        sourceLedgerId: WALLET,
        destinationLedgerId: WALLET,
      }),
    ).toThrow(AccountingValidationError);
  });
});
