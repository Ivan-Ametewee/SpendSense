import type { Prisma } from '../../generated/prisma/client.js';

export interface IncomeSourceView {
  id: string;
  name: string;
  frequency: string;
  /** Typical amount per payment in minor units, or null if unknown. */
  expectedAmount: string | null;
  currency: string;
  isActive: boolean;
  createdAt: Date;
}

export function toIncomeSourceView(
  s: Prisma.IncomeSourceGetPayload<object>,
): IncomeSourceView {
  return {
    id: s.id,
    name: s.name,
    frequency: s.frequency,
    expectedAmount: s.expectedAmount?.toString() ?? null,
    currency: s.currency,
    isActive: s.isActive,
    createdAt: s.createdAt,
  };
}
