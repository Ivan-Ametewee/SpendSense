import { formatDateOnly } from '../../common/validation/date-only.js';
import type { Prisma } from '../../generated/prisma/client.js';

export interface ScheduledEventView {
  id: string;
  /** INCOME or EXPENSE. */
  type: string;
  commitmentId: string | null;
  expectedIncomeId: string | null;
  /** The commitment's name, for display. */
  name: string | null;
  /** Minor units. */
  amount: string;
  currency: string;
  /** YYYY-MM-DD. */
  dueDate: string;
  status: string;
  /** The transaction that settled it, once paid. */
  actualTransactionId: string | null;
  createdAt: Date;
}

export type ScheduledEventRow = Prisma.ScheduledEventGetPayload<{
  include: { commitment: { select: { name: true } } };
}>;

export function toScheduledEventView(e: ScheduledEventRow): ScheduledEventView {
  return {
    id: e.id,
    type: e.type,
    commitmentId: e.commitmentId,
    expectedIncomeId: e.expectedIncomeId,
    name: e.commitment?.name ?? null,
    amount: e.amount.toString(),
    currency: e.currency,
    dueDate: formatDateOnly(e.dueDate),
    status: e.status,
    actualTransactionId: e.actualTransactionId,
    createdAt: e.createdAt,
  };
}
