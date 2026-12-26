import { Prisma } from '../../src/generated/prisma/client.js';
import { createTestClient, createUser, withRollback } from './db-helpers.js';

const prisma = createTestClient();
afterAll(() => prisma.$disconnect());

describe('Account', () => {
  it('belongs to a user and has a name, type and currency', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const account = await tx.account.create({
        data: {
          userId: user.id,
          name: 'MTN MoMo',
          accountType: 'MOBILE_MONEY',
          currency: 'GHS',
          openingBalance: 125_050n,
        },
      });
      expect(account).toMatchObject({
        name: 'MTN MoMo',
        accountType: 'MOBILE_MONEY',
        currency: 'GHS',
        openingBalance: 125_050n,
        isActive: true,
      });
      const owned = await tx.user.findUniqueOrThrow({
        where: { id: user.id },
        include: { accounts: true },
      });
      expect(owned.accounts.map((a) => a.id)).toEqual([account.id]);
    }));

  it('requires an existing user', () =>
    withRollback(prisma, async (tx) => {
      await expect(
        tx.account.create({
          data: {
            userId: crypto.randomUUID(),
            name: 'Cash',
            accountType: 'CASH',
            currency: 'GHS',
          },
        }),
      ).rejects.toThrow();
    }));

  it('rejects unknown account types', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      await expect(
        tx.account.create({
          data: {
            userId: user.id,
            name: 'Crypto',
            accountType: 'CRYPTO' as never,
            currency: 'GHS',
          },
        }),
      ).rejects.toThrow();
    }));

  it('has no independently editable current-balance column', () => {
    const fields = Object.keys(Prisma.AccountScalarFieldEnum);
    expect(fields).toContain('openingBalance');
    expect(fields.filter((f) => /balance/i.test(f))).toEqual([
      'openingBalance',
    ]);
  });
});
