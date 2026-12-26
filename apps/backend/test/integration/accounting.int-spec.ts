import {
  createAccount,
  createJournalEntry,
  createLedgerAccount,
  createTestClient,
  createUser,
  withRollback,
  type Tx,
} from './db-helpers.js';

const prisma = createTestClient();
afterAll(() => prisma.$disconnect());

describe('LedgerAccount', () => {
  it('has an account type and normal balance', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const salary = await tx.ledgerAccount.create({
        data: {
          userId: user.id,
          code: '4000',
          name: 'Salary Income',
          accountType: 'INCOME',
          normalBalance: 'CREDIT',
          currency: 'GHS',
          isSystem: true,
        },
      });
      expect(salary).toMatchObject({
        accountType: 'INCOME',
        normalBalance: 'CREDIT',
        financialAccountId: null,
      });
    }));

  it('can be linked to a financial account', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const momo = await createAccount(tx, user.id, { name: 'MoMo' });
      await tx.ledgerAccount.create({
        data: {
          userId: user.id,
          code: '1020',
          name: 'Mobile Money',
          accountType: 'ASSET',
          normalBalance: 'DEBIT',
          currency: 'GHS',
          financialAccountId: momo.id,
        },
      });
      const found = await tx.account.findUniqueOrThrow({
        where: { id: momo.id },
        include: { ledgerAccount: true },
      });
      expect(found.ledgerAccount?.code).toBe('1020');
    }));

  it('allows at most one ledger account per financial account', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const cash = await createAccount(tx, user.id);
      const base = {
        userId: user.id,
        accountType: 'ASSET' as const,
        normalBalance: 'DEBIT' as const,
        currency: 'GHS',
        financialAccountId: cash.id,
      };
      await tx.ledgerAccount.create({
        data: { ...base, code: '1000', name: 'Cash' },
      });
      await expect(
        tx.ledgerAccount.create({
          data: { ...base, code: '1001', name: 'Cash 2' },
        }),
      ).rejects.toThrow();
    }));

  it('keeps account codes unique per user', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const other = await createUser(tx);
      const data = {
        code: '5000',
        name: 'Housing',
        accountType: 'EXPENSE' as const,
        normalBalance: 'DEBIT' as const,
        currency: 'GHS',
      };
      await tx.ledgerAccount.create({ data: { ...data, userId: user.id } });
      await tx.ledgerAccount.create({ data: { ...data, userId: other.id } });
      await expect(
        tx.ledgerAccount.create({ data: { ...data, userId: user.id } }),
      ).rejects.toThrow();
    }));
});

describe('JournalEntry', () => {
  it('has a unique id, date, status and description', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const a = await createJournalEntry(tx, user.id);
      const b = await createJournalEntry(tx, user.id);
      expect(a.id).not.toBe(b.id);
      expect(a).toMatchObject({
        status: 'DRAFT',
        description: 'Lunch',
        entryDate: new Date('2026-12-20T12:30:00Z'),
        postedAt: null,
      });
    }));

  it('links a reversing entry to the entry it reverses', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const original = await createJournalEntry(tx, user.id, {
        status: 'POSTED',
      });
      const reversal = await createJournalEntry(tx, user.id, {
        reversalOfId: original.id,
      });
      const found = await tx.journalEntry.findUniqueOrThrow({
        where: { id: original.id },
        include: { reversedBy: true },
      });
      expect(found.reversedBy?.id).toBe(reversal.id);
    }));

  it('allows an entry to be reversed only once', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const original = await createJournalEntry(tx, user.id);
      await createJournalEntry(tx, user.id, { reversalOfId: original.id });
      await expect(
        createJournalEntry(tx, user.id, { reversalOfId: original.id }),
      ).rejects.toThrow();
    }));

  it('posts at most one journal entry per transaction', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const entry = await createJournalEntry(tx, user.id);
      await expect(
        tx.journalEntry.create({
          data: {
            userId: user.id,
            transactionId: entry.transactionId,
            currency: 'GHS',
            entryDate: new Date(),
          },
        }),
      ).rejects.toThrow();
    }));
});

describe('JournalLine', () => {
  async function setupEntry(tx: Tx) {
    const user = await createUser(tx);
    const cash = await createLedgerAccount(tx, user.id, { code: '1000' });
    const food = await createLedgerAccount(tx, user.id, { code: '5200' });
    const entry = await createJournalEntry(tx, user.id);
    return { cash, food, entry };
  }

  it('records balanced debit and credit lines in minor units', () =>
    withRollback(prisma, async (tx) => {
      const { cash, food, entry } = await setupEntry(tx);
      await tx.journalLine.createMany({
        data: [
          {
            journalEntryId: entry.id,
            ledgerAccountId: food.id,
            debitAmount: 2_550n,
            currency: 'GHS',
          },
          {
            journalEntryId: entry.id,
            ledgerAccountId: cash.id,
            creditAmount: 2_550n,
            currency: 'GHS',
          },
        ],
      });
      const lines = await tx.journalLine.findMany({
        where: { journalEntryId: entry.id },
        include: { ledgerAccount: true },
      });
      expect(lines).toHaveLength(2);
      const debit = lines.find((l) => l.ledgerAccount.code === '5200');
      expect(debit).toMatchObject({ debitAmount: 2_550n, creditAmount: 0n });
    }));

  it.each([
    ['both sides set', 100n, 100n],
    ['neither side set', 0n, 0n],
    ['a negative debit', -100n, 0n],
    ['a negative credit', 0n, -100n],
  ])('rejects a line with %s', (_label, debitAmount, creditAmount) =>
    withRollback(prisma, async (tx) => {
      const { cash, entry } = await setupEntry(tx);
      await expect(
        tx.journalLine.create({
          data: {
            journalEntryId: entry.id,
            ledgerAccountId: cash.id,
            debitAmount,
            creditAmount,
            currency: 'GHS',
          },
        }),
      ).rejects.toThrow();
    }),
  );
});
