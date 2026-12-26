import { formatDateOnly } from '../../common/validation/date-only.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { DebtBalance } from './debt-balances.js';
import type { DerivedDebtStatus } from './domain/debt-outstanding.js';

export interface DebtView {
  id: string;
  name: string;
  type: string;
  /** Minor units. */
  principalAmount: string;
  outstandingAmount: string;
  currency: string;
  /** YYYY-MM-DD, or null. */
  dueDate: string | null;
  status: DerivedDebtStatus;
  /** Annual percent, e.g. "12.5", or null. */
  interestRate: string | null;
  /** The posting made when the money moved at creation, if any. */
  openingTransactionId: string | null;
  createdAt: Date;
}

/** `balance` is the derived outstanding amount and status (Task 3.5.5). */
export function toDebtView(
  d: Prisma.DebtGetPayload<object>,
  balance: DebtBalance,
): DebtView {
  return {
    id: d.id,
    name: d.name,
    type: d.type,
    principalAmount: d.principalAmount.toString(),
    outstandingAmount: balance.outstanding.toString(),
    currency: d.currency,
    dueDate: d.dueDate ? formatDateOnly(d.dueDate) : null,
    status: balance.status,
    interestRate: d.interestRate?.toString() ?? null,
    openingTransactionId: d.openingTransactionId,
    createdAt: d.createdAt,
  };
}
