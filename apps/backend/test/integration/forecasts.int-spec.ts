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

describe('ForecastPoint', () => {
  it('stores dated projected balances with inflows and outflows', () =>
    withRollback(prisma, async (tx) => {
      const forecast = await createForecast(tx);
      await tx.forecastPoint.createMany({
        data: [
          {
            forecastId: forecast.id,
            pointDate: new Date('2026-12-27'),
            projectedBalance: 400_000n,
          },
          {
            forecastId: forecast.id,
            pointDate: new Date('2026-12-28'),
            projectedBalance: -25_000n,
            projectedOutflow: 425_000n,
            confidence: 'MEDIUM',
          },
        ],
      });
      const found = await tx.forecast.findUniqueOrThrow({
        where: { id: forecast.id },
        include: { points: { orderBy: { pointDate: 'asc' } } },
      });
      expect(found.points.map((p) => p.projectedBalance)).toEqual([
        400_000n,
        -25_000n,
      ]);
      expect(found.points[1]?.projectedOutflow).toBe(425_000n);
    }));

  it('has one point per date per forecast', () =>
    withRollback(prisma, async (tx) => {
      const forecast = await createForecast(tx);
      const data = {
        forecastId: forecast.id,
        pointDate: new Date('2026-12-27'),
        projectedBalance: 1n,
      };
      await tx.forecastPoint.create({ data });
      await expect(tx.forecastPoint.create({ data })).rejects.toThrow();
    }));

  it('rejects a negative inflow', () =>
    withRollback(prisma, async (tx) => {
      const forecast = await createForecast(tx);
      await expect(
        tx.forecastPoint.create({
          data: {
            forecastId: forecast.id,
            pointDate: new Date('2026-12-27'),
            projectedBalance: 1n,
            projectedInflow: -1n,
          },
        }),
      ).rejects.toThrow();
    }));
});
