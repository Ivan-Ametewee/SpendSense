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
