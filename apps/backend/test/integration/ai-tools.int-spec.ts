import request from 'supertest';
import { ToolExecutorService } from '../../src/modules/ai-coach/application/tools/tool-executor.service.js';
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

/** 250000 in MoMo; rent 100000 on day 13; salary 300000 (HIGH) on day 20. */
async function household() {
  const me = await ctx.newUser();
  await as(me, http().post('/api/v1/users/me')).send({}).expect(201);
  const post = (path: string, body: object) =>
    as(me, http().post(path))
      .send(body)
      .then((r) => {
        if (r.status !== 201 && r.status !== 200)
          throw new Error(`${path}: ${r.status} ${JSON.stringify(r.body)}`);
        return r.body.data;
      });
  await post('/api/v1/accounts', {
    name: 'MoMo',
    accountType: 'MOBILE_MONEY',
    currency: 'GHS',
    openingBalance: '250000',
  });
  await post('/api/v1/commitments', {
    name: 'Rent',
    amount: '100000',
    currency: 'GHS',
    frequency: 'ONE_TIME',
    nextDueDate: day(13),
  });
  const salary = await post('/api/v1/expected-income', {
    amount: '300000',
    currency: 'GHS',
    expectedDate: day(20),
    confidence: 'HIGH',
  });
  return { me, salary };
}

const run = (userId: string, tool: string, args: unknown) =>
  ctx.app.get(ToolExecutorService).execute(userId, tool, args, {});
const audits = (userId: string) =>
  ctx.prisma.auditLog.findMany({
    where: { userId, action: 'AI_TOOL_CALL' },
    orderBy: { createdAt: 'asc' },
  });

describe('registered financial tools (Tasks 8.3.2-8.3.6)', () => {
  it('each tool returns the same figures as its API', async () => {
    const { me } = await household();
    const overview = await run(me.id, 'get_financial_overview', {});
    const api = (
      await as(me, http().get('/api/v1/financial-overview')).expect(200)
    ).body.data;
    expect(overview).toMatchObject({ status: 'OK' });
    const o = (overview as { output: typeof api }).output;
    expect(JSON.parse(JSON.stringify(o)).primary).toEqual(api.primary);

    const spending = await run(me.id, 'get_spending_analysis', {
      period: 'MONTH',
    });
    expect(spending).toMatchObject({
      status: 'OK',
      output: { breakdown: { type: 'EXPENSE' }, comparison: {} },
    });

    const forecast = await run(me.id, 'get_cash_flow_forecast', {
      horizonDays: 30,
    });
    expect(forecast).toMatchObject({
      status: 'OK',
      output: { startingBalance: '250000', lowestProjectedBalance: '150000' },
    });

    const afford = await run(me.id, 'assess_affordability', {
      purchaseAmount: '80000',
      purchaseDate: day(1),
    });
    expect(afford).toMatchObject({
      status: 'OK',
      output: {
        status: 'POSSIBLE_WITH_CAUTION',
        lowestProjectedBalance: '70000',
      },
    });

    const scenario = await run(me.id, 'simulate_financial_scenario', {
      events: [
        { type: 'ONE_TIME_EXPENSE', amount: '200000', eventDate: day(2) },
      ],
    });
    expect(scenario).toMatchObject({
      status: 'OK',
      output: {
        baselineMinimumBalance: '150000',
        scenarioMinimumBalance: '-50000',
        scenarioRiskDate: day(13),
      },
    });
    expect(
      (await as(me, http().get('/api/v1/scenarios')).expect(200)).body.data,
    ).toEqual([]);
  });
});

describe('tool input validation and authorization (Tasks 8.3.7-8.3.8)', () => {
  it('refuses unregistered tools and invalid input without running anything', async () => {
    const { me } = await household();
    expect(await run(me.id, 'delete_account', {})).toEqual({
      status: 'REFUSED',
      tool: 'delete_account',
    });
    expect(
      await run(me.id, 'assess_affordability', { purchaseAmount: '800.00' }),
    ).toMatchObject({ status: 'INVALID_INPUT' });
    expect(
      await ctx.prisma.affordabilityAssessment.count({
        where: { userId: me.id },
      }),
    ).toBe(0);
  });

  it('cannot reach another user’s records', async () => {
    const { me } = await household();
    const other = await household();
    const r = await run(me.id, 'simulate_financial_scenario', {
      events: [
        {
          type: 'INCOME_DELAY',
          delayDays: 5,
          expectedIncomeId: other.salary.id,
        },
      ],
    });
    expect(r).toMatchObject({
      status: 'ERROR',
      code: 'SCENARIO_VALIDATION_FAILED',
    });
    expect(
      await run(me.id, 'assess_affordability', {
        purchaseAmount: '1',
        userId: other.me.id,
      }),
    ).toMatchObject({
      status: 'INVALID_INPUT',
    });
  });

  it('returns business errors for the coach to explain', async () => {
    const { me } = await household();
    expect(
      await run(me.id, 'assess_affordability', {
        purchaseAmount: '100',
        purchaseDate: day(-3),
      }),
    ).toMatchObject({
      status: 'ERROR',
      code: 'VALIDATION_ERROR',
    });
  });
});

describe('tool execution audit records (Task 8.3.9)', () => {
  it('records every attempt with its outcome, and stays append-only', async () => {
    const { me } = await household();
    const ok = await run(me.id, 'assess_affordability', {
      purchaseAmount: '1000',
    });
    await run(me.id, 'get_cash_flow_forecast', { horizonDays: 45 });
    await run(me.id, 'drop_tables', {});
    const rows = await audits(me.id);
    expect(
      rows.map((r) => [
        (r.newValues as { tool: string }).tool,
        (r.metadata as { status: string }).status,
      ]),
    ).toEqual([
      ['assess_affordability', 'OK'],
      ['get_cash_flow_forecast', 'INVALID_INPUT'],
      ['drop_tables', 'REFUSED'],
    ]);
    const assessmentId = (ok as { output: { assessmentId: string } }).output
      .assessmentId;
    expect(rows[0]).toMatchObject({
      entityType: 'ai_tool_call',
      entityId: assessmentId,
      newValues: { input: { purchaseAmount: '1000', horizonDays: 30 } },
    });
    await expect(
      ctx.prisma.auditLog.update({
        where: { id: rows[0].id },
        data: { metadata: {} },
      }),
    ).rejects.toThrow(/append-only/);
    await expect(
      ctx.prisma.auditLog.delete({ where: { id: rows[0].id } }),
    ).rejects.toThrow(/append-only/);
  });
});
