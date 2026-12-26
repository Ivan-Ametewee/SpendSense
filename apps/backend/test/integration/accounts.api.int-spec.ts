import request from 'supertest';
import { createApiApp } from './api-app.js';

let ctx: Awaited<ReturnType<typeof createApiApp>>;
beforeAll(async () => {
  ctx = await createApiApp();
});
afterAll(() => ctx.close());

const http = () => request(ctx.app.getHttpServer());

async function userWithProfile() {
  const u = await ctx.newUser();
  await http()
    .post('/api/v1/users/me')
    .set('Authorization', `Bearer ${u.token}`)
    .send({})
    .expect(201);
  return u;
}

const createAccount = (token: string, body: object) =>
  http()
    .post('/api/v1/accounts')
    .set('Authorization', `Bearer ${token}`)
    .send(body);

describe('POST /api/v1/accounts', () => {
  it.each(['CASH', 'BANK', 'MOBILE_MONEY'])(
    'creates a %s account',
    async (type) => {
      const me = await userWithProfile();
      const res = await createAccount(me.token, {
        name: '  My account ',
        accountType: type,
        currency: 'GHS',
      }).expect(201);
      expect(res.body).toEqual({
        success: true,
        data: {
          id: expect.any(String),
          name: 'My account',
          accountType: type,
          currency: 'GHS',
          openingBalance: '0',
          isActive: true,
        },
      });
    },
  );

  it('gives each account its own ledger account under its group', async () => {
    const me = await userWithProfile();
    const a = await createAccount(me.token, {
      name: 'MTN MoMo',
      accountType: 'MOBILE_MONEY',
      currency: 'GHS',
    }).expect(201);
    const b = await createAccount(me.token, {
      name: 'Telecel Cash',
      accountType: 'MOBILE_MONEY',
      currency: 'GHS',
    }).expect(201);
    const ledgers = await ctx.prisma.ledgerAccount.findMany({
      where: { financialAccountId: { in: [a.body.data.id, b.body.data.id] } },
      orderBy: { code: 'asc' },
    });
    expect(
      ledgers.map((l) => [l.code, l.name, l.accountType, l.userId]),
    ).toEqual([
      ['1020-001', 'MTN MoMo', 'ASSET', me.id],
      ['1020-002', 'Telecel Cash', 'ASSET', me.id],
    ]);
  });

  it('allocates distinct ledger codes for concurrent creations', async () => {
    const me = await userWithProfile();
    const results = await Promise.all(
      Array.from({ length: 4 }, (_, i) =>
        createAccount(me.token, {
          name: `Bank ${i}`,
          accountType: 'BANK',
          currency: 'GHS',
        }),
      ),
    );
    expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201]);
    const codes = (
      await ctx.prisma.ledgerAccount.findMany({
        where: { userId: me.id, code: { startsWith: '1010-' } },
      })
    ).map((l) => l.code);
    expect(new Set(codes).size).toBe(4);
  });

  it.each([
    ['a missing name', { accountType: 'CASH', currency: 'GHS' }],
    ['a blank name', { name: '   ', accountType: 'CASH', currency: 'GHS' }],
    ['an unknown type', { name: 'X', accountType: 'CRYPTO', currency: 'GHS' }],
    [
      'a malformed currency',
      { name: 'X', accountType: 'CASH', currency: 'cedi' },
    ],
  ])('rejects %s (400)', async (_label, body) => {
    const me = await userWithProfile();
    const res = await createAccount(me.token, body).expect(400);
    expect(res.body.success).toBe(false);
  });

  it('rejects an unsupported currency (INVALID_CURRENCY)', async () => {
    const me = await userWithProfile();
    const res = await createAccount(me.token, {
      name: 'Dollar account',
      accountType: 'BANK',
      currency: 'USD',
    }).expect(400);
    expect(res.body.error.code).toBe('INVALID_CURRENCY');
  });

  it('requires a profile first (404)', async () => {
    const me = await ctx.newUser();
    await createAccount(me.token, {
      name: 'Cash',
      accountType: 'CASH',
      currency: 'GHS',
    }).expect(404);
  });

  it('requires authentication', () =>
    http()
      .post('/api/v1/accounts')
      .send({ name: 'Cash', accountType: 'CASH', currency: 'GHS' })
      .expect(401));
});
