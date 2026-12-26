import { PrismaPg } from '@prisma/adapter-pg';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../../src/generated/prisma/client.js';

export type Tx = Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];

class Rollback extends Error {}

export function createTestClient(): PrismaClient {
  const connectionString = process.env['DATABASE_URL'];
  if (!connectionString) throw new Error('DATABASE_URL is not set (.env)');
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

/** Runs `fn` in a transaction that is always rolled back. */
export async function withRollback(
  prisma: PrismaClient,
  fn: (tx: Tx) => Promise<void>,
): Promise<void> {
  try {
    await prisma.$transaction(
      async (tx) => {
        await fn(tx);
        throw new Rollback();
      },
      { timeout: 20000 },
    );
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  }
}

export function createUser(tx: Tx, overrides: { email?: string } = {}) {
  return tx.user.create({
    data: { email: overrides.email ?? `test-${randomUUID()}@example.com` },
  });
}

export function createAccount(
  tx: Tx,
  userId: string,
  overrides: { name?: string; currency?: string } = {},
) {
  return tx.account.create({
    data: {
      userId,
      name: overrides.name ?? 'Cash',
      accountType: 'CASH',
      currency: overrides.currency ?? 'GHS',
    },
  });
}

export function createLedgerAccount(
  tx: Tx,
  userId: string,
  overrides: { code?: string } = {},
) {
  return tx.ledgerAccount.create({
    data: {
      userId,
      code: overrides.code ?? '1000',
      name: 'Cash',
      accountType: 'ASSET',
      normalBalance: 'DEBIT',
      currency: 'GHS',
    },
  });
}

export async function createTransaction(
  tx: Tx,
  userId: string,
  overrides: { accountId?: string; amount?: bigint } = {},
) {
  const accountId = overrides.accountId ?? (await createAccount(tx, userId)).id;
  return tx.transaction.create({
    data: {
      userId,
      accountId,
      type: 'EXPENSE',
      amount: overrides.amount ?? 2_550n,
      currency: 'GHS',
      transactionDate: new Date(),
    },
  });
}

export async function createJournalEntry(
  tx: Tx,
  userId: string,
  overrides: { reversalOfId?: string; status?: 'DRAFT' | 'POSTED' } = {},
) {
  const transaction = await createTransaction(tx, userId);
  return tx.journalEntry.create({
    data: {
      userId,
      transactionId: transaction.id,
      currency: 'GHS',
      description: 'Lunch',
      entryDate: new Date('2026-12-20T12:30:00Z'),
      ...overrides,
    },
  });
}

export function createSnapshot(tx: Tx, userId: string) {
  return tx.financialSnapshot.create({
    data: {
      userId,
      snapshotDate: new Date(),
      currency: 'GHS',
      totalLiquidAssets: 500_000n,
      totalLiabilities: 100_000n,
      availableFunds: 400_000n,
      safetyBuffer: 50_000n,
      sourceVersion: 'data-v1',
      calculationVersion: 'snapshot-1.0.0',
    },
  });
}
