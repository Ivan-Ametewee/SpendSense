import { ConfigService } from '@nestjs/config';
import { PrismaService } from './prisma.service.js';

describe('PrismaService', () => {
  const getOrThrow = vi
    .fn()
    .mockReturnValue('postgresql://u:p@localhost:5432/db');
  const config = { getOrThrow } as unknown as ConfigService;

  it('reads DATABASE_URL from config', () => {
    new PrismaService(config);
    expect(getOrThrow).toHaveBeenCalledWith('DATABASE_URL');
  });

  it('connects on module init', async () => {
    const service = new PrismaService(config);
    const connect = vi.spyOn(service, '$connect').mockResolvedValue();
    await service.onModuleInit();
    expect(connect).toHaveBeenCalledOnce();
  });

  it('disconnects on module destroy', async () => {
    const service = new PrismaService(config);
    const disconnect = vi.spyOn(service, '$disconnect').mockResolvedValue();
    await service.onModuleDestroy();
    expect(disconnect).toHaveBeenCalledOnce();
  });
});
