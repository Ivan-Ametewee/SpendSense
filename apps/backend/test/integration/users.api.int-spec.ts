import request from 'supertest';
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
