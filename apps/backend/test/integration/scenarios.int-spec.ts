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
