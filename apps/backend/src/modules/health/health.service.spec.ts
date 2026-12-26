import { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { HealthService } from './health.service.js';

const redisMock = vi.hoisted(() => ({
  status: 'wait',
  on: vi.fn(),
  connect: vi.fn(),
  ping: vi.fn(),
  disconnect: vi.fn(),
}));

vi.mock('ioredis', () => ({
  Redis: vi.fn(function () {
    return redisMock;
  }),
}));

function setup(opts: { dbUp: boolean; redisUrl?: string }) {
  const prisma = {
    $queryRaw: opts.dbUp
      ? vi.fn().mockResolvedValue([{ '?column?': 1 }])
      : vi.fn().mockRejectedValue(new Error('connection refused')),
  } as unknown as PrismaService;
  const config = {
    get: vi.fn().mockReturnValue(opts.redisUrl),
  } as unknown as ConfigService;
  return new HealthService(prisma, config);
}

describe('HealthService.readiness', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    redisMock.status = 'wait';
    redisMock.connect.mockResolvedValue(undefined);
    redisMock.ping.mockResolvedValue('PONG');
  });

  it('is ok when the database is up and Redis is not configured', async () => {
    await expect(setup({ dbUp: true }).readiness()).resolves.toEqual({
      status: 'ok',
      checks: { database: 'up', redis: 'not_configured' },
    });
  });

  it('is ok when the database and Redis are up', async () => {
    const service = setup({ dbUp: true, redisUrl: 'redis://localhost:6379' });
    await expect(service.readiness()).resolves.toEqual({
      status: 'ok',
      checks: { database: 'up', redis: 'up' },
    });
    expect(redisMock.ping).toHaveBeenCalledOnce();
  });

  it('is unhealthy when the database is down', async () => {
    await expect(setup({ dbUp: false }).readiness()).resolves.toEqual({
      status: 'error',
      checks: { database: 'down', redis: 'not_configured' },
    });
  });

  it('is unhealthy when configured Redis is down', async () => {
    redisMock.ping.mockRejectedValue(new Error('ECONNREFUSED'));
    const service = setup({ dbUp: true, redisUrl: 'redis://localhost:6379' });
    await expect(service.readiness()).resolves.toEqual({
      status: 'error',
      checks: { database: 'up', redis: 'down' },
    });
  });

  it('closes the Redis client on shutdown', async () => {
    const service = setup({ dbUp: true, redisUrl: 'redis://localhost:6379' });
    await service.onModuleDestroy();
    expect(redisMock.disconnect).toHaveBeenCalledOnce();
  });
});
