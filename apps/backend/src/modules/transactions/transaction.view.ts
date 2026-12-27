import type { Prisma } from '../../generated/prisma/client.js';

export interface TransactionView {
  id: string;
  accountId: string;
  /** Set on transfers only. */
  destinationAccountId: string | null;
  categoryId: string | null;
  type: string;
  status: string;
  source: string;
  /** Minor units, serialized as a string. */
  amount: string;
  currency: string;
  description: string | null;
  transferGroupId: string | null;
  transactionDate: Date;
  createdAt: Date;
  /** Set on an original that was reversed: the reversing transaction. */
  reversedByTransactionId: string | null;
  /**
   * Set on a reversal: the transaction it cancels. A reversal has the
   * original's type, so clients need this to show it as money back.
   */
  reversalOfTransactionId: string | null;
}

export function toTransactionView(
  t: Prisma.TransactionGetPayload<object> & {
    reversalOf?: { id: string } | null;
  },
): TransactionView {
  return {
    id: t.id,
    accountId: t.accountId,
    destinationAccountId: t.destinationAccountId,
    categoryId: t.categoryId,
    type: t.type,
    status: t.status,
    source: t.source,
    amount: t.amount.toString(),
    currency: t.currency,
    description: t.description,
    transferGroupId: t.transferGroupId,
    transactionDate: t.transactionDate,
    createdAt: t.createdAt,
    reversedByTransactionId: t.reversedById,
    reversalOfTransactionId: t.reversalOf?.id ?? null,
  };
}
