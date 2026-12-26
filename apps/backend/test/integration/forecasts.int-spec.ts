import request from 'supertest';
import { deserializeAssumptions } from '../../src/modules/forecasting/domain/forecast-assumptions.js';
import {
  calculateForecast,
  forecastInputFromSnapshot,
} from '../../src/modules/forecasting/domain/forecast-engine.js';
import { ForecastService } from '../../src/modules/forecasting/forecast.service.js';
import { createApiApp } from './api-app.js';

let ctx: Awaited<ReturnType<typeof createApiApp>>;
let forecasts: ForecastService;
beforeAll(async () => {
  ctx = await createApiApp();
  forecasts = ctx.app.get(ForecastService);
});
afterAll(() => ctx.close());

const http = () => request(ctx.app.getHttpServer());
type User = Awaited<ReturnType<typeof ctx.newUser>>;
const as = (u: User, r: request.Test) =>
  r.set('Authorization', `Bearer ${u.token}`);
const DAY = 86_400_000;
const midnight = () => new Date(Math.floor(Date.now() / DAY) * DAY);
const dayDate = (offset: number) =>
  new Date(midnight().getTime() + offset * DAY);
const day = (offset: number) => dayDate(offset).toISOString().slice(0, 10);

/** Bank 250000; rent 100000 on day 3; salary 150000 (HIGH) on day 10; LOW freelance 50000 on day 5. */
async function household() {
  const me = await ctx.newUser();
  await as(me, http().post('/api/v1/users/me')).send({}).expect(201);
  const post = (path: string, body: object) =>
    as(me, http().post(path))
      .send(body)
      .then((r) => {
        if (r.status !== 201 && r.status !== 200) {
          throw new Error(`${path}: ${r.status} ${JSON.stringify(r.body)}`);
        }
        return r.body.data;
      });
  await post('/api/v1/accounts', {
    name: 'Bank',
    accountType: 'BANK',
    currency: 'GHS',
    openingBalance: '250000',
  });
  await post('/api/v1/commitments', {
    name: 'Rent',
    amount: '100000',
    currency: 'GHS',
    frequency: 'ONE_TIME',
    nextDueDate: day(3),
  });
  await post('/api/v1/expected-income', {
    amount: '150000',
    currency: 'GHS',
    expectedDate: day(10),
    confidence: 'HIGH',
  });
  await post('/api/v1/expected-income', {
    amount: '50000',
    currency: 'GHS',
    expectedDate: day(5),
    confidence: 'LOW',
  });
  return { me, post };
}

describe('Forecast persistence (Task 5.3.9)', () => {
  it('stores the result with its snapshot, assumptions and engine version', async () => {
    const { me } = await household();
    const f = await forecasts.generate(me.id, { horizonDays: 30 });
    expect(f).toMatchObject({
      userId: me.id,
      version: 1,
      engineVersion: 'cash-flow/1.0.0',
      currency: 'GHS',
      horizonDays: 30,
      status: 'COMPLETED',
      startingBalance: 250000n,
      lowestProjectedBalance: 150000n,
      shortfallRisk: false,
      riskDate: null,
      assumptions: {
        includeExpectedIncome: true,
        includePlannedExpenses: true,
        minimumIncomeConfidence: 'HIGH',
        incomeDelayDays: 0,
        safetyBuffer: '0',
        shortfallRule: 'BELOW_SAFETY_BUFFER',
      },
    });
    expect(f.calculatedAt).toBeInstanceOf(Date);
    expect(f.points).toHaveLength(30);
    expect(f.points[0].pointDate).toEqual(dayDate(0));
    expect(
      f.points
        .filter((p) => p.projectedInflow > 0n || p.projectedOutflow > 0n)
        .map((p) => [
          p.pointDate.toISOString().slice(0, 10),
          p.projectedInflow,
          p.projectedOutflow,
          p.projectedBalance,
        ]),
    ).toEqual([
      [day(3), 0n, 100000n, 150000n],
      [day(10), 150000n, 0n, 300000n], // the LOW-confidence 50000 is left out
    ]);
  });

  it('is reproducible from the stored snapshot and assumptions', async () => {
    const { me } = await household();
    const f = await forecasts.generate(me.id, {
      horizonDays: 14,
      minimumIncomeConfidence: 'LOW',
    });
    const snapshot = await ctx.prisma.financialSnapshot.findUniqueOrThrow({
      where: { id: f.snapshotId },
      include: { accounts: true, events: true },
    });
    const again = calculateForecast(
      forecastInputFromSnapshot(snapshot, f.points[0].pointDate, 14),
      deserializeAssumptions(f.assumptions as never),
    );
    expect(
      again.points.map((p) => [
        p.date,
        p.projectedInflow,
        p.projectedOutflow,
        p.projectedBalance,
      ]),
    ).toEqual(
      f.points.map((p) => [
        p.pointDate,
        p.projectedInflow,
        p.projectedOutflow,
        p.projectedBalance,
      ]),
    );
    expect(again.lowestProjectedBalance).toBe(f.lowestProjectedBalance);
  });

  it('flags a dip below the safety buffer and stores the risk date', async () => {
    const { me } = await household();
    await ctx.prisma.userPreference.update({
      where: { userId: me.id },
      data: { safetyBuffer: 200000n },
    });
    const f = await forecasts.generate(me.id, {});
    expect(f).toMatchObject({
      shortfallRisk: true,
      lowestProjectedBalance: 150000n,
    });
    expect(f.riskDate).toEqual(dayDate(3));
  });

  it('numbers each user’s forecasts 1, 2, 3 even when generated concurrently', async () => {
    const { me } = await household();
    const all = await Promise.all(
      [1, 2, 3].map(() => forecasts.generate(me.id, { horizonDays: 7 })),
    );
    expect(all.map((f) => f.version).sort((a, b) => a - b)).toEqual([1, 2, 3]);
  });
});
