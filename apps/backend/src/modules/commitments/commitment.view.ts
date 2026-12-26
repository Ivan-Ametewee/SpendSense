import { formatDateOnly } from '../../common/validation/date-only.js';
import type { Prisma } from '../../generated/prisma/client.js';

export interface CommitmentView {
  id: string;
  name: string;
  description: string | null;
  /** Minor units. */
  amount: string;
  currency: string;
  frequency: string;
  priority: string;
  status: string;
  isMandatory: boolean;
  /** YYYY-MM-DD: when it is (first) due; anchors recurring schedules. */
  nextDueDate: string;
  createdAt: Date;
}

export function toCommitmentView(
  c: Prisma.FinancialCommitmentGetPayload<object>,
): CommitmentView {
  return {
    id: c.id,
    name: c.name,
    description: c.description,
    amount: c.amount.toString(),
    currency: c.currency,
    frequency: c.frequency,
    priority: c.priority,
    status: c.status,
    isMandatory: c.isMandatory,
    nextDueDate: formatDateOnly(c.nextDueDate),
    createdAt: c.createdAt,
  };
}
