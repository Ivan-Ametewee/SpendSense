import { Prisma } from '../../src/generated/prisma/client.js';
import { createTestClient, createUser, withRollback } from './db-helpers.js';

const prisma = createTestClient();
afterAll(() => prisma.$disconnect());

describe('IdempotencyRecord', () => {
  it('associates a key with a user and operation', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const record = await tx.idempotencyRecord.create({
        data: {
          userId: user.id,
          key: crypto.randomUUID(),
          operation: 'transactions.create',
          requestHash: 'a'.repeat(64),
        },
      });
      expect(record).toMatchObject({
        operation: 'transactions.create',
        completedAt: null,
      });
      const done = await tx.idempotencyRecord.update({
        where: { id: record.id },
        data: {
          responseStatus: 201,
          responseBody: { success: true },
          completedAt: new Date(),
        },
      });
      expect(done.responseStatus).toBe(201);
    }));

  it('detects a duplicate key for the same user (P2002)', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const data = {
        userId: user.id,
        key: 'op-1',
        operation: 'transactions.create',
        requestHash: 'a'.repeat(64),
      };
      await tx.idempotencyRecord.create({ data });
      const error: unknown = await tx.idempotencyRecord
        .create({ data })
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(Prisma.PrismaClientKnownRequestError);
      expect((error as Prisma.PrismaClientKnownRequestError).code).toBe(
        'P2002',
      );
    }));

  it('allows the same key for different users', () =>
    withRollback(prisma, async (tx) => {
      const a = await createUser(tx);
      const b = await createUser(tx);
      const data = {
        key: 'op-1',
        operation: 'transactions.create',
        requestHash: 'a'.repeat(64),
      };
      await tx.idempotencyRecord.create({ data: { ...data, userId: a.id } });
      await tx.idempotencyRecord.create({ data: { ...data, userId: b.id } });
      expect(await tx.idempotencyRecord.count({ where: { key: 'op-1' } })).toBe(
        2,
      );
    }));
});
