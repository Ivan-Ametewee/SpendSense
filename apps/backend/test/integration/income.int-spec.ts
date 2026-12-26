import {
  createTestClient,
  createUser,
  withRollback,
  type Tx,
} from './db-helpers.js';

const prisma = createTestClient();
afterAll(() => prisma.$disconnect());

async function createSalary(tx: Tx, userId: string) {
  return tx.incomeSource.create({
    data: {
      userId,
      name: 'Salary',
      frequency: 'MONTHLY',
      expectedAmount: 450_000n,
      currency: 'GHS',
    },
  });
}

describe('ExpectedIncome', () => {
  it('stores expected date and amount, separate from transactions', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const salary = await createSalary(tx, user.id);
      const expected = await tx.expectedIncome.create({
        data: {
          userId: user.id,
          incomeSourceId: salary.id,
          amount: 450_000n,
          currency: 'GHS',
          expectedDate: new Date('2026-12-31'),
        },
      });
      expect(expected).toMatchObject({
        amount: 450_000n,
        status: 'EXPECTED',
        confidence: 'MEDIUM',
        receivedAt: null,
      });
      // Date-only column: no time component survives the round trip.
      expect(expected.expectedDate.toISOString()).toBe(
        '2026-12-31T00:00:00.000Z',
      );
      expect(await tx.transaction.count({ where: { userId: user.id } })).toBe(
        0,
      );
    }));

  it('can exist without an income source (one-off payment)', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const gift = await tx.expectedIncome.create({
        data: {
          userId: user.id,
          amount: 20_000n,
          currency: 'GHS',
          expectedDate: new Date('2027-01-05'),
          confidence: 'LOW',
        },
      });
      expect(gift.incomeSourceId).toBeNull();
    }));

  it('is listed under its income source', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const salary = await createSalary(tx, user.id);
      await tx.expectedIncome.createMany({
        data: ['2026-12-31', '2027-01-31'].map((d) => ({
          userId: user.id,
          incomeSourceId: salary.id,
          amount: 450_000n,
          currency: 'GHS',
          expectedDate: new Date(d),
        })),
      });
      const found = await tx.incomeSource.findUniqueOrThrow({
        where: { id: salary.id },
        include: { expectedIncome: { orderBy: { expectedDate: 'asc' } } },
      });
      expect(found.expectedIncome).toHaveLength(2);
    }));

  it('rejects a non-positive amount', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      await expect(
        tx.expectedIncome.create({
          data: {
            userId: user.id,
            amount: 0n,
            currency: 'GHS',
            expectedDate: new Date('2027-01-05'),
          },
        }),
      ).rejects.toThrow();
    }));
});
