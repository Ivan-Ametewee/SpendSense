import { randomUUID } from 'node:crypto';
import request from 'supertest';
import {
  AI_MODEL_PROVIDER,
  type AIModelProvider,
  type AIRequest,
} from '../../src/modules/ai-coach/domain/ai-model.js';
import { createApiApp } from './api-app.js';

/**
 * Phase 15.2: one user's MVP journey through the real API and database,
 * then another user trying to reach it. Only the AI model is faked (the
 * live model needs the OpenRouter key).
 */
const fakeModel: AIModelProvider = {
  complete: (r: AIRequest) =>
    Promise.resolve({
      content: JSON.stringify(
        r.purpose === 'intent'
          ? { intent: 'CASH_FLOW_FORECAST', entities: {} }
          : {
              answer: 'Your balance stays above zero this month.',
              citedFacts: [],
            },
      ),
      metadata: {
        purpose: r.purpose,
        model: 'fake/model',
        latencyMs: 1,
        promptTokens: 1,
        completionTokens: 1,
      },
    }),
};

let ctx: Awaited<ReturnType<typeof createApiApp>>;
beforeAll(async () => {
  ctx = await createApiApp({ overrides: [[AI_MODEL_PROVIDER, fakeModel]] });
});
afterAll(() => ctx.close());

const http = () => request(ctx.app.getHttpServer());
const api = (path: string) => `/api/v1${path}`;
type User = Awaited<ReturnType<typeof ctx.newUser>>;
const as = (u: User, r: request.Test) =>
  r.set('Authorization', `Bearer ${u.token}`);
const today = new Date().toISOString().slice(0, 10);
const now = () => new Date().toISOString();

