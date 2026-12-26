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

async function userWithProfile() {
  const u = await ctx.newUser();
  await as(u, http().post('/api/v1/users/me')).send({}).expect(201);
  return u;
}

const createCommitment = (u: User, body: object) =>
  as(u, http().post('/api/v1/commitments')).send({
    currency: 'GHS',
    nextDueDate: '2027-01-15',
    ...body,
  });

describe('POST /api/v1/commitments: one-time (Task 3.3.1)', () => {
  it('creates a one-time commitment without touching balances', async () => {
    const me = await userWithProfile();
    const res = await createCommitment(me, {
      name: ' School fees ',
      description: 'Second term',
      amount: '350000',
      frequency: 'ONE_TIME',
      priority: 'CRITICAL',
    }).expect(201);
    expect(res.body.data).toEqual({
      id: expect.any(String),
      name: 'School fees',
      description: 'Second term',
      amount: '350000',
      currency: 'GHS',
      frequency: 'ONE_TIME',
      priority: 'CRITICAL',
      status: 'ACTIVE',
      isMandatory: true,
      nextDueDate: '2027-01-15',
      createdAt: expect.any(String),
    });
    expect(
      await ctx.prisma.transaction.count({ where: { userId: me.id } }),
    ).toBe(0);
  });

  it('defaults priority to MEDIUM and accepts optional commitments', async () => {
    const me = await userWithProfile();
    const res = await createCommitment(me, {
      name: 'Concert',
      amount: '20000',
      frequency: 'ONE_TIME',
      isMandatory: false,
    }).expect(201);
    expect(res.body.data).toMatchObject({
      priority: 'MEDIUM',
      isMandatory: false,
    });
  });

  it.each([
    ['a zero amount', { name: 'X', amount: '0', frequency: 'ONE_TIME' }],
    [
      'an impossible date',
      {
        name: 'X',
        amount: '1',
        frequency: 'ONE_TIME',
        nextDueDate: '2027-02-30',
      },
    ],
    [
      'an unknown priority',
      { name: 'X', amount: '1', frequency: 'ONE_TIME', priority: 'URGENT' },
    ],
    ['a custom schedule', { name: 'X', amount: '1', frequency: 'CUSTOM' }],
    [
      'a status',
      { name: 'X', amount: '1', frequency: 'ONE_TIME', status: 'PAUSED' },
    ],
  ])('rejects %s (400)', async (_label, body) => {
    const me = await userWithProfile();
    await createCommitment(me, body).expect(400);
  });

  it('rejects an unsupported currency (INVALID_CURRENCY)', async () => {
    const me = await userWithProfile();
    const res = await createCommitment(me, {
      name: 'X',
      amount: '1',
      frequency: 'ONE_TIME',
      currency: 'USD',
    }).expect(400);
    expect(res.body.error.code).toBe('INVALID_CURRENCY');
  });

  it('requires a profile (404)', async () => {
    const me = await ctx.newUser();
    await createCommitment(me, {
      name: 'X',
      amount: '1',
      frequency: 'ONE_TIME',
    }).expect(404);
  });
});

describe('POST /api/v1/commitments: recurring (Task 3.3.2)', () => {
  it.each(['DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY'])(
    'creates a %s commitment anchored on its first due date',
    async (frequency) => {
      const me = await userWithProfile();
      const res = await createCommitment(me, {
        name: 'Rent',
        amount: '120000',
        frequency,
        nextDueDate: '2027-01-31',
      }).expect(201);
      expect(res.body.data).toMatchObject({
        frequency,
        status: 'ACTIVE',
        nextDueDate: '2027-01-31',
      });
    },
  );

  it('does not generate occurrences or transactions on creation', async () => {
    const me = await userWithProfile();
    await createCommitment(me, {
      name: 'Rent',
      amount: '120000',
      frequency: 'MONTHLY',
    }).expect(201);
    expect(
      await ctx.prisma.scheduledEvent.count({ where: { userId: me.id } }),
    ).toBe(0);
    expect(
      await ctx.prisma.transaction.count({ where: { userId: me.id } }),
    ).toBe(0);
  });
});

describe('GET /api/v1/commitments (Task 3.3.3)', () => {
  const list = (u: User, q = '') =>
    as(u, http().get(`/api/v1/commitments${q}`));
  const idsOf = (r: request.Response) =>
    r.body.data.map((c: { id: string }) => c.id);

  async function plan() {
    const me = await userWithProfile();
    const add = async (nextDueDate: string, extra: object = {}) =>
      (
        await createCommitment(me, {
          name: 'Bill',
          amount: '1000',
          frequency: 'MONTHLY',
          nextDueDate,
          ...extra,
        }).expect(201)
      ).body.data.id as string;
    const ids = {
      rent: await add('2027-01-01', { priority: 'CRITICAL' }),
      phone: await add('2027-01-20'),
      fees: await add('2026-12-30', {
        priority: 'CRITICAL',
        frequency: 'ONE_TIME',
      }),
      gym: await add('2027-03-05'),
    };
    await ctx.prisma.financialCommitment.update({
      where: { id: ids.gym },
      data: { status: 'PAUSED' },
    });
    return { me, ids };
  }

  it("lists the user's commitments, next due first", async () => {
    const p = await plan();
    await plan(); // another user
    const res = await list(p.me).expect(200);
    expect(idsOf(res)).toEqual([
      p.ids.fees,
      p.ids.rent,
      p.ids.phone,
      p.ids.gym,
    ]);
    expect(res.body.pagination).toEqual({
      limit: 20,
      hasMore: false,
      nextCursor: null,
    });
  }, 60_000);

  it('filters by status, priority and due-date range', async () => {
    const p = await plan();
    expect(idsOf(await list(p.me, '?status=PAUSED').expect(200))).toEqual([
      p.ids.gym,
    ]);
    expect(idsOf(await list(p.me, '?priority=CRITICAL').expect(200))).toEqual([
      p.ids.fees,
      p.ids.rent,
    ]);
    expect(
      idsOf(
        await list(p.me, '?startDate=2027-01-01&endDate=2027-01-20').expect(
          200,
        ),
      ),
    ).toEqual([p.ids.rent, p.ids.phone]);
  }, 60_000);

  it('pages without gaps or duplicates', async () => {
    const p = await plan();
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const res: request.Response = await list(
        p.me,
        `?limit=3${cursor ? `&cursor=${cursor}` : ''}`,
      ).expect(200);
      seen.push(...idsOf(res));
      cursor = res.body.pagination.nextCursor;
    } while (cursor);
    expect(seen).toEqual([p.ids.fees, p.ids.rent, p.ids.phone, p.ids.gym]);
  }, 60_000);

  it.each([
    '?startDate=2027-02-01&endDate=2027-01-01',
    '?status=LATE',
    '?priority=URGENT',
  ])('rejects %s (400)', async (q) => {
    const me = await userWithProfile();
    await list(me, q).expect(400);
  });

  it('gets one commitment, and hides other users\u2019 (404)', async () => {
    const p = await plan();
    const other = await userWithProfile();
    const res = await as(
      p.me,
      http().get(`/api/v1/commitments/${p.ids.rent}`),
    ).expect(200);
    expect(res.body.data).toMatchObject({
      id: p.ids.rent,
      priority: 'CRITICAL',
    });
    await as(other, http().get(`/api/v1/commitments/${p.ids.rent}`)).expect(
      404,
    );
    await as(p.me, http().get('/api/v1/commitments/not-a-uuid')).expect(404);
  }, 60_000);
});
