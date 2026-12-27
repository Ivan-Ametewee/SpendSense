import { randomUUID } from 'node:crypto';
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

async function userWithAccount() {
  const u = await ctx.newUser();
  await as(u, http().post('/api/v1/users/me')).send({}).expect(201);
  const account = (
    await as(u, http().post('/api/v1/accounts'))
      .send({
        name: 'Cash',
        accountType: 'CASH',
        currency: 'GHS',
        openingBalance: '100000',
      })
      .expect(201)
  ).body.data.id as string;
  return { u, account };
}

const expense = (accountId: string, over: object = {}) => ({
  operationId: randomUUID(),
  type: 'CREATE_TRANSACTION',
  entityId: randomUUID(),
  payload: {
    accountId,
    type: 'EXPENSE',
    amount: '15000',
    currency: 'GHS',
    description: 'Transport',
    transactionDate: '2026-12-19T10:30:00Z',
  },
  ...over,
});

const push = (u: User, operations: object[]) =>
  as(u, http().post('/api/v1/sync/push')).send({
    deviceId: randomUUID(),
    operations,
  });

describe('POST /api/v1/sync/push (Tasks 14.3.4-14.3.9)', () => {
  it('records offline expenses and posts them', async () => {
    const { u, account } = await userWithAccount();
    const op = expense(account);
    const res = await push(u, [op]).expect(200);
    expect(res.body.data.results).toEqual([
      {
        operationId: op.operationId,
        status: 'SYNCED',
        serverEntityId: expect.any(String),
        serverVersion: 1,
      },
    ]);
    const tx = await ctx.prisma.transaction.findUniqueOrThrow({
      where: { id: res.body.data.results[0].serverEntityId },
    });
    expect(tx).toMatchObject({
      userId: u.id,
      amount: 15000n,
      status: 'POSTED',
    });
    const bal = await as(u, http().get(`/api/v1/accounts/${account}`)).expect(
      200,
    );
    expect(bal.body.data.balance).toBe('85000');
  });

  it('a retried push is applied once and returns the same id', async () => {
    const { u, account } = await userWithAccount();
    const op = expense(account);
    const first = await push(u, [op]).expect(200);
    const again = await push(u, [op]).expect(200);
    expect(again.body.data.results[0]).toEqual(first.body.data.results[0]);
    expect(
      await ctx.prisma.transaction.count({
        where: { userId: u.id, type: 'EXPENSE' },
      }),
    ).toBe(1);
  });

  it('processes each operation on its own and reports every outcome', async () => {
    const { u, account } = await userWithAccount();
    const good = expense(account);
    const bad = expense(account, {
      payload: { ...good.payload, amount: '0' },
    });
    const res = await push(u, [bad, good]).expect(200);
    expect(
      res.body.data.results.map((r: { status: string }) => r.status),
    ).toEqual(['FAILED', 'SYNCED']);
    expect(res.body.data.summary).toEqual({
      received: 2,
      synced: 1,
      failed: 1,
      conflicts: 0,
      retry: 0,
    });
  });

  it('an archived account is a conflict, not an error', async () => {
    const { u, account } = await userWithAccount();
    await ctx.prisma.account.update({
      where: { id: account },
      data: { isActive: false },
    });
    const res = await push(u, [expense(account)]).expect(200);
    expect(res.body.data.results[0]).toMatchObject({
      status: 'CONFLICT',
      error: { code: 'ACCOUNT_INACTIVE' },
    });
  });

  it('a reused operation id with different details is a conflict', async () => {
    const { u, account } = await userWithAccount();
    const op = expense(account);
    await push(u, [op]).expect(200);
    const changed = { ...op, payload: { ...op.payload, amount: '99' } };
    const res = await push(u, [changed]).expect(200);
    expect(res.body.data.results[0]).toMatchObject({
      status: 'CONFLICT',
      error: { code: 'IDEMPOTENCY_KEY_REUSED' },
    });
  });

  it("can't write to another user's account", async () => {
    const { account } = await userWithAccount();
    const { u: other } = await userWithAccount();
    const res = await push(other, [expense(account)]).expect(200);
    expect(res.body.data.results[0]).toMatchObject({
      status: 'CONFLICT',
      error: { code: 'RESOURCE_NOT_FOUND' },
    });
    expect(
      await ctx.prisma.transaction.count({
        where: { accountId: account, type: 'EXPENSE' },
      }),
    ).toBe(0);
  });

  it.each([
    ['no operations', { deviceId: randomUUID(), operations: [] }],
    ['a bad device id', { deviceId: 'phone', operations: [{}] }],
    [
      'operations that are not objects',
      { deviceId: randomUUID(), operations: ['x'] },
    ],
    [
      'too many operations',
      { deviceId: randomUUID(), operations: Array(101).fill({}) },
    ],
  ])('rejects %s (400)', async (_label, body) => {
    const { u } = await userWithAccount();
    await as(u, http().post('/api/v1/sync/push')).send(body).expect(400);
  });

  it('requires sign-in', async () => {
    await http().post('/api/v1/sync/push').send({}).expect(401);
  });
});