describe('MVP journey (Tasks 15.2.1-15.2.9)', () => {
  let me: User;
  let cash: string;
  let bank: string;
  let expenseId: string;
  let forecastId: string;
  let conversationId: string;

  const balance = async (id: string) =>
    (await as(me, http().get(api(`/accounts/${id}`))).expect(200)).body.data
      .balance;

  it('15.2.1 authentication: no or bad token is refused; a valid one works', async () => {
    await http().get(api('/users/me')).expect(401);
    await http()
      .get(api('/users/me'))
      .set('Authorization', 'Bearer not-a-jwt')
      .expect(401);
    me = await ctx.newUser();
    await as(me, http().post(api('/users/me')))
      .send({})
      .expect(201);
    const profile = await as(me, http().get(api('/users/me'))).expect(200);
    expect(profile.body.data.id).toBe(me.id);
  });

  it('15.2.2 accounts are created with their opening balances', async () => {
    const create = async (
      name: string,
      accountType: string,
      openingBalance: string,
    ) =>
      (
        await as(me, http().post(api('/accounts')))
          .send({ name, accountType, currency: 'GHS', openingBalance })
          .expect(201)
      ).body.data.id as string;
    cash = await create('Cash', 'CASH', '100000');
    bank = await create('Bank', 'BANK', '0');
    expect(await balance(cash)).toBe('100000');
    expect(await balance(bank)).toBe('0');
  });

  it('15.2.3 income is recorded once, even when retried', async () => {
    const key = randomUUID();
    const body = {
      accountId: cash,
      type: 'INCOME',
      amount: '50000',
      currency: 'GHS',
      transactionDate: now(),
    };
    const send = () =>
      as(me, http().post(api('/transactions')))
        .set('Idempotency-Key', key)
        .send(body)
        .expect(201);
    const first = await send();
    const retry = await send();
    expect(retry.body.data.id).toBe(first.body.data.id);
    expect(await balance(cash)).toBe('150000');
  });

  it('15.2.4 an expense lowers the balance', async () => {
    const res = await as(me, http().post(api('/transactions')))
      .set('Idempotency-Key', randomUUID())
      .send({
        accountId: cash,
        type: 'EXPENSE',
        amount: '20000',
        currency: 'GHS',
        description: 'Food',
        transactionDate: now(),
      })
      .expect(201);
    expenseId = res.body.data.id;
    expect(await balance(cash)).toBe('130000');
  });

  it('15.2.5 a transfer moves money without changing the total', async () => {
    await as(me, http().post(api('/transactions/transfers')))
      .set('Idempotency-Key', randomUUID())
      .send({
        sourceAccountId: cash,
        destinationAccountId: bank,
        amount: '30000',
        currency: 'GHS',
        transactionDate: now(),
      })
      .expect(201);
    expect(await balance(cash)).toBe('100000');
    expect(await balance(bank)).toBe('30000');
    const overview = await as(
      me,
      http().get(api('/financial-overview')),
    ).expect(200);
    expect(overview.body.data).toMatchObject({
      totalLiquidAssets: '130000',
      incomeThisMonth: '50000',
      expensesThisMonth: '20000',
    });
  });

  it('15.2.6 a forecast starts from the recorded balance and is stored', async () => {
    const res = await as(me, http().post(api('/cash-flow/forecast')))
      .send({ horizonDays: 30 })
      .expect(201);
    forecastId = res.body.data.forecastId;
    expect(res.body.data).toMatchObject({
      startingBalance: '130000',
      shortfallRisk: false,
    });
    expect(res.body.data.points.length).toBeGreaterThan(0);
    const latest = await as(
      me,
      http().get(api('/cash-flow/forecast/latest')),
    ).expect(200);
    expect(latest.body.data.forecastId).toBe(forecastId);
  });

  it('15.2.7 a what-if shows the effect without recording anything', async () => {
    const before = await ctx.prisma.transaction.count({
      where: { userId: me.id },
    });
    const res = await as(me, http().post(api('/scenarios/simulate')))
      .send({
        name: 'Phone',
        horizonDays: 30,
        events: [
          {
            type: 'ONE_TIME_EXPENSE',
            amount: '200000',
            currency: 'GHS',
            eventDate: today,
          },
        ],
      })
      .expect(201);
    expect(res.body.data).toMatchObject({
      baselineMinimumBalance: '130000',
      scenarioMinimumBalance: '-70000',
      difference: '-200000',
    });
    expect(res.body.data.scenarioRiskDate).not.toBeNull();
    expect(
      await ctx.prisma.transaction.count({ where: { userId: me.id } }),
    ).toBe(before);
  });

  it('15.2.8 the coach answers from the calculated figures', async () => {
    const res = await as(me, http().post(api('/ai-coach/chat')))
      .send({ message: 'Will I run short this month?' })
      .expect(200);
    conversationId = res.body.data.conversationId;
    expect(res.body.data.response.text).toBe(
      'Your balance stays above zero this month.',
    );
    expect(res.body.data.financialResult).toMatchObject({
      type: 'FORECAST',
      shortfallRisk: false,
    });
    expect(res.body.data.supportingFacts.length).toBeGreaterThan(0);
    const history = await as(
      me,
      http().get(api(`/ai-coach/conversations/${conversationId}/messages`)),
    ).expect(200);
    expect(history.body.data.map((m: { role: string }) => m.role)).toEqual([
      'USER',
      'ASSISTANT',
    ]);
  });

  it("15.2.9 another user can't see or change any of it", async () => {
    const other = await ctx.newUser();
    await as(other, http().post(api('/users/me')))
      .send({})
      .expect(201);
    for (const path of [
      `/accounts/${cash}`,
      `/transactions/${expenseId}`,
      `/cash-flow/forecast/${forecastId}`,
      `/ai-coach/conversations/${conversationId}/messages`,
    ]) {
      await as(other, http().get(api(path))).expect(404);
    }
    await as(other, http().post(api('/transactions')))
      .set('Idempotency-Key', randomUUID())
      .send({
        accountId: cash,
        type: 'EXPENSE',
        amount: '1',
        currency: 'GHS',
        transactionDate: now(),
      })
      .expect(404);
    await as(other, http().post(api(`/transactions/${expenseId}/reverse`)))
      .send({})
      .expect(404);
    const lists = await Promise.all(
      ['/accounts', '/transactions', '/ai-coach/conversations'].map((p) =>
        as(other, http().get(api(p))).expect(200),
      ),
    );
    for (const l of lists) expect(l.body.data).toEqual([]);
    expect(await balance(cash)).toBe('100000');
  });
});
