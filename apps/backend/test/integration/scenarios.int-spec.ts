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
