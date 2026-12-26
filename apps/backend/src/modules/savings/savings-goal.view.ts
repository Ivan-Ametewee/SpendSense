import { formatDateOnly } from '../../common/validation/date-only.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { goalProgress } from './domain/goal-progress.js';

export interface SavingsGoalView {
  id: string;
  name: string;
  /** Minor units. */
  targetAmount: string;
  currency: string;
  /** YYYY-MM-DD, or null without a deadline. */
  targetDate: string | null;
  status: string;
  /** Derived from recorded contributions; not editable. */
  progress: {
    savedAmount: string;
    remainingAmount: string;
    percentComplete: number;
    achieved: boolean;
  };
  createdAt: Date;
}

export function toSavingsGoalView(
  g: Prisma.SavingsGoalGetPayload<object>,
  saved: bigint,
): SavingsGoalView {
  const p = goalProgress(g.targetAmount, saved);
  return {
    id: g.id,
    name: g.name,
    targetAmount: g.targetAmount.toString(),
    currency: g.currency,
    targetDate: g.targetDate ? formatDateOnly(g.targetDate) : null,
    status: g.status,
    progress: {
      savedAmount: p.savedAmount.toString(),
      remainingAmount: p.remainingAmount.toString(),
      percentComplete: p.percentComplete,
      achieved: p.achieved,
    },
    createdAt: g.createdAt,
  };
}
