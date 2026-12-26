import {
  createAccount,
  createJournalEntry,
  createTestClient,
  createTransaction,
  createUser,
  withRollback,
} from './db-helpers.js';

const prisma = createTestClient();
afterAll(() => prisma.$disconnect());

describe('Transaction', () => {
  it.each(['INCOME', 'EXPENSE', 'TRANSFER'] as const)(
    'belongs to a user and supports %s',
    (type) =>
      withRollback(prisma, async (tx) => {
        const user = await createUser(tx);
        const account = await createAccount(tx, user.id);
        const destination =
          type === 'TRANSFER' ? await createAccount(tx, user.id) : null;
        const created = await tx.transaction.create({
          data: {
            userId: user.id,
            accountId: account.id,
            destinationAccountId: destination?.id,
            type,
            amount: 50_000n,
            currency: 'GHS',
            transactionDate: new Date(),
          },
        });
        expect(created).toMatchObject({
          type,
          status: 'DRAFT',
          source: 'MANUAL',
          amount: 50_000n,
        });
        expect(await tx.transaction.count({ where: { userId: user.id } })).toBe(
          1,
        );
      }),
  );

  it('references its journal entry once posted', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const entry = await createJournalEntry(tx, user.id);
      const found = await tx.transaction.findUniqueOrThrow({
        where: { id: entry.transactionId },
        include: { journalEntry: true },
      });
      expect(found.journalEntry?.id).toBe(entry.id);
    }));

  it.each([0n, -100n])('rejects a non-positive amount (%s)', (amount) =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      await expect(
        createTransaction(tx, user.id, { amount }),
      ).rejects.toThrow();
    }),
  );

  it('rejects a reused idempotency key for the same user', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const account = await createAccount(tx, user.id);
      const data = {
        userId: user.id,
        accountId: account.id,
        type: 'EXPENSE' as const,
        amount: 1_000n,
        currency: 'GHS',
        transactionDate: new Date(),
        idempotencyKey: 'client-op-1',
      };
      await tx.transaction.create({ data });
      await expect(tx.transaction.create({ data })).rejects.toThrow();
    }));

  it('links a reversal to the original transaction', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const original = await createTransaction(tx, user.id);
      const reversal = await createTransaction(tx, user.id, {
        accountId: original.accountId,
      });
      await tx.transaction.update({
        where: { id: original.id },
        data: { reversedById: reversal.id, status: 'REVERSED' },
      });
      const found = await tx.transaction.findUniqueOrThrow({
        where: { id: reversal.id },
        include: { reversalOf: true },
      });
      expect(found.reversalOf?.id).toBe(original.id);
    }));
});

describe('TransactionCategory', () => {
  it('distinguishes system-provided from custom categories per user', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      await tx.transactionCategory.createMany({
        data: [
          { userId: user.id, name: 'Food', type: 'EXPENSE', isDefault: true },
          { userId: user.id, name: 'Gym', type: 'EXPENSE' },
        ],
      });
      const custom = await tx.transactionCategory.findMany({
        where: { userId: user.id, isDefault: false },
      });
      expect(custom.map((c) => c.name)).toEqual(['Gym']);
    }));

  it('lets different users have categories with the same name', () =>
    withRollback(prisma, async (tx) => {
      const a = await createUser(tx);
      const b = await createUser(tx);
      const data = { name: 'Transport', type: 'EXPENSE' as const };
      await tx.transactionCategory.create({ data: { ...data, userId: a.id } });
      await tx.transactionCategory.create({ data: { ...data, userId: b.id } });
      await expect(
        tx.transactionCategory.create({ data: { ...data, userId: a.id } }),
      ).rejects.toThrow();
    }));

  it('is linked from transactions', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const category = await tx.transactionCategory.create({
        data: { userId: user.id, name: 'Food', type: 'EXPENSE' },
      });
      const transaction = await createTransaction(tx, user.id);
      await tx.transaction.update({
        where: { id: transaction.id },
        data: { categoryId: category.id },
      });
      const found = await tx.transactionCategory.findUniqueOrThrow({
        where: { id: category.id },
        include: { transactions: true },
      });
      expect(found.transactions.map((t) => t.id)).toEqual([transaction.id]);
    }));

  it('requires a distinct destination for transfers, and only for transfers', async () => {
    const attempt = (
      type: 'TRANSFER' | 'EXPENSE',
      destination: 'none' | 'same' | 'other',
    ) =>
      withRollback(prisma, async (tx) => {
        const user = await createUser(tx);
        const account = await createAccount(tx, user.id);
        const other = await createAccount(tx, user.id);
        await tx.transaction.create({
          data: {
            userId: user.id,
            accountId: account.id,
            destinationAccountId:
              destination === 'none'
                ? null
                : destination === 'same'
                  ? account.id
                  : other.id,
            type,
            amount: 1n,
            currency: 'GHS',
            transactionDate: new Date(),
          },
        });
      });
    await expect(attempt('TRANSFER', 'none')).rejects.toThrow(
      /transfer_destination_check/,
    );
    await expect(attempt('TRANSFER', 'same')).rejects.toThrow(
      /distinct_accounts_check/,
    );
    await expect(attempt('EXPENSE', 'other')).rejects.toThrow(
      /transfer_destination_check/,
    );
    await expect(attempt('TRANSFER', 'other')).resolves.toBeUndefined();
  });
});
