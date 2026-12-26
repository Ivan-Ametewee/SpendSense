import {
  createSnapshot,
  createTestClient,
  createUser,
  withRollback,
  type Tx,
} from './db-helpers.js';

const prisma = createTestClient();
afterAll(() => prisma.$disconnect());

async function createForecast(tx: Tx, horizonDays = 90) {
  const user = await createUser(tx);
  const snapshot = await createSnapshot(tx, user.id);
  return tx.forecast.create({
    data: {
      userId: user.id,
      snapshotId: snapshot.id,
      engineVersion: 'forecast-engine-1.0.0',
      currency: 'GHS',
      horizonDays,
      startingBalance: 400_000n,
      lowestProjectedBalance: -25_000n,
      shortfallRisk: true,
      status: 'COMPLETED',
      calculatedAt: new Date('2026-12-26T06:00:00Z'),
    },
  });
}

describe('Forecast', () => {
  it('records horizon, generation date and engine version', () =>
    withRollback(prisma, async (tx) => {
      const forecast = await createForecast(tx);
      expect(forecast).toMatchObject({
        horizonDays: 90,
        engineVersion: 'forecast-engine-1.0.0',
        calculatedAt: new Date('2026-12-26T06:00:00Z'),
        version: 1,
        lowestProjectedBalance: -25_000n,
      });
      expect(forecast.createdAt).toBeInstanceOf(Date);
    }));

  it('rejects a non-positive horizon', () =>
    withRollback(prisma, async (tx) => {
      await expect(createForecast(tx, 0)).rejects.toThrow();
    }));
});
