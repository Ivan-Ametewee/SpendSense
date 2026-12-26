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

describe('Debt', () => {
  it.each(['MONEY_OWED', 'MONEY_LENT'] as const)(
    'records %s with an outstanding principal',
    (type) =>
      withRollback(prisma, async (tx) => {
        const user = await createUser(tx);
        const debt = await tx.debt.create({
          data: {
            userId: user.id,
            name: type === 'MONEY_OWED' ? 'Loan from Kofi' : 'Lent to Ama',
            type,
            principalAmount: 200_000n,
            outstandingAmount: 150_000n,
            currency: 'GHS',
            interestRate: '12.5',
          },
        });
        expect(debt).toMatchObject({
          type,
          status: 'ACTIVE',
          principalAmount: 200_000n,
          outstandingAmount: 150_000n,
        });
        expect(debt.interestRate?.toString()).toBe('12.5');
      }),
  );

  it('records payments against the debt', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const debt = await tx.debt.create({
        data: {
          userId: user.id,
          name: 'Phone',
          type: 'MONEY_OWED',
          principalAmount: 100_000n,
          outstandingAmount: 100_000n,
          currency: 'GHS',
          dueDate: new Date('2027-03-01'),
        },
      });
      const payment = await createTransaction(tx, user.id, {
        amount: 25_000n,
      });
      await tx.debtPayment.create({
        data: {
          debtId: debt.id,
          amount: 25_000n,
          currency: 'GHS',
          transactionId: payment.id,
          paymentDate: new Date(),
        },
      });
      const found = await tx.debt.findUniqueOrThrow({
        where: { id: debt.id },
        include: { payments: true },
      });
      expect(found.payments.map((p) => p.amount)).toEqual([25_000n]);
    }));

  it('rejects a negative outstanding amount', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      await expect(
        tx.debt.create({
          data: {
            userId: user.id,
            name: 'Bad',
            type: 'MONEY_OWED',
            principalAmount: 100n,
            outstandingAmount: -1n,
            currency: 'GHS',
          },
        }),
      ).rejects.toThrow();
    }));
});
