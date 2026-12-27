import request from 'supertest';
import { NotificationsService } from '../../src/modules/notifications/notifications.service.js';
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
const service = () => ctx.app.get(NotificationsService);

async function newUser() {
  const me = await ctx.newUser();
  await as(me, http().post('/api/v1/users/me')).send({}).expect(201);
  return me;
}
const notify = (me: User, title: string, at?: Date) =>
  service().create(
    me.id,
    { type: 'UPCOMING_BILL', title, message: `${title} is due soon.` },
    at,
  );

describe('notification creation and listing (Tasks 9.1.1-9.1.3)', () => {
  it('lists the user’s notifications newest first with cursor paging', async () => {
    const me = await newUser();
    const base = Date.now() - 60_000;
    for (let i = 0; i < 3; i++)
      await notify(me, `Bill ${i}`, new Date(base + i * 1000));
    const other = await newUser();
    await notify(other, 'Theirs');
    const page1 = await as(
      me,
      http().get('/api/v1/notifications?limit=2'),
    ).expect(200);
    expect(page1.body.data.map((n: { title: string }) => n.title)).toEqual([
      'Bill 2',
      'Bill 1',
    ]);
    expect(page1.body.pagination).toMatchObject({ limit: 2, hasMore: true });
    const page2 = await as(
      me,
      http().get(
        `/api/v1/notifications?limit=2&cursor=${page1.body.pagination.nextCursor}`,
      ),
    ).expect(200);
    expect(page2.body.data.map((n: { title: string }) => n.title)).toEqual([
      'Bill 0',
    ]);
    expect(page1.body.data[0]).toMatchObject({
      type: 'UPCOMING_BILL',
      status: 'PENDING',
      message: 'Bill 2 is due soon.',
      readAt: null,
    });
    await as(me, http().get('/api/v1/notifications?status=LOST')).expect(400);
  });

  it('returns one notification to its owner only', async () => {
    const me = await newUser();
    const n = (await notify(me, 'Rent'))!;
    await as(me, http().get(`/api/v1/notifications/${n.id}`)).expect(200);
    const other = await newUser();
    await as(other, http().get(`/api/v1/notifications/${n.id}`)).expect(404);
    await as(other, http().post(`/api/v1/notifications/${n.id}/read`)).expect(
      404,
    );
    await as(
      other,
      http().post(`/api/v1/notifications/${n.id}/dismiss`),
    ).expect(404);
  });
});

describe('read status (Task 9.1.4)', () => {
  it('marks read and dismisses, idempotently', async () => {
    const me = await newUser();
    const n = (await notify(me, 'Rent'))!;
    const read = (
      await as(me, http().post(`/api/v1/notifications/${n.id}/read`)).expect(
        200,
      )
    ).body.data;
    expect(read).toMatchObject({ status: 'READ', readAt: expect.any(String) });
    const again = (
      await as(me, http().post(`/api/v1/notifications/${n.id}/read`)).expect(
        200,
      )
    ).body.data;
    expect(again.readAt).toBe(read.readAt);
    expect(
      (
        await as(
          me,
          http().post(`/api/v1/notifications/${n.id}/dismiss`),
        ).expect(200)
      ).body.data.status,
    ).toBe('DISMISSED');
    expect(
      (
        await as(me, http().post(`/api/v1/notifications/${n.id}/read`)).expect(
          200,
        )
      ).body.data.status,
    ).toBe('DISMISSED');
    const unread = await as(
      me,
      http().get('/api/v1/notifications?status=PENDING'),
    ).expect(200);
    expect(unread.body.data).toEqual([]);
  });
});

describe('notification preferences (Task 9.1.5)', () => {
  it('defaults, updates and validates (spec 21.6)', async () => {
    const me = await newUser();
    expect(
      (
        await as(me, http().get('/api/v1/notifications/preferences')).expect(
          200,
        )
      ).body.data,
    ).toEqual({
      billsEnabled: true,
      shortfallEnabled: true,
      incomeEnabled: true,
      savingsEnabled: true,
      quietHoursEnabled: false,
      quietHoursStart: '22:00',
      quietHoursEnd: '07:00',
      billReminderDays: 3,
      alertFrequency: 'WEEKLY',
    });
    const updated = await as(
      me,
      http().patch('/api/v1/notifications/preferences'),
    )
      .send({
        savingsEnabled: false,
        quietHoursEnabled: true,
        quietHoursStart: '21:30',
      })
      .expect(200);
    expect(updated.body.data).toMatchObject({
      savingsEnabled: false,
      quietHoursEnabled: true,
      quietHoursStart: '21:30',
      billsEnabled: true,
    });
    await as(me, http().patch('/api/v1/notifications/preferences'))
      .send({ quietHoursEnd: '25:00' })
      .expect(400);
    await as(me, http().patch('/api/v1/notifications/preferences'))
      .send({ email: true })
      .expect(400);
  });

  it('respects switched-off kinds and holds notifications during quiet hours', async () => {
    const me = await newUser();
    await as(me, http().patch('/api/v1/notifications/preferences'))
      .send({
        billsEnabled: false,
        quietHoursEnabled: true,
        quietHoursStart: '00:00',
        quietHoursEnd: '23:59',
      })
      .expect(200);
    expect(await notify(me, 'Rent')).toBeNull();
    const held = (await service().create(
      me.id,
      { type: 'CASH_SHORTFALL', title: 'Low', message: 'm' },
      new Date('2026-12-27T12:00:00Z'),
    ))!;
    expect(held.scheduledAt).toEqual(new Date('2026-12-27T23:59:00Z'));
    const listed = (
      await as(me, http().get('/api/v1/notifications')).expect(200)
    ).body.data;
    expect(
      listed.some(
        (n: { notificationId: string }) => n.notificationId === held.id,
      ),
    ).toBe(held.scheduledAt!.getTime() <= Date.now());
  });
});

describe('duplicate notification prevention (Task 9.2.5)', () => {
  it('creates one notification per dedupe key, even concurrently', async () => {
    const me = await newUser();
    const input = {
      type: 'UPCOMING_BILL' as const,
      title: 'Rent',
      message: 'Rent is due.',
      dedupeKey: 'bill:abc',
    };
    const results = await Promise.all(
      [1, 2, 3].map(() => service().create(me.id, input)),
    );
    expect(results.filter((r) => r !== null)).toHaveLength(1);
    expect(await service().create(me.id, input)).toBeNull();
    expect(
      await ctx.prisma.notification.count({ where: { userId: me.id } }),
    ).toBe(1);
    const other = await newUser();
    expect(await service().create(other.id, input)).not.toBeNull();
    await service().create(me.id, { ...input, dedupeKey: undefined });
    await service().create(me.id, { ...input, dedupeKey: undefined });
    expect(
      await ctx.prisma.notification.count({ where: { userId: me.id } }),
    ).toBe(3);
  });
});
