import { HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppException } from '../../src/common/exceptions/app.exception.js';
import { ErrorCode } from '../../src/common/exceptions/error-codes.js';
import { validateEnv } from '../../src/config/env.validation.js';
import { JournalService } from '../../src/modules/accounting/application/services/journal.service.js';
import {
  AI_MODEL_PROVIDER,
  type AIModelProvider,
} from '../../src/modules/ai-coach/domain/ai-model.js';
import { createApiApp } from './api-app.js';

/** Phase 16.3: duplicates, failed writes and dependencies that are down. */
const downModel: AIModelProvider = {
  complete: () =>
    Promise.reject(
      new AppException(
        ErrorCode.AI_PROVIDER_UNAVAILABLE,
        'The coach is unavailable right now. Please try again later.',
        HttpStatus.SERVICE_UNAVAILABLE,
      ),
    ),
};

// Readiness must report a Redis that can't be reached (Task 16.3.8). The
// config is handed in directly: ConfigModule has already read .env's
// REDIS_URL, so changing process.env here would not reach the app.
const deadRedisConfig = new ConfigService(
  validateEnv({ ...process.env, REDIS_URL: 'redis://127.0.0.1:1' }),
);
let ctx: Awaited<ReturnType<typeof createApiApp>>;
beforeAll(async () => {
  ctx = await createApiApp({
    overrides: [
      [AI_MODEL_PROVIDER, downModel],
      [ConfigService, deadRedisConfig],
    ],
  });
});
afterAll(() => ctx.close());
afterEach(() => vi.restoreAllMocks());

const http = () => request(ctx.app.getHttpServer());
type User = Awaited<ReturnType<typeof ctx.newUser>>;
const as = (u: User, r: request.Test) =>
  r.set('Authorization', `Bearer ${u.token}`);
const now = () => new Date().toISOString();

async function wallet() {
  const me = await ctx.newUser();
  await as(me, http().post('/api/v1/users/me')).send({}).expect(201);
  const create = async (name: string) =>
    (
      await as(me, http().post('/api/v1/accounts'))
        .send({
          name,
          accountType: 'CASH',
          currency: 'GHS',
          openingBalance: '100000',
        })
        .expect(201)
    ).body.data.id as string;
  const cash = await create('Cash');
  const spare = await create('Spare');
  const balance = async (id = cash) =>
    (await as(me, http().get(`/api/v1/accounts/${id}`)).expect(200)).body.data
      .balance;
  const expenses = () =>
    ctx.prisma.transaction.count({ where: { userId: me.id, type: 'EXPENSE' } });
  return { me, cash, spare, balance, expenses };
}

const expense = (accountId: string) => ({
  accountId,
  type: 'EXPENSE',
  amount: '2500',
  currency: 'GHS',
  transactionDate: now(),
});

describe('Duplicate financial requests (Task 16.3.5)', () => {
  it('records one expense when the same key arrives five times at once', async () => {
    const { me, cash, balance, expenses } = await wallet();
    const key = randomUUID();
    const body = expense(cash);
    const replies = await Promise.all(
      Array.from({ length: 5 }, () =>
        as(me, http().post('/api/v1/transactions'))
          .set('Idempotency-Key', key)
          .send(body),
      ),
    );
    expect(replies.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
    expect(new Set(replies.map((r) => r.body.data.id)).size).toBe(1);
    expect(await expenses()).toBe(1);
    expect(await balance()).toBe('97500');
  });
});

describe('Failed database transactions (Task 16.3.6)', () => {
  it('leaves nothing behind when posting fails mid-write, and the retry works', async () => {
    const { me, cash, balance, expenses } = await wallet();
    const journal = ctx.app.get(JournalService);
    vi.spyOn(journal, 'post').mockRejectedValueOnce(
      new Error('connection lost'),
    );
    const key = randomUUID();
    const body = expense(cash);
    const failed = await as(me, http().post('/api/v1/transactions'))
      .set('Idempotency-Key', key)
      .send(body)
      .expect(500);
    expect(failed.body.error.message).not.toContain('connection lost');
    expect(await expenses()).toBe(0);
    expect(
      await ctx.prisma.idempotencyRecord.count({
        where: { userId: me.id, key },
      }),
    ).toBe(0);
    expect(await balance()).toBe('100000');

    await as(me, http().post('/api/v1/transactions'))
      .set('Idempotency-Key', key)
      .send(body)
      .expect(201);
    expect(await expenses()).toBe(1);
    expect(await balance()).toBe('97500');
  });

  it('moves no money when a transfer fails mid-write', async () => {
    const { me, cash, spare, balance } = await wallet();
    const before = await ctx.prisma.journalEntry.count({
      where: { userId: me.id },
    });
    vi.spyOn(ctx.app.get(JournalService), 'post').mockRejectedValueOnce(
      new Error('boom'),
    );
    await as(me, http().post('/api/v1/transactions/transfers'))
      .set('Idempotency-Key', randomUUID())
      .send({
        sourceAccountId: cash,
        destinationAccountId: spare,
        amount: '40000',
        currency: 'GHS',
        transactionDate: now(),
      })
      .expect(500);
    expect(await balance(cash)).toBe('100000');
    expect(await balance(spare)).toBe('100000');
    expect(
      await ctx.prisma.journalEntry.count({ where: { userId: me.id } }),
    ).toBe(before);
    expect(
      await ctx.prisma.transaction.count({
        where: { userId: me.id, type: 'TRANSFER' },
      }),
    ).toBe(0);
  });
});

describe('AI provider downtime (Task 16.3.7)', () => {
  it('answers 503 with a plain message; the figures still work', async () => {
    const { me, cash } = await wallet();
    const res = await as(me, http().post('/api/v1/ai-coach/chat'))
      .send({ message: 'Will I run short?' })
      .expect(503);
    expect(res.body.error).toMatchObject({ code: 'AI_PROVIDER_UNAVAILABLE' });
    // The question is kept; no reply is made up.
    const roles = await ctx.prisma.aIMessage.findMany({
      where: { conversation: { userId: me.id } },
      select: { role: true },
    });
    expect(roles.map((m) => m.role)).toEqual(['USER']);

    await as(me, http().post('/api/v1/cash-flow/forecast'))
      .send({ horizonDays: 30 })
      .expect(201);
    await as(me, http().post('/api/v1/affordability/assess'))
      .send({
        purchaseAmount: '1000',
        currency: 'GHS',
        purchaseDate: now().slice(0, 10),
      })
      .expect(201);
    await as(me, http().post('/api/v1/transactions'))
      .set('Idempotency-Key', randomUUID())
      .send(expense(cash))
      .expect(201);
  });
});

describe('Redis downtime (Task 16.3.8)', () => {
  it('reports not ready, while requests keep working', async () => {
    const ready = await http().get('/api/v1/health/ready').expect(503);
    expect(ready.body.data ?? ready.body).toMatchObject({
      checks: { database: 'up', redis: 'down' },
    });
    await http().get('/api/v1/health').expect(200);
    const { me, cash, balance } = await wallet();
    await as(me, http().post('/api/v1/transactions'))
      .set('Idempotency-Key', randomUUID())
      .send(expense(cash))
      .expect(201);
    expect(await balance()).toBe('97500');
  });
});
