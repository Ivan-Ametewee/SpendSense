import { formatDateOnly } from '../../common/validation/date-only.js';
import type { Prisma } from '../../generated/prisma/client.js';

export interface SavingsGoalView {
  id: string;
  name: string;
  /** Minor units. */
  targetAmount: string;
  currency: string;
  /** YYYY-MM-DD, or null without a deadline. */
  targetDate: string | null;
  status: string;
  createdAt: Date;
}

export function toSavingsGoalView(
  g: Prisma.SavingsGoalGetPayload<object>,
): SavingsGoalView {
  return {
    id: g.id,
    name: g.name,
    targetAmount: g.targetAmount.toString(),
    currency: g.currency,
    targetDate: g.targetDate ? formatDateOnly(g.targetDate) : null,
    status: g.status,
    createdAt: g.createdAt,
  };
}
