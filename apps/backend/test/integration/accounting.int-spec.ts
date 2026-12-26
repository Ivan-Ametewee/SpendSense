import {
  createAccount,
  createTestClient,
  createUser,
  withRollback,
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
