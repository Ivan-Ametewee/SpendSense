import request from 'supertest';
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

async function user() {
  const me = await ctx.newUser();
  await as(me, http().post('/api/v1/users/me')).send({}).expect(201);
  const post = (path: string, body: object) =>
    as(me, http().post(path))
      .send(body)
      .expect(201)
      .then((r) => r.body.data);
  return { me, post };
}

describe('GET /api/v1/cash-flow/allowance (Phase 5.5)', () => {
  it('architecture §10.6: GH₵1,500, rent GH₵1,000 in 10 days, buffer GH₵200, salary in 15', async () => {
    const { me, post } = await user();
    await post('/api/v1/accounts', {
      name: 'MoMo',
      accountType: 'MOBILE_MONEY',
      currency: 'GHS',
      openingBalance: '150000',
    });
    await post('/api/v1/commitments', {
      name: 'Rent',
      amount: '100000',
      currency: 'GHS',
      frequency: 'ONE_TIME',
      nextDueDate: day(10),
    });
    await post('/api/v1/expected-income', {
      amount: '300000',
      currency: 'GHS',
      expectedDate: day(15),
      confidence: 'HIGH',
    });
    await ctx.prisma.userPreference.update({
      where: { userId: me.id },
      data: { safetyBuffer: 20000n },
    });
    const daily = await as(
      me,
      http().get('/api/v1/cash-flow/allowance?period=DAILY'),
    ).expect(200);
    expect(daily.body.data).toMatchObject({
      currency: 'GHS',
      recommendedAmount: '2000', // GH₵300 spare over 15 days
      period: 'DAILY',
      validUntil: day(15),
      nextCriticalDate: day(15),
      safetyBuffer: '20000',
      calculationStatus: 'VALID',
      discretionaryFunds: '30000',
      days: 15,
      horizonDays: 30,
      assumptions: { minimumIncomeConfidence: 'HIGH' },
    });
    const weekly = await as(
      me,
      http().get('/api/v1/cash-flow/allowance?period=WEEKLY'),
    ).expect(200);
    expect(weekly.body.data).toMatchObject({
      period: 'WEEKLY',
      recommendedAmount: '14000',
    });
  });

  it('stores nothing', async () => {
    const { me, post } = await user();
    await post('/api/v1/accounts', {
      name: 'Bank',
      accountType: 'BANK',
      currency: 'GHS',
      openingBalance: '1000',
    });
    await as(me, http().get('/api/v1/cash-flow/allowance')).expect(200);
    expect(
      await ctx.prisma.financialSnapshot.count({ where: { userId: me.id } }),
    ).toBe(0);
    expect(await ctx.prisma.forecast.count({ where: { userId: me.id } })).toBe(
      0,
    );
  });

  it('suggests nothing without an account (insufficient data)', async () => {
    const { me } = await user();
    const res = await as(me, http().get('/api/v1/cash-flow/allowance')).expect(
      200,
    );
    expect(res.body.data).toMatchObject({
      recommendedAmount: null,
      validUntil: null,
      calculationStatus: 'INSUFFICIENT_DATA',
      reason: 'NO_ACCOUNTS',
    });
  });

  it('says when obligations leave nothing spare', async () => {
    const { me, post } = await user();
    await post('/api/v1/accounts', {
      name: 'Cash',
      accountType: 'CASH',
      currency: 'GHS',
      openingBalance: '50000',
    });
    await post('/api/v1/commitments', {
      name: 'Rent',
      amount: '80000',
      currency: 'GHS',
      frequency: 'ONE_TIME',
      nextDueDate: day(5),
    });
    const res = await as(me, http().get('/api/v1/cash-flow/allowance')).expect(
      200,
    );
    expect(res.body.data).toMatchObject({
      recommendedAmount: '0',
      calculationStatus: 'NO_DISCRETIONARY_FUNDS',
    });
  });

  it('validates the period', async () => {
    const { me } = await user();
    await as(
      me,
      http().get('/api/v1/cash-flow/allowance?period=MONTHLY'),
    ).expect(400);
  });
});
