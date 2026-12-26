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

const createGoal = (u: User, body: object) =>
  as(u, http().post('/api/v1/savings-goals')).send({
    name: 'Emergency Fund',
    targetAmount: '2000000',
    currency: 'GHS',
    ...body,
  });

describe('POST /api/v1/savings-goals (Task 3.4.1)', () => {
  it('creates a goal without touching balances', async () => {
    const me = await userWithProfile();
    const res = await createGoal(me, {
      name: ' Emergency Fund ',
      targetDate: '2027-12-31',
    }).expect(201);
    expect(res.body.data).toEqual({
      id: expect.any(String),
      name: 'Emergency Fund',
      targetAmount: '2000000',
      currency: 'GHS',
      targetDate: '2027-12-31',
      status: 'ACTIVE',
      createdAt: expect.any(String),
    });
    expect(
      await ctx.prisma.transaction.count({ where: { userId: me.id } }),
    ).toBe(0);
    expect(
      await ctx.prisma.ledgerAccount.count({
        where: { userId: me.id, name: 'Emergency Fund' },
      }),
    ).toBe(0);
  });

  it('allows a goal without a deadline', async () => {
    const me = await userWithProfile();
    const res = await createGoal(me, {}).expect(201);
    expect(res.body.data.targetDate).toBeNull();
  });

  it.each([
    ['a zero target', { targetAmount: '0' }],
    ['a decimal target', { targetAmount: '10.50' }],
    ['an empty name', { name: '   ' }],
    ['an impossible date', { targetDate: '2027-02-30' }],
    ['a status', { status: 'ARCHIVED' }],
    ['a current amount', { currentAmount: '5000' }],
  ])('rejects %s (400)', async (_label, body) => {
    const me = await userWithProfile();
    await createGoal(me, body).expect(400);
  });

  it('rejects an unsupported currency (INVALID_CURRENCY)', async () => {
    const me = await userWithProfile();
    const res = await createGoal(me, { currency: 'USD' }).expect(400);
    expect(res.body.error.code).toBe('INVALID_CURRENCY');
  });

  it('requires a profile (404)', async () => {
    const me = await ctx.newUser();
    await createGoal(me, {}).expect(404);
  });
});
