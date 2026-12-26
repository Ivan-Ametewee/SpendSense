import {
  createTestClient,
  createTransaction,
  createUser,
  withRollback,
} from './db-helpers.js';

const prisma = createTestClient();
afterAll(() => prisma.$disconnect());

describe('SavingsGoal', () => {
  it('has a target amount and target date', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const goal = await tx.savingsGoal.create({
        data: {
          userId: user.id,
          name: 'Emergency fund',
          targetAmount: 1_000_000n,
          currency: 'GHS',
          targetDate: new Date('2027-06-30'),
        },
      });
      expect(goal).toMatchObject({
        targetAmount: 1_000_000n,
        status: 'ACTIVE',
      });
      expect(goal.targetDate?.toISOString()).toBe('2027-06-30T00:00:00.000Z');
    }));

  it('records contributions linked to a transaction', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const goal = await tx.savingsGoal.create({
        data: {
          userId: user.id,
          name: 'Laptop',
          targetAmount: 800_000n,
          currency: 'GHS',
        },
      });
      const transfer = await createTransaction(tx, user.id, {
        amount: 50_000n,
      });
      await tx.savingsContribution.create({
        data: {
          savingsGoalId: goal.id,
          amount: 50_000n,
          currency: 'GHS',
          transactionId: transfer.id,
          contributedAt: new Date(),
        },
      });
      const found = await tx.savingsGoal.findUniqueOrThrow({
        where: { id: goal.id },
        include: { contributions: true },
      });
      expect(found.contributions[0]?.transactionId).toBe(transfer.id);
    }));

  it('rejects a non-positive target amount', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      await expect(
        tx.savingsGoal.create({
          data: {
            userId: user.id,
            name: 'Nothing',
            targetAmount: 0n,
            currency: 'GHS',
          },
        }),
      ).rejects.toThrow();
    }));
});
