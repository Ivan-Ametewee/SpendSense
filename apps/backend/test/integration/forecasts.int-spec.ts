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

describe('Forecast endpoints (Task 5.3.10)', () => {
  it('POST /cash-flow/forecast returns the spec 16.1 shape', async () => {
    const { me } = await household();
    const res = await as(me, http().post('/api/v1/cash-flow/forecast'))
      .send({
        horizonDays: 30,
        currency: 'GHS',
        granularity: 'DAILY',
        includeExpectedIncome: true,
        includePlannedExpenses: true,
      })
      .expect(201);
    const data = res.body.data;
    expect(data).toMatchObject({
      forecastId: expect.any(String),
      snapshotId: expect.any(String),
      status: 'COMPLETED',
      currency: 'GHS',
      horizonDays: 30,
      startingBalance: '250000',
      lowestProjectedBalance: '150000',
      shortfallRisk: false,
      riskDate: null,
      version: 1,
      engineVersion: 'cash-flow/1.0.0',
      granularity: 'DAILY',
      calculatedAt: expect.any(String),
    });
    expect(data.points).toHaveLength(30);
    expect(data.points[3]).toEqual({
      date: day(3),
      projectedBalance: '150000',
      projectedInflow: '0',
      estimatedInflow: '0',
      projectedOutflow: '100000',
    });
    expect(data.basis).toEqual({
      startingBalance: 'ACTUAL',
      points: 'PROJECTED',
    });
    expect(data.points[10]).toMatchObject({
      projectedInflow: '150000',
      estimatedInflow: '150000',
    });
  });

  it('reads the latest, by id (any granularity) and the history', async () => {
    const { me } = await household();
    const first = (
      await as(me, http().post('/api/v1/cash-flow/forecast'))
        .send({ horizonDays: 7 })
        .expect(201)
    ).body.data;
    const second = (
      await as(me, http().post('/api/v1/cash-flow/forecast'))
        .send({ horizonDays: 30 })
        .expect(201)
    ).body.data;
    const latest = await as(
      me,
      http().get('/api/v1/cash-flow/forecast/latest'),
    ).expect(200);
    expect(latest.body.data.forecastId).toBe(second.forecastId);
    const latest7 = await as(
      me,
      http().get('/api/v1/cash-flow/forecast/latest?horizonDays=7'),
    ).expect(200);
    expect(latest7.body.data.forecastId).toBe(first.forecastId);
    const weekly = await as(
      me,
      http().get(
        `/api/v1/cash-flow/forecast/${second.forecastId}?granularity=WEEKLY`,
      ),
    ).expect(200);
    expect(weekly.body.data.granularity).toBe('WEEKLY');
    expect(weekly.body.data.points.length).toBeLessThanOrEqual(6);
    expect(weekly.body.data.points.at(-1).projectedBalance).toBe(
      second.points.at(-1).projectedBalance,
    );
    const history = await as(
      me,
      http().get('/api/v1/cash-flow/forecast/history?limit=20'),
    ).expect(200);
    expect(
      history.body.data.map((f: { version: number }) => f.version),
    ).toEqual([2, 1]);
    expect(history.body.data[0].points).toBeUndefined();
  });

  it('404s for no forecast yet and for another user’s forecast', async () => {
    const { me } = await household();
    await as(me, http().get('/api/v1/cash-flow/forecast/latest')).expect(404);
    const other = await household();
    const theirs = (
      await as(other.me, http().post('/api/v1/cash-flow/forecast'))
        .send({})
        .expect(201)
    ).body.data;
    await as(
      me,
      http().get(`/api/v1/cash-flow/forecast/${theirs.forecastId}`),
    ).expect(404);
    await as(me, http().get('/api/v1/cash-flow/forecast/not-a-uuid')).expect(
      404,
    );
  });

  it('validates requests', async () => {
    const { me } = await household();
    await as(me, http().post('/api/v1/cash-flow/forecast'))
      .send({ horizonDays: 45 })
      .expect(400);
    await as(
      me,
      http().get('/api/v1/cash-flow/forecast/history?limit=0'),
    ).expect(400);
    await as(
      me,
      http().get('/api/v1/cash-flow/forecast/latest?granularity=HOURLY'),
    ).expect(400);
    await http().post('/api/v1/cash-flow/forecast').send({}).expect(401);
  });
});

