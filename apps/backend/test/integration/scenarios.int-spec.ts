import request from 'supertest';
import { ScenarioSimulationService } from '../../src/modules/scenarios/scenario-simulation.service.js';
import { ScenariosService } from '../../src/modules/scenarios/scenarios.service.js';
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

/** 120000 in MoMo; rent 100000 on day 5; salary 300000 (HIGH) on day 25. */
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
    name: 'MoMo',
    accountType: 'MOBILE_MONEY',
    currency: 'GHS',
    openingBalance: '120000',
  });
  const rent = await post('/api/v1/commitments', {
    name: 'Rent',
    amount: '100000',
    currency: 'GHS',
    frequency: 'ONE_TIME',
    nextDueDate: day(5),
  });
  const salary = await post('/api/v1/expected-income', {
    amount: '300000',
    currency: 'GHS',
    expectedDate: day(25),
    confidence: 'HIGH',
  });
  return { me, post, rent, salary };
}

const phone = (date = day(2)) => ({
  type: 'ONE_TIME_EXPENSE',
  amount: '80000',
  currency: 'GHS',
  eventDate: date,
});

describe('Scenario creation (Task 6.1.3)', () => {
  it('saves a scenario on a fresh snapshot without touching real records', async () => {
    const { me, post } = await household();
    const before = await ctx.prisma.transaction.count({
      where: { userId: me.id },
    });
    const s = await post('/api/v1/scenarios', {
      name: 'Phone purchase',
      events: [phone()],
    });
    expect(s).toMatchObject({
      scenarioId: expect.any(String),
      name: 'Phone purchase',
      description: null,
      snapshotId: expect.any(String),
      currency: 'GHS',
      horizonDays: 30,
      isSaved: true,
      events: [phone()],
    });
    expect(
      await ctx.prisma.transaction.count({ where: { userId: me.id } }),
    ).toBe(before);
    expect(
      await ctx.prisma.journalEntry.count({ where: { userId: me.id } }),
    ).toBe(before);
  });

  it('can use one of the user’s existing snapshots, but not someone else’s', async () => {
    const { me, post } = await household();
    const first = await post('/api/v1/scenarios', {
      name: 'A',
      events: [phone()],
    });
    const second = await post('/api/v1/scenarios', {
      name: 'B',
      snapshotId: first.snapshotId,
      horizonDays: 14,
      events: [phone()],
    });
    expect([second.snapshotId, second.horizonDays]).toEqual([
      first.snapshotId,
      14,
    ]);
    const other = await household();
    const res = await as(other.me, http().post('/api/v1/scenarios'))
      .send({ name: 'X', snapshotId: first.snapshotId, events: [phone()] })
      .expect(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
    expect(me.id).not.toBe(other.me.id);
  });

  it('validates the request and each event', async () => {
    const { me } = await household();
    const send = (body: object) =>
      as(me, http().post('/api/v1/scenarios')).send(body);
    await send({ name: 'X', events: [] }).expect(400);
    await send({ name: 'X', events: [{ type: 'LOTTERY_WIN' }] }).expect(400);
    await send({ name: 'X', horizonDays: 45, events: [phone()] }).expect(400);
    const res = await send({
      name: 'X',
      events: [{ type: 'ONE_TIME_EXPENSE', currency: 'GHS' }],
    }).expect(422);
    expect(res.body.error).toMatchObject({
      code: 'SCENARIO_VALIDATION_FAILED',
      details: [
        {
          field: 'events[0]',
          message: 'amount must be a positive amount in minor units',
        },
        {
          field: 'events[0]',
          message: 'eventDate must be a date (YYYY-MM-DD)',
        },
      ],
    });
  });
});

describe('Scenario listing (Task 6.1.4)', () => {
  it('lists the user’s saved scenarios, newest first, and nobody else’s', async () => {
    const { me, post } = await household();
    const a = await post('/api/v1/scenarios', { name: 'A', events: [phone()] });
    const b = await post('/api/v1/scenarios', { name: 'B', events: [phone()] });
    const other = await household();
    await other.post('/api/v1/scenarios', {
      name: 'Theirs',
      events: [phone()],
    });
    const res = await as(me, http().get('/api/v1/scenarios')).expect(200);
    expect(
      res.body.data.map((s: { scenarioId: string }) => s.scenarioId),
    ).toEqual([b.scenarioId, a.scenarioId]);
  });
});

describe('Scenario retrieval (Task 6.1.5)', () => {
  it('returns the scenario with its events; 404 for others', async () => {
    const { me, post } = await household();
    const s = await post('/api/v1/scenarios', { name: 'A', events: [phone()] });
    const res = await as(
      me,
      http().get(`/api/v1/scenarios/${s.scenarioId}`),
    ).expect(200);
    expect(res.body.data).toMatchObject({
      scenarioId: s.scenarioId,
      events: [phone()],
    });
    const other = await household();
    await as(other.me, http().get(`/api/v1/scenarios/${s.scenarioId}`)).expect(
      404,
    );
    await as(me, http().get('/api/v1/scenarios/nope')).expect(404);
  });
});

describe('Scenario updates (Task 6.1.6)', () => {
  it('renames and replaces events, keeping the snapshot', async () => {
    const { me, post } = await household();
    const s = await post('/api/v1/scenarios', { name: 'A', events: [phone()] });
    const income = {
      type: 'ONE_TIME_INCOME',
      amount: '50000',
      currency: 'GHS',
      eventDate: day(3),
    };
    const res = await as(me, http().patch(`/api/v1/scenarios/${s.scenarioId}`))
      .send({
        name: 'Phone and gig',
        horizonDays: 60,
        events: [phone(day(4)), income],
      })
      .expect(200);
    expect(res.body.data).toMatchObject({
      name: 'Phone and gig',
      horizonDays: 60,
      snapshotId: s.snapshotId,
      events: [phone(day(4)), income],
    });
    const renamed = await as(
      me,
      http().patch(`/api/v1/scenarios/${s.scenarioId}`),
    )
      .send({ name: 'Only name' })
      .expect(200);
    expect(renamed.body.data.events).toHaveLength(2);
  });

  it('validates and is scoped to the owner', async () => {
    const { me, post } = await household();
    const s = await post('/api/v1/scenarios', { name: 'A', events: [phone()] });
    await as(me, http().patch(`/api/v1/scenarios/${s.scenarioId}`))
      .send({ events: [] })
      .expect(400);
    await as(me, http().patch(`/api/v1/scenarios/${s.scenarioId}`))
      .send({ events: [{ type: 'INCOME_DELAY', delayDays: 2 }] })
      .expect(422);
    const other = await household();
    await as(other.me, http().patch(`/api/v1/scenarios/${s.scenarioId}`))
      .send({ name: 'X' })
      .expect(404);
  });
});

describe('Scenario deletion (Task 6.1.7)', () => {
  it('deletes the scenario and nothing real', async () => {
    const { me, post } = await household();
    const s = await post('/api/v1/scenarios', { name: 'A', events: [phone()] });
    const other = await household();
    await as(
      other.me,
      http().delete(`/api/v1/scenarios/${s.scenarioId}`),
    ).expect(404);
    const txBefore = await ctx.prisma.transaction.count({
      where: { userId: me.id },
    });
    const res = await as(
      me,
      http().delete(`/api/v1/scenarios/${s.scenarioId}`),
    ).expect(200);
    expect(res.body.data).toEqual({ scenarioId: s.scenarioId, deleted: true });
    await as(me, http().get(`/api/v1/scenarios/${s.scenarioId}`)).expect(404);
    expect(
      await ctx.prisma.scenarioEvent.count({
        where: { scenarioId: s.scenarioId },
      }),
    ).toBe(0);
    expect(
      await ctx.prisma.financialSnapshot.count({ where: { id: s.snapshotId } }),
    ).toBe(1);
    expect(
      await ctx.prisma.transaction.count({ where: { userId: me.id } }),
    ).toBe(txBefore);
  });
});

describe('Scenario result persistence (Task 6.2.9)', () => {
  const run = async (userId: string, scenarioId: string) =>
    ctx.app
      .get(ScenarioSimulationService)
      .calculate(await ctx.app.get(ScenariosService).get(userId, scenarioId));

  it('stores a traceable comparison with the baseline, touching nothing real', async () => {
    const { me, post, rent } = await household();
    const s = await post('/api/v1/scenarios', {
      name: 'Phone',
      events: [phone()],
    });
    const counts = async () => [
      await ctx.prisma.transaction.count({ where: { userId: me.id } }),
      await ctx.prisma.journalEntry.count({ where: { userId: me.id } }),
    ];
    const before = await counts();
    const r = await run(me.id, s.scenarioId);
    expect(r).toMatchObject({
      scenarioId: s.scenarioId,
      baselineMinimumBalance: 20000n,
      scenarioMinimumBalance: -60000n,
      difference: -80000n,
      safetyBufferBreached: true,
    });
    const occurrence = await ctx.prisma.scheduledEvent.findFirstOrThrow({
      where: { commitmentId: rent.id },
    });
    expect(r.resultData).toMatchObject({
      snapshotId: s.snapshotId,
      horizonDays: 30,
      engineVersion: 'cash-flow/1.0.0',
      startDate: day(0),
      events: [phone()],
      baselineRiskDate: null,
      scenarioRiskDate: day(5),
      affectedCommitments: [
        {
          sourceId: occurrence.id,
          type: 'COMMITMENT',
          amount: '100000',
          date: day(5),
        },
      ],
      assumptionText: [
        'GHS 800.00 is spent on ' + day(2) + '.',
        'Existing expected income remains unchanged.',
        'Only expected income with HIGH confidence or better is counted.',
      ],
    });
    expect((r.resultData as { points: unknown[] }).points).toHaveLength(30);
    expect(await counts()).toEqual(before);
  });

  it('simulates delayed income and changed bills by their real ids', async () => {
    const { me, post, rent, salary } = await household();
    const s = await post('/api/v1/scenarios', {
      name: 'Bad month',
      events: [
        {
          type: 'INCOME_DELAY',
          delayDays: 10,
          parameters: { expectedIncomeId: salary.id },
        },
        {
          type: 'RECURRING_EXPENSE_CHANGE',
          parameters: {
            commitmentId: rent.id,
            newAmount: '130000',
            effectiveDate: day(1),
          },
        },
      ],
    });
    const r = await run(me.id, s.scenarioId);
    expect([r.baselineMinimumBalance, r.scenarioMinimumBalance]).toEqual([
      20000n,
      -10000n,
    ]);
    const points = (r.resultData as { points: { scenarioBalance: string }[] })
      .points;
    expect(points.at(-1)!.scenarioBalance).toBe('-10000'); // the salary left the horizon
  });

  it('refuses events the snapshot cannot support, keeping nothing', async () => {
    const { me } = await household();
    const other = await household();
    const res = await as(me, http().post('/api/v1/scenarios'))
      .send({
        name: 'Bad',
        events: [
          {
            type: 'INCOME_DELAY',
            delayDays: 3,
            parameters: { expectedIncomeId: other.salary.id },
          },
        ],
      })
      .expect(422);
    expect(res.body.error.code).toBe('SCENARIO_VALIDATION_FAILED');
    expect(await ctx.prisma.scenario.count({ where: { userId: me.id } })).toBe(
      0,
    );
  });

  it('is reproducible and unaffected by later real changes', async () => {
    const { me, post } = await household();
    const s = await post('/api/v1/scenarios', {
      name: 'Phone',
      events: [phone()],
    });
    const first = await run(me.id, s.scenarioId);
    await post('/api/v1/transactions', {
      accountId: (
        await ctx.prisma.account.findFirstOrThrow({ where: { userId: me.id } })
      ).id,
      type: 'EXPENSE',
      amount: '50000',
      currency: 'GHS',
      transactionDate: new Date().toISOString(),
    });
    const second = await run(me.id, s.scenarioId);
    expect(second.scenarioMinimumBalance).toBe(first.scenarioMinimumBalance);
    expect(second.resultData).toEqual(first.resultData);
  });
});

describe('Scenario creation endpoint (Task 6.3.1)', () => {
  it('saves and calculates, returning the latest result', async () => {
    const { me, post } = await household();
    const s = await post('/api/v1/scenarios', {
      name: 'Phone',
      events: [phone()],
    });
    expect(s.latestResult).toMatchObject({
      scenarioId: s.scenarioId,
      snapshotId: s.snapshotId,
      currency: 'GHS',
      baselineMinimumBalance: '20000',
      scenarioMinimumBalance: '-60000',
      difference: '-80000',
      safetyBufferBreached: true,
      baselineRiskDate: null,
      scenarioRiskDate: day(5),
      assumptions: expect.arrayContaining([
        'Existing expected income remains unchanged.',
      ]),
    });
    const listed = (await as(me, http().get('/api/v1/scenarios')).expect(200))
      .body.data;
    expect(listed[0].latestResult.resultId).toBe(s.latestResult.resultId);
  });

  it('refuses past or out-of-horizon dates (422) and keeps nothing', async () => {
    const { me } = await household();
    for (const date of [day(-1), day(30)]) {
      await as(me, http().post('/api/v1/scenarios'))
        .send({ name: 'X', events: [phone(date)] })
        .expect(422);
    }
    expect(await ctx.prisma.scenario.count({ where: { userId: me.id } })).toBe(
      0,
    );
  });
});

describe('Scenario simulation endpoint (Task 6.3.2)', () => {
  it('returns the spec 17.1 result without adding to saved scenarios', async () => {
    const { me } = await household();
    const res = await as(me, http().post('/api/v1/scenarios/simulate'))
      .send({ name: 'Buy a new phone', events: [phone()], horizonDays: 30 })
      .expect(201);
    expect(res.body.data).toMatchObject({
      scenarioId: expect.any(String),
      snapshotId: expect.any(String),
      currency: 'GHS',
      baselineMinimumBalance: '20000',
      scenarioMinimumBalance: '-60000',
      difference: '-80000',
      safetyBufferBreached: true,
      baselineRiskDate: null,
      scenarioRiskDate: day(5),
      affectedCommitments: [
        expect.objectContaining({
          type: 'COMMITMENT',
          amount: '100000',
          date: day(5),
        }),
      ],
      assumptions: [
        `GHS 800.00 is spent on ${day(2)}.`,
        'Existing expected income remains unchanged.',
        'Only expected income with HIGH confidence or better is counted.',
      ],
      calculatedAt: expect.any(String),
    });
    expect(res.body.data.points[2]).toEqual({
      date: day(2),
      baselineBalance: '120000',
      scenarioBalance: '40000',
    });
    expect(
      (await as(me, http().get('/api/v1/scenarios')).expect(200)).body.data,
    ).toEqual([]);
    const fetched = await as(
      me,
      http().get(`/api/v1/scenarios/${res.body.data.scenarioId}`),
    ).expect(200);
    expect(fetched.body.data.isSaved).toBe(false);
  });

  it('additional income can remove a shortfall', async () => {
    const { me } = await household();
    const res = await as(me, http().post('/api/v1/scenarios/simulate'))
      .send({
        name: 'Phone with a gig',
        events: [
          phone(),
          {
            type: 'ONE_TIME_INCOME',
            amount: '90000',
            currency: 'GHS',
            eventDate: day(3),
          },
        ],
      })
      .expect(201);
    expect(res.body.data).toMatchObject({
      scenarioMinimumBalance: '30000',
      scenarioRiskDate: null,
      affectedCommitments: [],
    });
  });
});

describe('Scenario comparison endpoint (Task 6.3.3)', () => {
  it('compares scenarios on one snapshot and horizon', async () => {
    const { me, post } = await household();
    const a = await post('/api/v1/scenarios', {
      name: 'Phone',
      events: [phone()],
    });
    const b = await post('/api/v1/scenarios', {
      name: 'Cheaper phone',
      snapshotId: a.snapshotId,
      events: [{ ...phone(), amount: '10000' }],
    });
    const res = await as(me, http().post('/api/v1/scenarios/compare'))
      .send({ scenarioIds: [a.scenarioId, b.scenarioId] })
      .expect(200);
    expect(res.body.data).toMatchObject({
      currency: 'GHS',
      snapshotId: a.snapshotId,
      horizonDays: 30,
      baselineMinimumBalance: '20000',
      comparisons: [
        {
          scenarioId: a.scenarioId,
          name: 'Phone',
          minimumBalance: '-60000',
          safetyBufferBreached: true,
          riskDate: day(5),
        },
        {
          scenarioId: b.scenarioId,
          name: 'Cheaper phone',
          minimumBalance: '10000',
          safetyBufferBreached: false,
          riskDate: null,
        },
      ],
    });
  });

  it('refuses different baselines, naming what differs', async () => {
    const { me, post } = await household();
    const a = await post('/api/v1/scenarios', { name: 'A', events: [phone()] });
    const b = await post('/api/v1/scenarios', { name: 'B', events: [phone()] }); // its own snapshot
    const c = await post('/api/v1/scenarios', {
      name: 'C',
      snapshotId: a.snapshotId,
      horizonDays: 14,
      events: [phone()],
    });
    const res = await as(me, http().post('/api/v1/scenarios/compare'))
      .send({ scenarioIds: [a.scenarioId, b.scenarioId, c.scenarioId] })
      .expect(422);
    expect(res.body.error.code).toBe('SCENARIO_BASELINE_MISMATCH');
    expect(
      res.body.error.details.map((d: { field: string }) => d.field),
    ).toEqual(['snapshotId', 'horizonDays']);
  });

  it('only compares the user’s own scenarios, at least two', async () => {
    const { me, post } = await household();
    const a = await post('/api/v1/scenarios', { name: 'A', events: [phone()] });
    const other = await household();
    const theirs = await other.post('/api/v1/scenarios', {
      name: 'T',
      events: [phone()],
    });
    await as(me, http().post('/api/v1/scenarios/compare'))
      .send({ scenarioIds: [a.scenarioId, theirs.scenarioId] })
      .expect(404);
    await as(me, http().post('/api/v1/scenarios/compare'))
      .send({ scenarioIds: [a.scenarioId] })
      .expect(400);
  });
});

describe('Scenario history and recalculation (Task 6.3.4)', () => {
  it('keeps every result traceable to the snapshot it used', async () => {
    const { me, post } = await household();
    const s = await post('/api/v1/scenarios', {
      name: 'Phone',
      events: [phone()],
    });
    const same = await as(
      me,
      http().post(`/api/v1/scenarios/${s.scenarioId}/recalculate`),
    )
      .send({})
      .expect(200);
    expect(same.body.data).toMatchObject({
      snapshotId: s.snapshotId,
      scenarioMinimumBalance: '-60000',
    });
    // Real life moves on: GHS 500 more spent.
    const account = await ctx.prisma.account.findFirstOrThrow({
      where: { userId: me.id },
    });
    await post('/api/v1/transactions', {
      accountId: account.id,
      type: 'EXPENSE',
      amount: '50000',
      currency: 'GHS',
      transactionDate: new Date().toISOString(),
    });
    const fresh = await as(
      me,
      http().post(`/api/v1/scenarios/${s.scenarioId}/recalculate`),
    )
      .send({ refreshSnapshot: true })
      .expect(200);
    expect(fresh.body.data.snapshotId).not.toBe(s.snapshotId);
    expect(fresh.body.data.scenarioMinimumBalance).toBe('-110000');
    const history = (
      await as(
        me,
        http().get(`/api/v1/scenarios/${s.scenarioId}/results`),
      ).expect(200)
    ).body.data;
    expect(
      history.map(
        (r: { snapshotId: string; scenarioMinimumBalance: string }) => [
          r.snapshotId,
          r.scenarioMinimumBalance,
        ],
      ),
    ).toEqual([
      [fresh.body.data.snapshotId, '-110000'],
      [s.snapshotId, '-60000'],
      [s.snapshotId, '-60000'],
    ]);
    const limited = await as(
      me,
      http().get(`/api/v1/scenarios/${s.scenarioId}/results?limit=1`),
    ).expect(200);
    expect(limited.body.data).toHaveLength(1);
  });

  it('is scoped to the owner', async () => {
    const { post } = await household();
    const s = await post('/api/v1/scenarios', {
      name: 'Phone',
      events: [phone()],
    });
    const other = await household();
    await as(
      other.me,
      http().get(`/api/v1/scenarios/${s.scenarioId}/results`),
    ).expect(404);
    await as(
      other.me,
      http().post(`/api/v1/scenarios/${s.scenarioId}/recalculate`),
    )
      .send({})
      .expect(404);
  });
});

describe('Scenario acceptance (Task 6.3.5)', () => {
  it('no scenario operation changes real transactions, journals or balances', async () => {
    const { me, post, salary, rent } = await household();
    const real = async () => ({
      transactions: await ctx.prisma.transaction.count({
        where: { userId: me.id },
      }),
      journal: await ctx.prisma.journalEntry.count({
        where: { userId: me.id },
      }),
      lines: await ctx.prisma.journalLine.count({
        where: { journalEntry: { userId: me.id } },
      }),
      accounts: (
        await as(me, http().get('/api/v1/accounts')).expect(200)
      ).body.data.map((a: { id: string; balance: string }) => [
        a.id,
        a.balance,
      ]),
      income: (await as(me, http().get('/api/v1/expected-income')).expect(200))
        .body.data,
      commitments: (await as(me, http().get('/api/v1/commitments')).expect(200))
        .body.data,
    });
    const before = await real();
    const everything = [
      phone(),
      {
        type: 'ONE_TIME_INCOME',
        amount: '1000',
        currency: 'GHS',
        eventDate: day(3),
      },
      {
        type: 'INCOME_DELAY',
        delayDays: 2,
        parameters: { expectedIncomeId: salary.id },
      },
      {
        type: 'RECURRING_EXPENSE_CHANGE',
        parameters: {
          commitmentId: rent.id,
          newAmount: '1',
          effectiveDate: day(1),
        },
      },
      {
        type: 'RECURRING_EXPENSE_CHANGE',
        amount: '500',
        currency: 'GHS',
        eventDate: day(1),
        parameters: { frequency: 'WEEKLY' },
      },
      {
        type: 'SAVINGS_ADJUSTMENT',
        amount: '700',
        currency: 'GHS',
        eventDate: day(1),
        parameters: { frequency: 'MONTHLY' },
      },
    ];
    const s = await post('/api/v1/scenarios', {
      name: 'Everything',
      events: everything,
    });
    await post('/api/v1/scenarios/simulate', {
      name: 'Once',
      events: everything,
    });
    await as(me, http().patch(`/api/v1/scenarios/${s.scenarioId}`))
      .send({ events: [phone()] })
      .expect(200);
    await as(me, http().post(`/api/v1/scenarios/${s.scenarioId}/recalculate`))
      .send({ refreshSnapshot: true })
      .expect(200);
    await as(me, http().delete(`/api/v1/scenarios/${s.scenarioId}`)).expect(
      200,
    );
    expect(await real()).toEqual(before);
  });

  it('the scenario baseline is the real forecast', async () => {
    const { me, post } = await household();
    const forecast = (
      await as(me, http().post('/api/v1/cash-flow/forecast'))
        .send({ horizonDays: 30 })
        .expect(201)
    ).body.data;
    const s = await post('/api/v1/scenarios/simulate', {
      name: 'Phone',
      events: [phone()],
    });
    expect(s.baselineMinimumBalance).toBe(forecast.lowestProjectedBalance);
    expect(
      s.points.map((p: { baselineBalance: string }) => p.baselineBalance),
    ).toEqual(
      forecast.points.map(
        (p: { projectedBalance: string }) => p.projectedBalance,
      ),
    );
  });

  it('every change in a result traces to its input event', async () => {
    const { post } = await household();
    const s = await post('/api/v1/scenarios/simulate', {
      name: 'Two purchases',
      events: [phone(day(2)), { ...phone(day(7)), amount: '5000' }],
    });
    const deltas = s.points.map(
      (p: { baselineBalance: string; scenarioBalance: string }) =>
        BigInt(p.scenarioBalance) - BigInt(p.baselineBalance),
    );
    expect(deltas[1]).toBe(0n);
    expect(deltas[2]).toBe(-80000n); // event 0
    expect(deltas[7]).toBe(-85000n); // event 0 + event 1
    expect(s.events).toEqual([
      phone(day(2)),
      { ...phone(day(7)), amount: '5000' },
    ]);
  });
});
