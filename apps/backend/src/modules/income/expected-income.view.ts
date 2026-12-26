import { formatDateOnly } from '../../common/validation/date-only.js';
import type { Prisma } from '../../generated/prisma/client.js';

export interface ExpectedIncomeView {
  id: string;
  incomeSourceId: string | null;
  /** Expected amount in minor units. */
  amount: string;
  currency: string;
  /** YYYY-MM-DD */
  expectedDate: string;
  confidence: string;
  status: string;
  notes: string | null;
  receivedAt: Date | null;
  /** What actually arrived, once received (may differ from `amount`). */
  receivedAmount: string | null;
  /** The income transaction that recorded it, once received. */
  receivedTransactionId: string | null;
  createdAt: Date;
}

export function toExpectedIncomeView(
  e: Prisma.ExpectedIncomeGetPayload<object>,
): ExpectedIncomeView {
  return {
    id: e.id,
    incomeSourceId: e.incomeSourceId,
    amount: e.amount.toString(),
    currency: e.currency,
    expectedDate: formatDateOnly(e.expectedDate),
    confidence: e.confidence,
    status: e.status,
    notes: e.notes,
    receivedAt: e.receivedAt,
    receivedAmount: e.receivedAmount?.toString() ?? null,
    receivedTransactionId: e.receivedTransactionId,
    createdAt: e.createdAt,
  };
}
