import type { EntrySide } from '../accounting.enums.js';

/**
 * A ledger account's balance from its posted totals, positive in the
 * direction of its normal balance (assets/expenses: debit; others: credit).
 */
export function signedBalance(
  normalBalance: EntrySide,
  debits: bigint,
  credits: bigint,
): bigint {
  return normalBalance === 'DEBIT' ? debits - credits : credits - debits;
}
