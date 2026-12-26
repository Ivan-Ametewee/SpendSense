import request from 'supertest';
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
} from '../../src/modules/categories/domain/default-categories.js';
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

const list = (u: User, query = '') =>
  as(u, http().get(`/api/v1/categories${query}`));
type Cat = { id: string; name: string; type: string; isActive: boolean };

describe('GET /api/v1/categories (Task 3.1.3)', () => {
  it('lists the defaults, income first then by name', async () => {
    const me = await userWithProfile();
    const res = await list(me).expect(200);
    const cats: Cat[] = res.body.data;
    expect(cats).toHaveLength(
      DEFAULT_INCOME_CATEGORIES.length + DEFAULT_EXPENSE_CATEGORIES.length,
    );
    const firstExpense = cats.findIndex((c) => c.type === 'EXPENSE');
    expect(cats.slice(0, firstExpense).every((c) => c.type === 'INCOME')).toBe(
      true,
    );
    expect(cats.slice(firstExpense).every((c) => c.type === 'EXPENSE')).toBe(
      true,
    );
    expect(cats[0]).toEqual({
      id: expect.any(String),
      name: expect.any(String),
      type: 'INCOME',
      icon: expect.any(String),
      color: null,
      description: expect.toBeOneOf([expect.any(String), null]),
      isDefault: true,
      isActive: true,
    });
  });

  it.each(['INCOME', 'EXPENSE'])('filters by type=%s', async (type) => {
    const me = await userWithProfile();
    const cats: Cat[] = (await list(me, `?type=${type}`).expect(200)).body.data;
    expect(cats.length).toBeGreaterThan(0);
    expect(cats.every((c) => c.type === type)).toBe(true);
  });

  it('hides archived categories unless asked', async () => {
    const me = await userWithProfile();
    const taxi = await ctx.prisma.transactionCategory.findFirstOrThrow({
      where: { userId: me.id, name: 'Transport' },
    });
    await ctx.prisma.transactionCategory.update({
      where: { id: taxi.id },
      data: { isActive: false },
    });
    const visible: Cat[] = (await list(me).expect(200)).body.data;
    expect(visible.map((c) => c.id)).not.toContain(taxi.id);
    const all: Cat[] = (await list(me, '?includeArchived=true').expect(200))
      .body.data;
    expect(all.find((c) => c.id === taxi.id)?.isActive).toBe(false);
  });

  it("never shows another user's categories", async () => {
    const me = await userWithProfile();
    const other = await userWithProfile();
    const theirs = await ctx.prisma.transactionCategory.create({
      data: { userId: other.id, name: 'Secret', type: 'EXPENSE' },
    });
    const cats: Cat[] = (await list(me).expect(200)).body.data;
    expect(cats.map((c) => c.id)).not.toContain(theirs.id);
  });

  it.each(['?type=TRANSFER', '?includeArchived=maybe', '?userId=x'])(
    'rejects %s (400)',
    async (query) => {
      const me = await userWithProfile();
      await list(me, query).expect(400);
    },
  );
});
