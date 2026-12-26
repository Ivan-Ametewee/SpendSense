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

const createSource = (u: User, body: object) =>
  as(u, http().post('/api/v1/income')).send({ currency: 'GHS', ...body });

describe('POST /api/v1/income (Task 3.2.2)', () => {
  it('creates a regular income source', async () => {
    const me = await userWithProfile();
    const res = await createSource(me, {
      name: 'Full-time Employment',
      frequency: 'MONTHLY',
      expectedAmount: '500000',
    }).expect(201);
    expect(res.body.data).toEqual({
      id: expect.any(String),
      name: 'Full-time Employment',
      frequency: 'MONTHLY',
      expectedAmount: '500000',
      currency: 'GHS',
      isActive: true,
      createdAt: expect.any(String),
    });
    const row = await ctx.prisma.incomeSource.findUniqueOrThrow({
      where: { id: res.body.data.id },
    });
    expect(row.userId).toBe(me.id);
  });

  it('creates an irregular source without a typical amount', async () => {
    const me = await userWithProfile();
    const res = await createSource(me, {
      name: 'Trading',
      frequency: 'IRREGULAR',
    }).expect(201);
    expect(res.body.data.expectedAmount).toBeNull();
  });

  it('does not touch balances or the ledger', async () => {
    const me = await userWithProfile();
    await createSource(me, {
      name: 'Job',
      frequency: 'MONTHLY',
      expectedAmount: '1',
    }).expect(201);
    expect(
      await ctx.prisma.transaction.count({ where: { userId: me.id } }),
    ).toBe(0);
    expect(
      await ctx.prisma.journalEntry.count({ where: { userId: me.id } }),
    ).toBe(0);
  });

  it('rejects an unsupported currency (INVALID_CURRENCY)', async () => {
    const me = await userWithProfile();
    const res = await createSource(me, {
      name: 'Job',
      frequency: 'MONTHLY',
      currency: 'USD',
    }).expect(400);
    expect(res.body.error.code).toBe('INVALID_CURRENCY');
  });

  it.each([
    ['a missing frequency', { name: 'Job' }],
    [
      'an owner id',
      { name: 'Job', frequency: 'MONTHLY', userId: crypto.randomUUID() },
    ],
  ])('rejects %s (400)', async (_label, body) => {
    const me = await userWithProfile();
    await createSource(me, body).expect(400);
  });

  it('requires a profile (404)', async () => {
    const me = await ctx.newUser();
    await createSource(me, { name: 'Job', frequency: 'MONTHLY' }).expect(404);
  });
});

describe('GET /api/v1/income (Task 3.2.3)', () => {
  it("lists the user's active sources, oldest first", async () => {
    const me = await userWithProfile();
    const job = (
      await createSource(me, { name: 'Job', frequency: 'MONTHLY' }).expect(201)
    ).body.data;
    const side = (
      await createSource(me, {
        name: 'Side work',
        frequency: 'IRREGULAR',
      }).expect(201)
    ).body.data;
    const old = (
      await createSource(me, { name: 'Old job', frequency: 'MONTHLY' }).expect(
        201,
      )
    ).body.data;
    await ctx.prisma.incomeSource.update({
      where: { id: old.id },
      data: { isActive: false },
    });
    const other = await userWithProfile();
    await createSource(other, { name: 'Theirs', frequency: 'WEEKLY' }).expect(
      201,
    );

    const res = await as(me, http().get('/api/v1/income')).expect(200);
    expect(res.body.data).toEqual([job, side]);
    const all = await as(
      me,
      http().get('/api/v1/income?includeArchived=true'),
    ).expect(200);
    expect(all.body.data.map((s: { name: string }) => s.name)).toEqual([
      'Job',
      'Side work',
      'Old job',
    ]);
  });

  it('gets one source by id, and 404s for unknown or foreign ids', async () => {
    const me = await userWithProfile();
    const other = await userWithProfile();
    const job = (
      await createSource(me, { name: 'Job', frequency: 'MONTHLY' }).expect(201)
    ).body.data;
    const theirs = (
      await createSource(other, {
        name: 'Theirs',
        frequency: 'MONTHLY',
      }).expect(201)
    ).body.data;
    expect(
      (await as(me, http().get(`/api/v1/income/${job.id}`)).expect(200)).body
        .data,
    ).toEqual(job);
    await as(me, http().get(`/api/v1/income/${theirs.id}`)).expect(404);
    await as(me, http().get('/api/v1/income/not-an-id')).expect(404);
  });

  it('rejects unknown filters (400)', async () => {
    const me = await userWithProfile();
    await as(me, http().get('/api/v1/income?includeArchived=maybe')).expect(
      400,
    );
    await as(
      me,
      http().get(`/api/v1/income?userId=${crypto.randomUUID()}`),
    ).expect(400);
  });
});
