import request from 'supertest';
import { createApiApp } from './api-app.js';

let ctx: Awaited<ReturnType<typeof createApiApp>>;
beforeAll(async () => {
  ctx = await createApiApp();
});
afterAll(() => ctx.close());

async function userWithProfile() {
  const me = await ctx.newUser();
  await request(ctx.app.getHttpServer())
    .post('/api/v1/users/me')
    .set('Authorization', `Bearer ${me.token}`)
    .send({})
    .expect(201);
  return me;
}

const get = (token: string) =>
  request(ctx.app.getHttpServer())
    .get('/api/v1/preferences')
    .set('Authorization', `Bearer ${token}`);
const patch = (token: string, body: object) =>
  request(ctx.app.getHttpServer())
    .patch('/api/v1/preferences')
    .set('Authorization', `Bearer ${token}`)
    .send(body);

describe('GET /api/v1/preferences', () => {
  it('returns the saved preferences with money as a string', async () => {
    const me = await userWithProfile();
    const res = await get(me.token).expect(200);
    expect(res.body).toEqual({
      success: true,
      data: {
        defaultCurrency: 'GHS',
        timezone: 'Africa/Accra',
        safetyBuffer: '0',
        weekStartsOn: 1,
      },
    });
  });

  it('returns 404 before the profile is set up', async () => {
    const me = await ctx.newUser();
    await get(me.token).expect(404);
  });

  it('requires authentication', () =>
    request(ctx.app.getHttpServer()).get('/api/v1/preferences').expect(401));
});

describe('PATCH /api/v1/preferences', () => {
  it('updates currency, timezone, safety buffer and week start', async () => {
    const me = await userWithProfile();
    const res = await patch(me.token, {
      defaultCurrency: 'GHS',
      timezone: 'Europe/London',
      safetyBuffer: '9007199254740993',
      weekStartsOn: 0,
    }).expect(200);
    expect(res.body.data).toEqual({
      defaultCurrency: 'GHS',
      timezone: 'Europe/London',
      safetyBuffer: '9007199254740993',
      weekStartsOn: 0,
    });
    await get(me.token).expect(200, res.body);
  });

  it('rejects unsupported currencies with INVALID_CURRENCY', async () => {
    const me = await userWithProfile();
    const res = await patch(me.token, { defaultCurrency: 'USD' }).expect(400);
    expect(res.body.error.code).toBe('INVALID_CURRENCY');
  });

  it.each([
    ['an invalid timezone', { timezone: 'Mars/Olympus' }, 'timezone'],
    ['a negative safety buffer', { safetyBuffer: '-1' }, 'safetyBuffer'],
    ['a fractional safety buffer', { safetyBuffer: '10.5' }, 'safetyBuffer'],
    ['a numeric safety buffer', { safetyBuffer: 100 }, 'safetyBuffer'],
    ['an invalid week start', { weekStartsOn: 7 }, 'weekStartsOn'],
  ])('rejects %s', async (_label, body, field) => {
    const me = await userWithProfile();
    const res = await patch(me.token, body).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details[0].field).toBe(field);
  });

  it('rejects fields that are not preferences', async () => {
    const me = await userWithProfile();
    await patch(me.token, { userId: crypto.randomUUID() }).expect(400);
  });
});
