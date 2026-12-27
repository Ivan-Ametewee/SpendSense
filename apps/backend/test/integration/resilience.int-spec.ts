import request from 'supertest';
import { ResilienceService } from '../../src/modules/resilience/resilience.service.js';
import { createApiApp } from './api-app.js';

let ctx: Awaited<ReturnType<typeof createApiApp>>;
beforeAll(async () => {
  ctx = await createApiApp();
});
afterAll(() => ctx.close());

const http = () => request(ctx.app.getHttpServer());
type User = Awaited<ReturnType<typeof ctx.newUser>>;
const as = (u: User, r: request.Test) =>
  r.set('Authorization', `Bearer ${u.token}`);
const DAY = 86_400_000;
const day = (offset: number) =>
  new Date(Math.floor(Date.now() / DAY) * DAY + offset * DAY)
    .toISOString()
    .slice(0, 10);

async function newUser() {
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
  return { me, post };
}

/**
 * MoMo 120000, savings 150000; rent 100000 on day 5, a 50000 loan due on
 * day 10, salary 300000 (HIGH) on day 25.
 */
async function household() {
  const u = await newUser();
  await u.post('/api/v1/accounts', {
    name: 'MoMo',
    accountType: 'MOBILE_MONEY',
    currency: 'GHS',
    openingBalance: '120000',
  });
  await u.post('/api/v1/accounts', {
    name: 'Savings',
    accountType: 'SAVINGS',
    currency: 'GHS',
    openingBalance: '150000',
  });
  await u.post('/api/v1/commitments', {
    name: 'Rent',
    amount: '100000',
    currency: 'GHS',
    frequency: 'ONE_TIME',
    nextDueDate: day(5),
  });
  await u.post('/api/v1/debts', {
    name: 'Loan from Ama',
    type: 'MONEY_OWED',
    principalAmount: '50000',
    currency: 'GHS',
    dueDate: day(10),
  });
  await u.post('/api/v1/expected-income', {
    amount: '300000',
    currency: 'GHS',
    expectedDate: day(25),
    confidence: 'HIGH',
  });
  return u;
}

const assess = (userId: string) =>
  ctx.app.get(ResilienceService).assess(userId);

describe('Resilience assessment persistence (Task 7.2.7)', () => {
  it('stores each indicator with its formula and the recommendations', async () => {
    const { me } = await household();
    const r = await assess(me.id);
    expect({
      emergency: r.emergencyFundCoverage?.toString(),
      obligation: r.obligationCoverage?.toString(),
      income: r.incomeReliability?.toString(),
      debt: r.debtPressure?.toString(),
      stability: r.cashFlowStability?.toString(),
    }).toEqual({
      emergency: '1',
      obligation: '0.8',
      income: '0',
      debt: '11.9',
      stability: '16.66',
    });
    const data = r.explanationData as {
      indicators: Record<string, { status: string; formula: string }>;
      availableLiquidFunds: string;
      recommendations: { indicator: string }[];
    };
    expect(
      Object.fromEntries(
        Object.entries(data.indicators).map(([k, v]) => [k, v.status]),
      ),
    ).toEqual({
      upcomingObligationCoverage: 'NOT_COVERED',
      emergencyFundCoverageMonths: 'MONTHS',
      incomeReliability: 'HIGH',
      debtPressure: 'LOW',
      cashFlowStability: 'AT_RISK',
    });
    expect(data.indicators.debtPressure.formula).toContain(
      'Debt repayments due in the next 30 days',
    );
    expect(data.availableLiquidFunds).toBe('-30000');
    expect(data.recommendations.map((x) => x.indicator)).toEqual([
      'upcomingObligationCoverage',
      'emergencyFundCoverageMonths',
      'cashFlowStability',
    ]);
  });

  it('marks indicators unavailable rather than inventing them', async () => {
    const { me } = await newUser();
    const r = await assess(me.id);
    expect([
      r.emergencyFundCoverage,
      r.obligationCoverage,
      r.incomeReliability,
      r.debtPressure,
      r.cashFlowStability,
    ]).toEqual([null, null, null, null, null]);
    const data = r.explanationData as {
      indicators: Record<string, { status: string; reason: string }>;
    };
    expect(
      Object.values(data.indicators).every(
        (i) => i.status === 'UNAVAILABLE' && i.reason,
      ),
    ).toBe(true);
  });

  it('keeps a history, newest first, per user', async () => {
    const { me } = await household();
    const first = await assess(me.id);
    const second = await assess(me.id);
    const other = await newUser();
    await assess(other.me.id);
    const history = await ctx.app.get(ResilienceService).history(me.id, 10);
    expect(history.map((h) => h.id)).toEqual([second.id, first.id]);
  });
});

