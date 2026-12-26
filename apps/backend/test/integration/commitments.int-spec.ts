import { createTestClient, createUser, withRollback } from './db-helpers.js';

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
