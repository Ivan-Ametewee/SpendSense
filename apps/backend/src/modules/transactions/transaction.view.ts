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
}

export function toTransactionView(
  t: Prisma.TransactionGetPayload<object>,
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
  };
}
