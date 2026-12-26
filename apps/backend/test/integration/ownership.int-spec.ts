import { ConfigService } from '@nestjs/config';
import { AppException } from '../../src/common/exceptions/app.exception.js';
import {
  OwnershipService,
  type OwnedResource,
} from '../../src/common/ownership/ownership.service.js';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';

// Committed data (the service uses its own connection), cleaned up after.
const prisma = new PrismaService(new ConfigService(process.env));
const ownership = new OwnershipService(prisma);
const alice = crypto.randomUUID();
const bob = crypto.randomUUID();
const records: Partial<Record<OwnedResource, string>> = {};

beforeAll(async () => {
  await prisma.user.createMany({
    data: [alice, bob].map((id) => ({ id, email: `own-${id}@example.com` })),
  });
  const userId = alice;
  const currency = 'GHS';
  records.account = (
    await prisma.account.create({
      data: { userId, name: 'Cash', accountType: 'CASH', currency },
    })
  ).id;
  records.transactionCategory = (
    await prisma.transactionCategory.create({
      data: { userId, name: 'Food', type: 'EXPENSE' },
    })
  ).id;
  records.savingsGoal = (
    await prisma.savingsGoal.create({
      data: { userId, name: 'Fund', targetAmount: 100n, currency },
    })
  ).id;
  records.debt = (
    await prisma.debt.create({
      data: {
        userId,
        name: 'Loan',
        type: 'MONEY_OWED',
        principalAmount: 100n,
        outstandingAmount: 100n,
        currency,
      },
    })
  ).id;
  records.conversation = (
    await prisma.conversation.create({ data: { userId } })
  ).id;
});

afterAll(async () => {
  const where = { userId: { in: [alice, bob] } };
  await prisma.account.deleteMany({ where });
  await prisma.transactionCategory.deleteMany({ where });
  await prisma.savingsGoal.deleteMany({ where });
  await prisma.debt.deleteMany({ where });
  await prisma.conversation.deleteMany({ where });
  await prisma.user.deleteMany({ where: { id: { in: [alice, bob] } } });
  await prisma.$disconnect();
});

const cases = () => Object.entries(records) as [OwnedResource, string][];

describe('OwnershipService against the database', () => {
  it('lets the owner through for every seeded resource', async () => {
    for (const [resource, id] of cases()) {
      await expect(
        ownership.assertOwned(resource, id, alice),
      ).resolves.toBeUndefined();
    }
  });

  it("refuses another user's records with 404, as if they did not exist", async () => {
    for (const [resource, id] of cases()) {
      const error = await ownership
        .assertOwned(resource, id, bob)
        .catch((e: unknown) => e);
      expect(error, resource).toBeInstanceOf(AppException);
      expect((error as AppException).getStatus()).toBe(404);
    }
  });

  it('refuses guessed ids', async () => {
    await expect(
      ownership.assertOwned('account', crypto.randomUUID(), alice),
    ).rejects.toBeInstanceOf(AppException);
  });

  it('refuses a batch that mixes in a foreign record', async () => {
    const bobAccount = await prisma.account.create({
      data: { userId: bob, name: 'Bob', accountType: 'CASH', currency: 'GHS' },
    });
    await expect(
      ownership.assertAllOwned(
        'account',
        [records.account!, bobAccount.id],
        alice,
      ),
    ).rejects.toBeInstanceOf(AppException);
  });
});
