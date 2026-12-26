import { AccountingValidationError } from '../../accounting/domain/accounting.errors.js';
import type { RawJournalLine } from '../../accounting/domain/services/journal-lines.js';

/** Amount and currency shared by every mapping. */
export interface PostingAmount {
  amount: bigint;
  currency: string;
}

const debit = (ledgerAccountId: string, p: PostingAmount): RawJournalLine => ({
  ledgerAccountId,
  debitAmount: p.amount,
  currency: p.currency,
});

const credit = (ledgerAccountId: string, p: PostingAmount): RawJournalLine => ({
  ledgerAccountId,
  creditAmount: p.amount,
  currency: p.currency,
});

/** Income received into an account: Dr account (asset) / Cr income. */
export function incomeLines(
  p: PostingAmount & { accountLedgerId: string; incomeLedgerId: string },
): RawJournalLine[] {
  return [debit(p.accountLedgerId, p), credit(p.incomeLedgerId, p)];
}

/** Expense paid from an account: Dr expense / Cr account (asset). */
export function expenseLines(
  p: PostingAmount & { accountLedgerId: string; expenseLedgerId: string },
): RawJournalLine[] {
  return [debit(p.expenseLedgerId, p), credit(p.accountLedgerId, p)];
}

/**
 * Money moved between two of the user's accounts:
 * Dr destination (asset) / Cr source (asset). Never income or expense.
 */
export function transferLines(
  p: PostingAmount & { sourceLedgerId: string; destinationLedgerId: string },
): RawJournalLine[] {
  if (p.sourceLedgerId === p.destinationLedgerId) {
    throw new AccountingValidationError(
      'A transfer needs two different accounts.',
      [
        {
          field: 'destinationAccountId',
          message: 'Choose a different account.',
        },
      ],
    );
  }
  return [debit(p.destinationLedgerId, p), credit(p.sourceLedgerId, p)];
}
