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

describe('GET /api/v1/users/me', () => {
  it('returns the authenticated user their own profile', async () => {
    const me = await ctx.newUser();
    await ctx.prisma.user.create({
      data: { id: me.id, email: me.email, fullName: 'Ama Mensah' },
    });
    const res = await request(ctx.app.getHttpServer())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${me.token}`)
      .expect(200);
    expect(res.body).toEqual({
      success: true,
      data: {
        id: me.id,
        email: me.email,
        fullName: 'Ama Mensah',
        avatarUrl: null,
        createdAt: expect.any(String),
      },
    });
  });

  it("never returns another user's profile", async () => {
    const me = await ctx.newUser();
    const other = await ctx.newUser();
    await ctx.prisma.user.createMany({
      data: [
        { id: me.id, email: me.email },
        { id: other.id, email: other.email },
      ],
    });
    const res = await request(ctx.app.getHttpServer())
      .get(`/api/v1/users/me?id=${other.id}&userId=${other.id}`)
      .set('Authorization', `Bearer ${me.token}`)
      .expect(200);
    expect(res.body.data.id).toBe(me.id);
  });

  it('returns 404 RESOURCE_NOT_FOUND before the profile is created', async () => {
    const me = await ctx.newUser();
    const res = await request(ctx.app.getHttpServer())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${me.token}`)
      .expect(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('requires authentication', () =>
    request(ctx.app.getHttpServer()).get('/api/v1/users/me').expect(401));
});

describe('POST /api/v1/users/me', () => {
  it('creates the profile and default preferences for a new user', async () => {
    const me = await ctx.newUser();
    const res = await request(ctx.app.getHttpServer())
      .post('/api/v1/users/me')
      .set('Authorization', `Bearer ${me.token}`)
      .send({ fullName: '  Kofi Boateng ' })
      .expect(201);
    expect(res.body.data).toMatchObject({
      id: me.id,
      email: me.email,
      fullName: 'Kofi Boateng',
    });
    const pref = await ctx.prisma.userPreference.findUnique({
      where: { userId: me.id },
    });
    expect(pref).toMatchObject({ defaultCurrency: 'GHS' });
    const chart = await ctx.prisma.ledgerAccount.count({
      where: { userId: me.id, isSystem: true },
    });
    expect(chart).toBe(10);
  });

  it('provisions the default categories (Tasks 3.1.1-3.1.2)', async () => {
    const me = await ctx.newUser();
    await request(ctx.app.getHttpServer())
      .post('/api/v1/users/me')
      .set('Authorization', `Bearer ${me.token}`)
      .send({})
      .expect(201);
    const income = await ctx.prisma.transactionCategory.findMany({
      where: { userId: me.id, type: 'INCOME' },
      orderBy: { name: 'asc' },
    });
    expect(income.map((c) => c.name)).toEqual(
      DEFAULT_INCOME_CATEGORIES.map((c) => c.name).sort((a, b) =>
        a < b ? -1 : a > b ? 1 : 0,
      ),
    );
    expect(income.every((c) => c.isDefault && c.isActive)).toBe(true);
    const expense = await ctx.prisma.transactionCategory.count({
      where: { userId: me.id, type: 'EXPENSE', isDefault: true },
    });
    expect(expense).toBe(DEFAULT_EXPENSE_CATEGORIES.length);
  });

  it('prevents duplicate profiles (409 DUPLICATE_OPERATION)', async () => {
    const me = await ctx.newUser();
    const send = () =>
      request(ctx.app.getHttpServer())
        .post('/api/v1/users/me')
        .set('Authorization', `Bearer ${me.token}`)
        .send({});
    await send().expect(201);
    const res = await send().expect(409);
    expect(res.body.error.code).toBe('DUPLICATE_OPERATION');
  });

  it('rejects ids and emails supplied in the body', async () => {
    const me = await ctx.newUser();
    const res = await request(ctx.app.getHttpServer())
      .post('/api/v1/users/me')
      .set('Authorization', `Bearer ${me.token}`)
      .send({ id: crypto.randomUUID(), email: 'spoof@example.com' })
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('validates profile fields', async () => {
    const me = await ctx.newUser();
    const res = await request(ctx.app.getHttpServer())
      .post('/api/v1/users/me')
      .set('Authorization', `Bearer ${me.token}`)
      .send({ fullName: '', avatarUrl: 'http://insecure.example/a.png' })
      .expect(400);
    expect(
      res.body.error.details.map((d: { field: string }) => d.field).sort(),
    ).toEqual(['avatarUrl', 'fullName']);
  });
});

describe('PATCH /api/v1/users/me', () => {
  const patch = (token: string, body: object) =>
    request(ctx.app.getHttpServer())
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  it('updates permitted profile fields', async () => {
    const me = await ctx.newUser();
    await ctx.prisma.user.create({
      data: { id: me.id, email: me.email, fullName: 'Old' },
    });
    const res = await patch(me.token, {
      fullName: 'Ivan',
      avatarUrl: 'https://cdn.example.com/a.png',
    }).expect(200);
    expect(res.body.data).toMatchObject({
      fullName: 'Ivan',
      avatarUrl: 'https://cdn.example.com/a.png',
    });
    const cleared = await patch(me.token, { avatarUrl: null }).expect(200);
    expect(cleared.body.data).toMatchObject({
      fullName: 'Ivan',
      avatarUrl: null,
    });
  });

  it('only ever changes the caller’s own profile', async () => {
    const me = await ctx.newUser();
    const other = await ctx.newUser();
    await ctx.prisma.user.createMany({
      data: [
        { id: me.id, email: me.email },
        { id: other.id, email: other.email, fullName: 'Other' },
      ],
    });
    await patch(me.token, { id: other.id, fullName: 'Hacked' }).expect(400);
    await patch(me.token, { fullName: 'Mine' }).expect(200);
    const untouched = await ctx.prisma.user.findUniqueOrThrow({
      where: { id: other.id },
    });
    expect(untouched.fullName).toBe('Other');
  });

  it('rejects non-editable fields such as email', async () => {
    const me = await ctx.newUser();
    await ctx.prisma.user.create({ data: { id: me.id, email: me.email } });
    await patch(me.token, { email: 'new@example.com' }).expect(400);
  });

  it('returns 404 when the profile does not exist', async () => {
    const me = await ctx.newUser();
    const res = await patch(me.token, { fullName: 'X' }).expect(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });
});