describe('Resilience endpoint (Task 7.3.2)', () => {
  it('returns the spec 19.1 shape with details behind each indicator', async () => {
    const { me } = await household();
    const res = await as(me, http().get('/api/v1/resilience')).expect(200);
    expect(res.body.data).toMatchObject({
      resilienceId: expect.any(String),
      currency: 'GHS',
      indicators: {
        emergencyFundCoverageMonths: 1,
        upcomingObligationCoverage: 'NOT_COVERED',
        incomeReliability: 'HIGH',
        debtPressure: 'LOW',
        cashFlowStability: 'AT_RISK',
      },
      details: {
        debtPressure: {
          status: 'LOW',
          value: 11.9,
          formula: expect.any(String),
          reason: null,
        },
      },
      availableLiquidFunds: '-30000',
      recommendations: [
        {
          indicator: 'upcomingObligationCoverage',
          message: expect.any(String),
        },
        {
          indicator: 'emergencyFundCoverageMonths',
          message:
            'Building additional emergency savings could improve your financial preparedness.',
        },
        { indicator: 'cashFlowStability', message: expect.any(String) },
      ],
      calculatedAt: expect.any(String),
    });
  });

  it('history lists the user’s assessments, newest first', async () => {
    const { me } = await household();
    const a = (await as(me, http().get('/api/v1/resilience')).expect(200)).body
      .data;
    const b = (await as(me, http().get('/api/v1/resilience')).expect(200)).body
      .data;
    const history = (
      await as(me, http().get('/api/v1/resilience/history?limit=5')).expect(200)
    ).body.data;
    expect(
      history.map((h: { resilienceId: string }) => h.resilienceId),
    ).toEqual([b.resilienceId, a.resilienceId]);
    await as(me, http().get('/api/v1/resilience/history?limit=0')).expect(400);
  });
});

describe('Resilience acceptance (Task 7.3.4)', () => {
  const get = (me: User) =>
    as(me, http().get('/api/v1/resilience'))
      .expect(200)
      .then((r) => r.body.data);

  it('every indicator states its formula', async () => {
    const { me } = await household();
    const r = await get(me);
    for (const d of Object.values(r.details) as { formula: string }[]) {
      expect(d.formula.length).toBeGreaterThan(20);
    }
  });

  it('missing data is unavailable, never fabricated', async () => {
    const { me } = await newUser();
    const r = await get(me);
    expect(r.indicators).toEqual({
      emergencyFundCoverageMonths: null,
      upcomingObligationCoverage: 'UNAVAILABLE',
      incomeReliability: 'UNAVAILABLE',
      debtPressure: 'UNAVAILABLE',
      cashFlowStability: 'UNAVAILABLE',
    });
    expect(r.availableLiquidFunds).toBeNull();
    expect(r.recommendations).toEqual([]);
  });

  it('a steady household gets no recommendations', async () => {
    const u = await newUser();
    await u.post('/api/v1/accounts', {
      name: 'Bank',
      accountType: 'BANK',
      currency: 'GHS',
      openingBalance: '500000',
    });
    await u.post('/api/v1/accounts', {
      name: 'Savings',
      accountType: 'SAVINGS',
      currency: 'GHS',
      openingBalance: '400000',
    });
    await u.post('/api/v1/commitments', {
      name: 'Rent',
      amount: '100000',
      currency: 'GHS',
      frequency: 'ONE_TIME',
      nextDueDate: day(5),
    });
    await u.post('/api/v1/expected-income', {
      amount: '300000',
      currency: 'GHS',
      expectedDate: day(20),
      confidence: 'HIGH',
    });
    const r = await get(u.me);
    expect(r.indicators).toEqual({
      emergencyFundCoverageMonths: 4,
      upcomingObligationCoverage: 'COVERED',
      incomeReliability: 'HIGH',
      debtPressure: 'LOW',
      cashFlowStability: 'STABLE',
    });
    expect(r.recommendations).toEqual([]);
  });

  it('a low income is not penalised: the same position at a smaller scale reads the same', async () => {
    const make = async (scale: bigint) => {
      const u = await newUser();
      const m = (v: bigint) => String(v * scale);
      await u.post('/api/v1/accounts', {
        name: 'Cash',
        accountType: 'CASH',
        currency: 'GHS',
        openingBalance: m(500n),
      });
      await u.post('/api/v1/accounts', {
        name: 'Savings',
        accountType: 'SAVINGS',
        currency: 'GHS',
        openingBalance: m(200n),
      });
      await u.post('/api/v1/commitments', {
        name: 'Rent',
        amount: m(100n),
        currency: 'GHS',
        frequency: 'ONE_TIME',
        nextDueDate: day(5),
      });
      await u.post('/api/v1/expected-income', {
        amount: m(300n),
        currency: 'GHS',
        expectedDate: day(20),
        confidence: 'MEDIUM',
      });
      return (await get(u.me)).indicators;
    };
    expect(await make(10n)).toEqual(await make(1000n));
  });

  it('returns no score of the person', async () => {
    const { me } = await household();
    const text = JSON.stringify(await get(me)).toLowerCase();
    expect(text).not.toMatch(/score|credit|worth|rating/);
  });
});
