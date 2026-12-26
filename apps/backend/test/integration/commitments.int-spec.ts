import {
  createTestClient,
  createTransaction,
  createUser,
  withRollback,
  type Tx,
} from './db-helpers.js';

const prisma = createTestClient();
afterAll(() => prisma.$disconnect());

describe('FinancialCommitment', () => {
  it('supports recurring commitments with due date, amount and recurrence', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const rent = await tx.financialCommitment.create({
        data: {
          userId: user.id,
          name: 'Rent',
          amount: 150_000n,
          currency: 'GHS',
          frequency: 'MONTHLY',
          priority: 'CRITICAL',
          nextDueDate: new Date('2027-01-01'),
        },
      });
      expect(rent).toMatchObject({
        frequency: 'MONTHLY',
        priority: 'CRITICAL',
        status: 'ACTIVE',
        isMandatory: true,
        amount: 150_000n,
      });
      expect(rent.nextDueDate.toISOString()).toBe('2027-01-01T00:00:00.000Z');
    }));

  it('supports one-time commitments', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const fees = await tx.financialCommitment.create({
        data: {
          userId: user.id,
          name: 'School fees',
          amount: 300_000n,
          currency: 'GHS',
          frequency: 'ONE_TIME',
          isMandatory: false,
          nextDueDate: new Date('2027-01-15'),
        },
      });
      expect(fees.frequency).toBe('ONE_TIME');
      expect(await tx.transaction.count({ where: { userId: user.id } })).toBe(
        0,
      );
    }));

  it('rejects a non-positive amount', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      await expect(
        tx.financialCommitment.create({
          data: {
            userId: user.id,
            name: 'Bad',
            amount: -1n,
            currency: 'GHS',
            frequency: 'MONTHLY',
            nextDueDate: new Date('2027-01-01'),
          },
        }),
      ).rejects.toThrow();
    }));
});

describe('ScheduledEvent', () => {
  async function createRent(tx: Tx, userId: string) {
    return tx.financialCommitment.create({
      data: {
        userId,
        name: 'Rent',
        amount: 150_000n,
        currency: 'GHS',
        frequency: 'MONTHLY',
        nextDueDate: new Date('2027-01-01'),
      },
    });
  }

  it('represents a future expense from a commitment', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const rent = await createRent(tx, user.id);
      await tx.scheduledEvent.create({
        data: {
          userId: user.id,
          type: 'EXPENSE',
          commitmentId: rent.id,
          amount: rent.amount,
          currency: 'GHS',
          dueDate: new Date('2027-01-01'),
        },
      });
      const found = await tx.financialCommitment.findUniqueOrThrow({
        where: { id: rent.id },
        include: { events: true },
      });
      expect(found.events[0]).toMatchObject({
        type: 'EXPENSE',
        status: 'EXPECTED',
      });
    }));

  it('represents future income from expected income', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const expected = await tx.expectedIncome.create({
        data: {
          userId: user.id,
          amount: 450_000n,
          currency: 'GHS',
          expectedDate: new Date('2026-12-31'),
        },
      });
      const event = await tx.scheduledEvent.create({
        data: {
          userId: user.id,
          type: 'INCOME',
          expectedIncomeId: expected.id,
          amount: expected.amount,
          currency: 'GHS',
          dueDate: expected.expectedDate,
        },
        include: { expectedIncome: true },
      });
      expect(event.expectedIncome?.id).toBe(expected.id);
    }));

  it('is reconciled with the actual transaction', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const rent = await createRent(tx, user.id);
      const payment = await createTransaction(tx, user.id, {
        amount: 150_000n,
      });
      const event = await tx.scheduledEvent.create({
        data: {
          userId: user.id,
          type: 'EXPENSE',
          commitmentId: rent.id,
          amount: 150_000n,
          currency: 'GHS',
          dueDate: new Date('2027-01-01'),
          status: 'PAID',
          actualTransactionId: payment.id,
        },
      });
      const found = await tx.transaction.findUniqueOrThrow({
        where: { id: payment.id },
        include: { settledEvent: true },
      });
      expect(found.settledEvent?.id).toBe(event.id);
    }));

  it('does not allow duplicate occurrences of a commitment', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const rent = await createRent(tx, user.id);
      const data = {
        userId: user.id,
        type: 'EXPENSE' as const,
        commitmentId: rent.id,
        amount: 150_000n,
        currency: 'GHS',
        dueDate: new Date('2027-01-01'),
      };
      await tx.scheduledEvent.create({ data });
      await expect(tx.scheduledEvent.create({ data })).rejects.toThrow();
    }));

  it.each(['TRANSFER', 'ADJUSTMENT'] as const)('rejects %s events', (type) =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      await expect(
        tx.scheduledEvent.create({
          data: {
            userId: user.id,
            type,
            amount: 100n,
            currency: 'GHS',
            dueDate: new Date('2027-01-01'),
          },
        }),
      ).rejects.toThrow();
    }),
  );
});
