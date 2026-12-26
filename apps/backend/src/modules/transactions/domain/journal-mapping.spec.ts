import { assertBalanced } from '../../accounting/domain/services/journal-balance.js';
import { parseJournalLines } from '../../accounting/domain/services/journal-lines.js';
import type { RawJournalLine } from '../../accounting/domain/services/journal-lines.js';
import { expenseLines, incomeLines } from './journal-mapping.js';

const WALLET = 'ledger-wallet';
const INCOME = 'ledger-4000';
const EXPENSES = 'ledger-5000';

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