describe('Conservative income inclusion (Task 5.4.2)', () => {
  it('late and delayed income is not counted as cash by default', async () => {
    const { me, post } = await household();
    await post('/api/v1/expected-income', {
      amount: '70000',
      currency: 'GHS',
      expectedDate: day(-2), // late
      confidence: 'HIGH',
    });
    const delayed = await post('/api/v1/expected-income', {
      amount: '40000',
      currency: 'GHS',
      expectedDate: day(4),
      confidence: 'HIGH',
    });
    await as(me, http().patch(`/api/v1/expected-income/${delayed.id}`))
      .send({ status: 'DELAYED' })
      .expect(200);
    const f = await forecasts.generate(me.id, {});
    expect(f.points.reduce((n, p) => n + p.projectedInflow, 0n)).toBe(150000n); // salary only
    const lenient = await forecasts.generate(me.id, {
      minimumIncomeConfidence: 'LOW',
    });
    expect(lenient.points[0].projectedInflow).toBe(70000n); // late income on day 1
    expect(lenient.points.reduce((n, p) => n + p.projectedInflow, 0n)).toBe(
      310000n,
    );
  });
});

describe('Optional income exclusion (Task 5.4.3)', () => {
  it('leaves chosen income out and records it in the assumptions', async () => {
    const { me } = await household();
    const salary = (
      await as(me, http().get('/api/v1/expected-income')).expect(200)
    ).body.data.find((i: { amount: string }) => i.amount === '150000');
    const res = await as(me, http().post('/api/v1/cash-flow/forecast'))
      .send({ excludeIncomeIds: [salary.id] })
      .expect(201);
    expect(res.body.data.assumptions.excludedIncomeIds).toEqual([salary.id]);
    expect(
      res.body.data.points.every(
        (p: { projectedInflow: string }) => p.projectedInflow === '0',
      ),
    ).toBe(true);
    await as(me, http().post('/api/v1/cash-flow/forecast'))
      .send({ excludeIncomeIds: ['x'] })
      .expect(400);
  });
});

describe('Delayed income assumptions (Task 5.4.4)', () => {
  it('shifts income later and records the delay', async () => {
    const { me } = await household();
    const res = await as(me, http().post('/api/v1/cash-flow/forecast'))
      .send({ horizonDays: 30, incomeDelayDays: 5 })
      .expect(201);
    const data = res.body.data;
    expect(data.assumptions.incomeDelayDays).toBe(5);
    const inflows = data.points.filter(
      (p: { projectedInflow: string }) => p.projectedInflow !== '0',
    );
    expect(inflows).toEqual([
      expect.objectContaining({ date: day(15), projectedInflow: '150000' }),
    ]);
    const short = await as(me, http().post('/api/v1/cash-flow/forecast'))
      .send({ horizonDays: 14, incomeDelayDays: 5 })
      .expect(201);
    expect(
      short.body.data.points.every(
        (p: { projectedInflow: string }) => p.projectedInflow === '0',
      ),
    ).toBe(true);
    await as(me, http().post('/api/v1/cash-flow/forecast'))
      .send({ incomeDelayDays: -1 })
      .expect(400);
  });
});

describe('Forecast isolation (Task 5.6.5)', () => {
  it('users never see or use each other’s data or forecasts', async () => {
    const a = await household();
    const b = await household();
    const fa = (
      await as(a.me, http().post('/api/v1/cash-flow/forecast'))
        .send({})
        .expect(201)
    ).body.data;
    // b's data is identical but separate: b's forecast doesn't include a's money twice.
    const fb = (
      await as(b.me, http().post('/api/v1/cash-flow/forecast'))
        .send({})
        .expect(201)
    ).body.data;
    expect([fa.startingBalance, fb.startingBalance]).toEqual([
      '250000',
      '250000',
    ]);
    expect(fb.version).toBe(1);
    const historyB = (
      await as(b.me, http().get('/api/v1/cash-flow/forecast/history')).expect(
        200,
      )
    ).body.data;
    expect(historyB.map((f: { forecastId: string }) => f.forecastId)).toEqual([
      fb.forecastId,
    ]);
    await as(
      b.me,
      http().get(`/api/v1/cash-flow/forecast/${fa.forecastId}`),
    ).expect(404);
    const latestB = (
      await as(b.me, http().get('/api/v1/cash-flow/forecast/latest')).expect(
        200,
      )
    ).body.data;
    expect(latestB.forecastId).toBe(fb.forecastId);
  });

  it('a forecast in another currency uses none of the GHS records', async () => {
    const { me } = await household();
    const usd = (
      await as(me, http().post('/api/v1/cash-flow/forecast'))
        .send({ currency: 'USD' })
        .expect(201)
    ).body.data;
    expect(usd).toMatchObject({
      currency: 'USD',
      startingBalance: '0',
      lowestProjectedBalance: '0',
    });
    expect(
      usd.points.every(
        (p: { projectedInflow: string; projectedOutflow: string }) =>
          p.projectedInflow === '0' && p.projectedOutflow === '0',
      ),
    ).toBe(true);
    const snapshot = await ctx.prisma.financialSnapshot.findUniqueOrThrow({
      where: { id: usd.snapshotId },
      include: { accounts: true, events: true },
    });
    expect([snapshot.currency, snapshot.accounts, snapshot.events]).toEqual([
      'USD',
      [],
      [],
    ]);
  });
});
