import type { DbClient } from '../../infrastructure/database/db-client.js';
import {
  debtStatus,
  outstandingAmount,
  type DerivedDebtStatus,
} from './domain/debt-outstanding.js';

export interface DebtBalance {
  outstanding: bigint;
  status: DerivedDebtStatus;
}

/**
 * Outstanding amount and status of each debt, derived from its recorded
 * payments whose transaction is still posted: a reversed payment no longer
 * counts (Task 3.5.5). The stored columns are only a cache of this.
 */
export async function debtBalances(
  db: DbClient,
  debts: readonly { id: string; principalAmount: bigint; status: string }[],
): Promise<Map<string, DebtBalance>> {
  if (debts.length === 0) return new Map();
  const payments = await db.debtPayment.findMany({
    where: {
      debtId: { in: debts.map((d) => d.id) },
      transaction: { status: 'POSTED' },
    },
    select: {
      debtId: true,
      amount: true,
      interestAmount: true,
      feeAmount: true,
    },
  });
  return new Map(
    debts.map((d) => {
      const outstanding = outstandingAmount(
        d.principalAmount,
        payments.filter((p) => p.debtId === d.id),
      );
      return [
        d.id,
        {
          outstanding,
          status: debtStatus(d.status, d.principalAmount, outstanding),
        },
      ] as const;
    }),
  );
}

/** Debts with money still to settle. */
export const OPEN_STATUSES: readonly DerivedDebtStatus[] = [
  'ACTIVE',
  'PARTIALLY_PAID',
];
