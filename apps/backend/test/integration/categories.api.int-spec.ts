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

describe('POST /api/v1/categories (Task 3.1.4)', () => {
  const create = (u: User, body: object) =>
    as(u, http().post('/api/v1/categories')).send(body);

  it('creates a custom category', async () => {
    const me = await userWithProfile();
    const res = await create(me, {
      name: '  Susu contributions ',
      type: 'EXPENSE',
      icon: 'groups',
      color: '#0F766E',
      description: 'Weekly susu',
    }).expect(201);
    expect(res.body.data).toEqual({
      id: expect.any(String),
      name: 'Susu contributions',
      type: 'EXPENSE',
      icon: 'groups',
      color: '#0F766E',
      description: 'Weekly susu',
      isDefault: false,
      isActive: true,
    });
    const names = (await list(me, '?type=EXPENSE').expect(200)).body.data.map(
      (c: Cat) => c.name,
    );
    expect(names).toContain('Susu contributions');
  });

  it('can be used for a transaction of the same type', async () => {
    const me = await userWithProfile();
    const cat = (
      await create(me, { name: 'Susu', type: 'EXPENSE' }).expect(201)
    ).body.data;
    const account = (
      await as(me, http().post('/api/v1/accounts'))
        .send({
          name: 'Cash',
          accountType: 'CASH',
          currency: 'GHS',
          openingBalance: '1000',
        })
        .expect(201)
    ).body.data;
    await as(me, http().post('/api/v1/transactions'))
      .send({
        accountId: account.id,
        categoryId: cat.id,
        type: 'EXPENSE',
        amount: '100',
        currency: 'GHS',
        transactionDate: '2026-12-19T10:30:00Z',
      })
      .expect(201);
  });

  it.each(['Transport', 'transport', ' TRANSPORT '])(
    'refuses a duplicate name of the same type (%j, 409)',
    async (name) => {
      const me = await userWithProfile();
      const res = await create(me, { name, type: 'EXPENSE' }).expect(409);
      expect(res.body.error.code).toBe('DUPLICATE_OPERATION');
    },
  );

  it('allows the same name for the other type', async () => {
    const me = await userWithProfile();
    await create(me, { name: 'Transport', type: 'INCOME' }).expect(201);
  });

  it('points to the archived category when the name clashes with one', async () => {
    const me = await userWithProfile();
    await ctx.prisma.transactionCategory.updateMany({
      where: { userId: me.id, name: 'Entertainment' },
      data: { isActive: false },
    });
    const res = await create(me, {
      name: 'Entertainment',
      type: 'EXPENSE',
    }).expect(409);
    expect(res.body.error.message).toMatch(/archived/);
  });

  it.each([
    ['no name', { type: 'EXPENSE' }],
    ['a blank name', { name: '  ', type: 'EXPENSE' }],
    ['a long name', { name: 'x'.repeat(51), type: 'EXPENSE' }],
    ['a transfer type', { name: 'X', type: 'TRANSFER' }],
    ['a bad colour', { name: 'X', type: 'EXPENSE', color: 'teal' }],
    ['a bad icon', { name: 'X', type: 'EXPENSE', icon: '<svg>' }],
    ['an isDefault flag', { name: 'X', type: 'EXPENSE', isDefault: true }],
  ])('rejects %s (400)', async (_label, body) => {
    const me = await userWithProfile();
    await create(me, body).expect(400);
  });
});

describe('PATCH /api/v1/categories/:categoryId (Task 3.1.5)', () => {
  const patch = (u: User, id: string, body: object) =>
    as(u, http().patch(`/api/v1/categories/${id}`)).send(body);
  const findDefault = (u: User, name: string) =>
    ctx.prisma.transactionCategory.findFirstOrThrow({
      where: { userId: u.id, name },
    });

  it('renames a category without changing recorded transactions', async () => {
    const me = await userWithProfile();
    const transport = await findDefault(me, 'Transport');
    const account = (
      await as(me, http().post('/api/v1/accounts'))
        .send({
          name: 'Cash',
          accountType: 'CASH',
          currency: 'GHS',
          openingBalance: '1000',
        })
        .expect(201)
    ).body.data;
    const t = (
      await as(me, http().post('/api/v1/transactions'))
        .send({
          accountId: account.id,
          categoryId: transport.id,
          type: 'EXPENSE',
          amount: '300',
          currency: 'GHS',
          transactionDate: '2026-12-19T10:30:00Z',
        })
        .expect(201)
    ).body.data;

    const res = await patch(me, transport.id, {
      name: 'Trotro & taxi',
      icon: 'local_taxi',
      color: '#B45309',
    }).expect(200);
    expect(res.body.data).toMatchObject({
      id: transport.id,
      name: 'Trotro & taxi',
      icon: 'local_taxi',
      color: '#B45309',
      type: 'EXPENSE',
      isDefault: true,
    });
    const after = await as(
      me,
      http().get(`/api/v1/transactions/${t.id}`),
    ).expect(200);
    expect(after.body.data).toMatchObject({
      categoryId: transport.id,
      amount: '300',
      status: 'POSTED',
    });
  });

  it('restores an archived category', async () => {
    const me = await userWithProfile();
    const gifts = await findDefault(me, 'Gifts');
    await ctx.prisma.transactionCategory.update({
      where: { id: gifts.id },
      data: { isActive: false },
    });
    const res = await patch(me, gifts.id, { isActive: true }).expect(200);
    expect(res.body.data.isActive).toBe(true);
  });

  it('refuses a rename onto another category of the same type (409)', async () => {
    const me = await userWithProfile();
    const health = await findDefault(me, 'Health');
    await patch(me, health.id, { name: 'transport' }).expect(409);
    await patch(me, health.id, { name: 'HEALTH' }).expect(200); // own name, new case
  });

  it.each([
    ['the type', { type: 'INCOME' }],
    ['the default flag', { isDefault: false }],
    ['the owner', { userId: crypto.randomUUID() }],
    ['a blank name', { name: ' ' }],
  ])('refuses to change %s (400)', async (_label, body) => {
    const me = await userWithProfile();
    const health = await findDefault(me, 'Health');
    await patch(me, health.id, body).expect(400);
  });

  it("cannot edit another user's category (404)", async () => {
    const me = await userWithProfile();
    const other = await userWithProfile();
    const theirs = await findDefault(other, 'Health');
    await patch(me, theirs.id, { name: 'Hacked' }).expect(404);
    expect((await findDefault(other, 'Health')).name).toBe('Health');
  });
});

