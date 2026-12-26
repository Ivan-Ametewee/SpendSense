import { SystemAccountCode } from '../../accounting/domain/chart-of-accounts.js';
import type { Posting } from '../../transactions/transactions.service.js';

export type DebtType = 'MONEY_OWED' | 'MONEY_LENT';

/**
 * Posting rules for debts (api-specification.md §14.5). "ACCOUNT" is the
 * user's cash account the money moved through.
 *
 * - Money owed (a loan): received cash is a liability, not income
 *   (Dr account / Cr 2000 payables).
 * - Money lent: cash given is an asset still owned, not an expense
 *   (Dr 1100 receivables / Cr account).
 */
export function openingPostings(type: DebtType, amount: bigint): Posting[] {
  return type === 'MONEY_OWED'
    ? [
        { ledger: 'ACCOUNT', side: 'DEBIT', amount },
        { ledger: SystemAccountCode.PAYABLES, side: 'CREDIT', amount },
      ]
    : [
        { ledger: SystemAccountCode.RECEIVABLES, side: 'DEBIT', amount },
        { ledger: 'ACCOUNT', side: 'CREDIT', amount },
      ];
}

export interface PaymentSplit {
  /** Reduces what is outstanding. */
  principal: bigint;
  /** Interest and fees: an expense when paid, income when received. */
  charges: bigint;
}

/**
 * A repayment. Only interest and fees are expense (owed) or income (lent);
 * the principal settles the debt. `booked` says whether the debt was posted
 * when created: if not (it predates the books), the principal settles
 * against opening balance equity instead of payables/receivables.
 */
export function paymentPostings(
  type: DebtType,
  split: PaymentSplit,
  booked: boolean,
): Posting[] {
  const total = split.principal + split.charges;
  if (split.principal < 0n || split.charges < 0n || total <= 0n) {
    throw new RangeError('A payment needs a positive amount');
  }
  const principalLedger = booked
    ? type === 'MONEY_OWED'
      ? SystemAccountCode.PAYABLES
      : SystemAccountCode.RECEIVABLES
    : SystemAccountCode.OPENING_BALANCE_EQUITY;
  const postings: Posting[] = [];
  if (type === 'MONEY_OWED') {
    if (split.principal > 0n) {
      postings.push({
        ledger: principalLedger,
        side: 'DEBIT',
        amount: split.principal,
      });
    }
    if (split.charges > 0n) {
      postings.push({
        ledger: SystemAccountCode.EXPENSES,
        side: 'DEBIT',
        amount: split.charges,
      });
    }
    postings.push({ ledger: 'ACCOUNT', side: 'CREDIT', amount: total });
  } else {
    postings.push({ ledger: 'ACCOUNT', side: 'DEBIT', amount: total });
    if (split.principal > 0n) {
      postings.push({
        ledger: principalLedger,
        side: 'CREDIT',
        amount: split.principal,
      });
    }
    if (split.charges > 0n) {
      postings.push({
        ledger: SystemAccountCode.INCOME,
        side: 'CREDIT',
        amount: split.charges,
      });
    }
  }
  return postings;
}
