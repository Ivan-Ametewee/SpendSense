import request from 'supertest';
import { AlertsService } from '../../src/modules/notifications/alerts.service.js';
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

async function user(
  opening: string,
  rentDay: number | null,
  lateIncome: boolean,
) {
  const me = await ctx.newUser();
  await as(me, http().post('/api/v1/users/me')).send({}).expect(201);
  const post = (path: string, body: object) =>
    as(me, http().post(path))
      .send(body)
      .then((r) => {
        if (r.status !== 201)
          throw new Error(`${path}: ${r.status} ${JSON.stringify(r.body)}`);
        return r.body.data;
      });
  await post('/api/v1/accounts', {
    name: 'MoMo',
    accountType: 'MOBILE_MONEY',
    currency: 'GHS',
    openingBalance: opening,
  });
  if (rentDay !== null) {
    await post('/api/v1/commitments', {
      name: 'Rent',
      amount: '100000',
      currency: 'GHS',
      frequency: 'ONE_TIME',
      nextDueDate: day(rentDay),
    });
  }
  if (lateIncome) {
    await post('/api/v1/expected-income', {
      amount: '300000',
      currency: 'GHS',
      expectedDate: day(-2),
      confidence: 'HIGH',
    });
  }
  return me;
}
const evaluate = (me: User, now?: Date) =>
  ctx.app.get(AlertsService).evaluate(me.id, now);
const types = (ns: { type: string }[]) =>
  ns.map((n) => n.type).sort((a, b) => a.localeCompare(b));

describe('financial alerts (Tasks 9.3.1-9.3.4)', () => {
  it('alerts on a due bill, late income, a projected shortfall and low funds, once', async () => {
    // 500 on hand, rent 1000 in 2 days, salary 2 days late.
    const me = await user('50000', 2, true);
    const created = await evaluate(me);
    expect(types(created)).toEqual([
      'CASH_SHORTFALL',
      'INCOME_DELAY',
      'SAFETY_BUFFER_BREACH',
      'UPCOMING_BILL',
    ]);
    const byType = Object.fromEntries(created.map((n) => [n.type, n]));
    expect(byType.UPCOMING_BILL.message).toBe(
      `Rent (GHS 1000.00) is due on ${day(2)}.`,
    );
    expect(byType.CASH_SHORTFALL.message).toBe(
      `You may run short by GHS 500.00 around ${day(2)}. This is a projection from your records.`,
    );
    expect(byType.INCOME_DELAY.message).toContain(
      `GHS 3000.00 expected on ${day(-2)}`,
    );
    expect(await evaluate(me)).toEqual([]);
    const listed = (
      await as(me, http().get('/api/v1/notifications')).expect(200)
    ).body.data;
    expect(listed).toHaveLength(4);
  });

  it('a healthy household gets no alerts; bills beyond the lead time wait', async () => {
    const me = await user('500000', 10, false);
    expect(await evaluate(me)).toEqual([]);
  });

  it('flags a dip below the safety buffer that is not a shortfall', async () => {
    const me = await user('150000', 2, false);
    await as(me, http().patch('/api/v1/preferences'))
      .send({ safetyBuffer: '100000' })
      .expect(200);
    const created = await evaluate(me);
    expect(
      created.find((n) => n.title === 'Your balance may dip below your buffer'),
    ).toBeDefined();
    expect(created.find((n) => n.type === 'CASH_SHORTFALL')).toBeUndefined();
  });
});

describe('notification preferences and frequency (Task 9.3.5)', () => {
  it('skips kinds the user switched off', async () => {
    const me = await user('50000', 2, true);
    await as(me, http().patch('/api/v1/notifications/preferences'))
      .send({ billsEnabled: false, shortfallEnabled: false })
      .expect(200);
    expect(types(await evaluate(me))).toEqual(['INCOME_DELAY']);
  });

  it('uses the reminder lead time', async () => {
    const me = await user('500000', 5, false);
    expect(await evaluate(me)).toEqual([]);
    await as(me, http().patch('/api/v1/notifications/preferences'))
      .send({ billReminderDays: 7 })
      .expect(200);
    expect(types(await evaluate(me))).toEqual(['UPCOMING_BILL']);
  });

  it('repeats ongoing problems per day when DAILY, but a bill reminder only once', async () => {
    const me = await user('50000', 3, true);
    await as(me, http().patch('/api/v1/notifications/preferences'))
      .send({ alertFrequency: 'DAILY' })
      .expect(200);
    const first = await evaluate(me);
    const tomorrow = await evaluate(me, new Date(Date.now() + DAY));
    expect(first.filter((n) => n.type === 'UPCOMING_BILL')).toHaveLength(1);
    expect(tomorrow.filter((n) => n.type === 'UPCOMING_BILL')).toHaveLength(0);
    expect(types(tomorrow)).toEqual([
      'CASH_SHORTFALL',
      'INCOME_DELAY',
      'SAFETY_BUFFER_BREACH',
    ]);
    await as(me, http().patch('/api/v1/notifications/preferences'))
      .send({ alertFrequency: 'HOURLY' })
      .expect(400);
  });
});
