import { createTestClient, createUser, withRollback } from './db-helpers.js';

const prisma = createTestClient();
afterAll(() => prisma.$disconnect());

describe('Scenario', () => {
  it('saves a hypothetical scenario with events and results', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const scenario = await tx.scenario.create({
        data: {
          userId: user.id,
          name: 'Buy a laptop in January',
          snapshotId: crypto.randomUUID(),
          currency: 'GHS',
          isSaved: true,
          events: {
            create: [
              {
                type: 'ONE_TIME_EXPENSE',
                amount: 800_000n,
                currency: 'GHS',
                eventDate: new Date('2027-01-10'),
              },
              { type: 'INCOME_DELAY', delayDays: 7 },
            ],
          },
          results: {
            create: {
              baselineMinimumBalance: 300_000n,
              scenarioMinimumBalance: -500_000n,
              difference: -800_000n,
              safetyBufferBreached: true,
              resultData: { assumptions: { horizonDays: 90 } },
            },
          },
        },
        include: { events: true, results: true },
      });
      expect(scenario.events).toHaveLength(2);
      expect(scenario.results[0]?.scenarioMinimumBalance).toBe(-500_000n);
    }));

  it('is separate from actual transactions and journal entries', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      await tx.scenario.create({
        data: {
          userId: user.id,
          name: 'What if rent rises',
          snapshotId: crypto.randomUUID(),
          currency: 'GHS',
          events: {
            create: { type: 'EXPENSE_CHANGE', amount: 20_000n },
          },
        },
      });
      expect(await tx.transaction.count({ where: { userId: user.id } })).toBe(
        0,
      );
      expect(await tx.journalEntry.count({ where: { userId: user.id } })).toBe(
        0,
      );
    }));

  it('deletes its events and results with it', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const scenario = await tx.scenario.create({
        data: {
          userId: user.id,
          name: 'Temp',
          snapshotId: crypto.randomUUID(),
          currency: 'GHS',
          events: { create: { type: 'ONE_TIME_INCOME', amount: 1n } },
        },
      });
      await tx.scenario.delete({ where: { id: scenario.id } });
      expect(
        await tx.scenarioEvent.count({ where: { scenarioId: scenario.id } }),
      ).toBe(0);
    }));
});
