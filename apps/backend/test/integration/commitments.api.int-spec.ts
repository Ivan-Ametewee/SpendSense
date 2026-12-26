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