describe('DELETE /api/v1/categories/:categoryId (Task 3.1.6)', () => {
  const remove = (u: User, id: string) =>
    as(u, http().delete(`/api/v1/categories/${id}`));

  async function spendWith(u: User, categoryId: string) {
    const account = (
      await as(u, http().post('/api/v1/accounts'))
        .send({
          name: 'Cash',
          accountType: 'CASH',
          currency: 'GHS',
          openingBalance: '1000',
        })
        .expect(201)
    ).body.data;
    const body = {
      accountId: account.id,
      categoryId,
      type: 'EXPENSE',
      amount: '100',
      currency: 'GHS',
      transactionDate: '2026-12-19T10:30:00Z',
    };
    const t = (
      await as(u, http().post('/api/v1/transactions')).send(body).expect(201)
    ).body.data;
    return { account, t, body };
  }

  it('archives a used category, keeping history and blocking new use', async () => {
    const me = await userWithProfile();
    const cat = (
      await as(me, http().post('/api/v1/categories'))
        .send({ name: 'Susu', type: 'EXPENSE' })
        .expect(201)
    ).body.data;
    const { t, body } = await spendWith(me, cat.id);

    const res = await remove(me, cat.id).expect(200);
    expect(res.body.data).toEqual({ id: cat.id, outcome: 'ARCHIVED' });
    const history = await as(
      me,
      http().get(`/api/v1/transactions/${t.id}`),
    ).expect(200);
    expect(history.body.data.categoryId).toBe(cat.id);
    const visible = (await list(me).expect(200)).body.data.map(
      (c: Cat) => c.id,
    );
    expect(visible).not.toContain(cat.id);
    await as(me, http().post('/api/v1/transactions')).send(body).expect(422);
  });

  it('archives default categories even when unused', async () => {
    const me = await userWithProfile();
    const gifts = await ctx.prisma.transactionCategory.findFirstOrThrow({
      where: { userId: me.id, name: 'Gifts' },
    });
    const res = await remove(me, gifts.id).expect(200);
    expect(res.body.data.outcome).toBe('ARCHIVED');
    expect(
      await ctx.prisma.transactionCategory.count({ where: { id: gifts.id } }),
    ).toBe(1);
  });

  it('deletes an unused custom category', async () => {
    const me = await userWithProfile();
    const cat = (
      await as(me, http().post('/api/v1/categories'))
        .send({ name: 'Oops', type: 'INCOME' })
        .expect(201)
    ).body.data;
    const res = await remove(me, cat.id).expect(200);
    expect(res.body.data).toEqual({ id: cat.id, outcome: 'DELETED' });
    expect(
      await ctx.prisma.transactionCategory.count({ where: { id: cat.id } }),
    ).toBe(0);
  });

  it('can be undone for archived categories via PATCH isActive', async () => {
    const me = await userWithProfile();
    const gifts = await ctx.prisma.transactionCategory.findFirstOrThrow({
      where: { userId: me.id, name: 'Gifts' },
    });
    await remove(me, gifts.id).expect(200);
    await as(me, http().patch(`/api/v1/categories/${gifts.id}`))
      .send({ isActive: true })
      .expect(200);
    const visible = (await list(me).expect(200)).body.data.map(
      (c: Cat) => c.id,
    );
    expect(visible).toContain(gifts.id);
  });

  it("cannot archive another user's category (404)", async () => {
    const me = await userWithProfile();
    const other = await userWithProfile();
    const theirs = await ctx.prisma.transactionCategory.findFirstOrThrow({
      where: { userId: other.id, name: 'Gifts' },
    });
    await remove(me, theirs.id).expect(404);
    expect(
      (
        await ctx.prisma.transactionCategory.findUniqueOrThrow({
          where: { id: theirs.id },
        })
      ).isActive,
    ).toBe(true);
  });
});
