import request from 'supertest';
import { createApiApp } from './api-app.js';

let ctx: Awaited<ReturnType<typeof createApiApp>>;
beforeAll(async () => {
  ctx = await createApiApp();
});
afterAll(() => ctx.close());

async function userWithProfile() {
  const u = await ctx.newUser();
  await request(ctx.app.getHttpServer())
    .post('/api/v1/users/me')
    .set('Authorization', `Bearer ${u.token}`)
    .send({})
    .expect(201);
  return u;
}

describe('GET /api/v1/ledger-accounts', () => {
  it("returns the user's chart of accounts ordered by code", async () => {
    const me = await userWithProfile();
    const res = await request(ctx.app.getHttpServer())
      .get('/api/v1/ledger-accounts')
      .set('Authorization', `Bearer ${me.token}`)
      .expect(200);
    const codes = res.body.data.map((a: { code: string }) => a.code);
    expect(codes).toEqual(
      [...codes].sort((a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)),
    );
    expect(codes).toContain('3000');
    expect(res.body.data[0]).toEqual({
      id: expect.any(String),
      code: '1000',
      name: 'Cash',
      accountType: 'ASSET',
      normalBalance: 'DEBIT',
      currency: 'GHS',
      isSystem: true,
      isActive: true,
      financialAccountId: null,
    });
  });

  it("never includes another user's ledger accounts", async () => {
    const me = await userWithProfile();
    const other = await userWithProfile();
    const otherIds = new Set(
      (
        await ctx.prisma.ledgerAccount.findMany({
          where: { userId: other.id },
          select: { id: true },
        })
      ).map((a) => a.id),
    );
    const res = await request(ctx.app.getHttpServer())
      .get(`/api/v1/ledger-accounts?userId=${other.id}`)
      .set('Authorization', `Bearer ${me.token}`)
      .expect(200);
    const ids: string[] = res.body.data.map((a: { id: string }) => a.id);
    expect(ids.some((id) => otherIds.has(id))).toBe(false);
    expect(ids).toHaveLength(10);
  });

  it('requires authentication', () =>
    request(ctx.app.getHttpServer())
      .get('/api/v1/ledger-accounts')
      .expect(401));
});
