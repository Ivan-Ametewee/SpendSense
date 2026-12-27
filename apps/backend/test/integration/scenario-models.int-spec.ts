import {
  createAccount,
  createSnapshot,
  createTestClient,
  createUser,
  withRollback,
} from './db-helpers.js';

const prisma = createTestClient();
afterAll(() => prisma.$disconnect());

describe('Scenario', () => {
  it('saves a hypothetical scenario with events and results', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const snapshot = await createSnapshot(tx, user.id);
      const scenario = await tx.scenario.create({
        data: {
          userId: user.id,
          name: 'Buy a laptop in January',
          snapshotId: snapshot.id,
          currency: 'GHS',
          isSaved: true,
          events: {
            create: [
              {
                position: 0,
                type: 'ONE_TIME_EXPENSE',
                amount: 800_000n,
                currency: 'GHS',
                eventDate: new Date('2027-01-10'),
              },
              { position: 1, type: 'INCOME_DELAY', delayDays: 7 },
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
      const snapshot = await createSnapshot(tx, user.id);
      await tx.scenario.create({
        data: {
          userId: user.id,
          name: 'What if rent rises',
          snapshotId: snapshot.id,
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
      const snapshot = await createSnapshot(tx, user.id);
      const scenario = await tx.scenario.create({
        data: {
          userId: user.id,
          name: 'Temp',
          snapshotId: snapshot.id,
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

describe('FinancialSnapshot', () => {
  it('preserves balances and events with timestamp and calculation version', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const account = await createAccount(tx, user.id);
      const snapshot = await createSnapshot(tx, user.id);
      await tx.snapshotAccount.create({
        data: {
          snapshotId: snapshot.id,
          accountId: account.id,
          balance: 400_000n,
          currency: 'GHS',
        },
      });
      await tx.snapshotEvent.create({
        data: {
          snapshotId: snapshot.id,
          eventType: 'EXPECTED_INCOME',
          amount: 450_000n,
          currency: 'GHS',
          eventDate: new Date('2026-12-31'),
          status: 'EXPECTED',
          confidence: 'HIGH',
        },
      });
      const found = await tx.financialSnapshot.findUniqueOrThrow({
        where: { id: snapshot.id },
        include: { accounts: true, events: true },
      });
      expect(found.createdAt).toBeInstanceOf(Date);
      expect(found.calculationVersion).toBe('snapshot-1.0.0');
      expect(found.accounts[0]?.balance).toBe(400_000n);
      expect(found.events[0]?.eventType).toBe('EXPECTED_INCOME');
    }));

  it('records each account at most once per snapshot', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const account = await createAccount(tx, user.id);
      const snapshot = await createSnapshot(tx, user.id);
      const data = {
        snapshotId: snapshot.id,
        accountId: account.id,
        balance: 1n,
        currency: 'GHS',
      };
      await tx.snapshotAccount.create({ data });
      await expect(tx.snapshotAccount.create({ data })).rejects.toThrow();
    }));

  it('must exist for a scenario to reference it', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      await expect(
        tx.scenario.create({
          data: {
            userId: user.id,
            name: 'Orphan',
            snapshotId: crypto.randomUUID(),
            currency: 'GHS',
          },
        }),
      ).rejects.toThrow();
    }));
});
