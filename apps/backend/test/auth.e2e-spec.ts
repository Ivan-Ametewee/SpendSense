import { Controller, Get, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { generateKeyPair } from 'jose';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import {
  CurrentUser,
  CurrentUserId,
} from '../src/common/decorators/current-user.decorator.js';
import { configureApp } from '../src/app.setup.js';
import { SupabaseJwtVerifier } from '../src/modules/auth/supabase-jwt.verifier.js';
import type { SupabaseIdentity } from '../src/modules/auth/supabase-jwt.verifier.js';
import { createTestAuth } from './support/test-auth.js';

@Controller('auth-sample')
class ProtectedController {
  @Get()
  whoAmI(@CurrentUser() user: SupabaseIdentity) {
    return { id: user.id };
  }

  @Get('id')
  myId(@CurrentUserId() id: string) {
    return { id };
  }
}

describe('Authentication guard (e2e)', () => {
  let app: INestApplication<App>;
  let auth: Awaited<ReturnType<typeof createTestAuth>>;
  const userId = crypto.randomUUID();

  beforeAll(async () => {
    auth = await createTestAuth();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [ProtectedController],
    })
      .overrideProvider(SupabaseJwtVerifier)
      .useValue(auth.verifier)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  const url = '/api/v1/auth-sample';

  it('rejects a request without a token (401, API error format)', async () => {
    const res = await request(app.getHttpServer()).get(url).expect(401);
    expect(res.body).toMatchObject({
      success: false,
      error: { code: 'UNAUTHORIZED' },
    });
  });

  it('accepts a valid Supabase token', async () => {
    const token = await auth.sign(userId);
    const res = await request(app.getHttpServer())
      .get(url)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(res.body).toEqual({ id: userId });
  });

  it.each([
    [
      'an expired token',
      () =>
        auth.sign(userId, { expiresIn: Math.floor(Date.now() / 1000) - 60 }),
    ],
    [
      'a token signed by someone else',
      async () =>
        auth.sign(userId, { key: (await generateKeyPair('ES256')).privateKey }),
    ],
    ['garbage', () => Promise.resolve('not-a-jwt')],
  ])('rejects %s', async (_label, make) => {
    const token = await make();
    if (_label === 'an expired token')
      await new Promise((r) => setTimeout(r, 1100));
    const res = await request(app.getHttpServer())
      .get(url)
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
    expect(JSON.stringify(res.body)).not.toMatch(/ERR_JW/);
  });

  it('exposes the user id to controllers via @CurrentUserId()', async () => {
    const token = await auth.sign(userId);
    const res = await request(app.getHttpServer())
      .get(`${url}/id`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(res.body).toEqual({ id: userId });
  });

  it('keeps health endpoints public', () =>
    request(app.getHttpServer()).get('/api/v1/health').expect(200));
});
