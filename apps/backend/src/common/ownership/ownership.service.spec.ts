import { Prisma } from '../../generated/prisma/client.js';
import type { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { AppException } from '../exceptions/app.exception.js';
import { OWNED_RESOURCES, OwnershipService } from './ownership.service.js';

const USER = '11111111-1111-4111-8111-111111111111';
const ID = '22222222-2222-4222-8222-222222222222';

function setup(found: boolean, count = 0) {
  const delegate = {
    findFirst: vi.fn().mockResolvedValue(found ? { id: ID } : null),
    count: vi.fn().mockResolvedValue(count),
  };
  const prisma = Object.fromEntries(
    OWNED_RESOURCES.map((r) => [r, delegate]),
  ) as unknown as PrismaService;
  return { service: new OwnershipService(prisma), delegate };
}

describe('OwnershipService', () => {
  it.each(OWNED_RESOURCES)(
    'scopes the %s lookup to the authenticated user',
    async (resource) => {
      const { service, delegate } = setup(true);
      await service.assertOwned(resource, ID, USER);
      expect(delegate.findFirst).toHaveBeenCalledWith({
        where: { id: ID, userId: USER },
        select: { id: true },
      });
    },
  );

  it('throws RESOURCE_NOT_FOUND (404) for missing or foreign records', async () => {
    const { service } = setup(false);
    const error = await service
      .assertOwned('account', ID, USER)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AppException);
    expect(error).toMatchObject({ code: 'RESOURCE_NOT_FOUND' });
    expect((error as AppException).getStatus()).toBe(404);
  });

  it('requires every id in a batch to be owned (duplicates allowed)', async () => {
    const other = '33333333-3333-4333-8333-333333333333';
    await expect(
      setup(true, 2).service.assertAllOwned('account', [ID, other, ID], USER),
    ).resolves.toBeUndefined();
    await expect(
      setup(true, 1).service.assertAllOwned('account', [ID, other], USER),
    ).rejects.toBeInstanceOf(AppException);
  });

  it('covers every model that has a userId owner column', () => {
    // Internal/1:1 records that are never looked up by a client-supplied id.
    const internal = [
      'User',
      'UserPreference',
      'NotificationPreference',
      'AuditLog',
      'IdempotencyRecord',
    ];
    const withUserId = Object.values(Prisma.ModelName).filter((model) => {
      const fields = (Prisma as unknown as Record<string, unknown>)[
        `${model}ScalarFieldEnum`
      ] as Record<string, string> | undefined;
      return fields && 'userId' in fields && !internal.includes(model);
    });
    const asDelegates = withUserId.map(
      (m) => m.charAt(0).toLowerCase() + m.slice(1),
    );
    expect([...OWNED_RESOURCES].sort()).toEqual(asDelegates.sort());
  });
});
