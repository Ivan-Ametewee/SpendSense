/** A recorded repayment, as far as the outstanding amount is concerned. */
export interface RecordedPayment {
  amount: bigint;
  interestAmount: bigint;
  feeAmount: bigint;
}

/**
 * What is still owed: the principal minus the principal part of every
 * recorded payment. Never negative: over-payment is refused when recorded.
 */
export function outstandingAmount(
  principal: bigint,
  payments: readonly RecordedPayment[],
): bigint {
  const repaid = payments.reduce(
    (sum, p) => sum + (p.amount - p.interestAmount - p.feeAmount),
    0n,
  );
  return repaid >= principal ? 0n : principal - repaid;
}

export type DerivedDebtStatus =
  'ACTIVE' | 'PARTIALLY_PAID' | 'SETTLED' | 'CANCELLED';

/** Status follows the money; only a cancellation is stored as such. */
export function debtStatus(
  stored: string,
  principal: bigint,
  outstanding: bigint,
): DerivedDebtStatus {
  if (stored === 'CANCELLED') return 'CANCELLED';
  if (outstanding === 0n) return 'SETTLED';
  return outstanding < principal ? 'PARTIALLY_PAID' : 'ACTIVE';
}
