import { formatDateOnly } from '../../common/validation/date-only.js';
import type { Prisma } from '../../generated/prisma/client.js';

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
  status: string;
  /** Annual percent, e.g. "12.5", or null. */
  interestRate: string | null;
  /** The posting made when the money moved at creation, if any. */
  openingTransactionId: string | null;
  createdAt: Date;
}

export function toDebtView(d: Prisma.DebtGetPayload<object>): DebtView {
  return {
    id: d.id,
    name: d.name,
    type: d.type,
    principalAmount: d.principalAmount.toString(),
    outstandingAmount: d.outstandingAmount.toString(),
    currency: d.currency,
    dueDate: d.dueDate ? formatDateOnly(d.dueDate) : null,
    status: d.status,
    interestRate: d.interestRate?.toString() ?? null,
    openingTransactionId: d.openingTransactionId,
    createdAt: d.createdAt,
  };
}
