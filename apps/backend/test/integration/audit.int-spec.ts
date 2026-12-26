import { createTestClient, createUser, withRollback } from './db-helpers.js';

const prisma = createTestClient();
afterAll(() => prisma.$disconnect());

describe('AuditLog', () => {
  it('records actor, action, entity and timestamp', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const entityId = crypto.randomUUID();
      const log = await tx.auditLog.create({
        data: {
          userId: user.id,
          action: 'POST',
          entityType: 'Transaction',
          entityId,
          newValues: { status: 'POSTED' },
        },
      });
      expect(log).toMatchObject({
        userId: user.id,
        action: 'POST',
        entityType: 'Transaction',
        entityId,
      });
      expect(log.createdAt).toBeInstanceOf(Date);
    }));

  it('cannot be updated', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const log = await tx.auditLog.create({
        data: {
          userId: user.id,
          action: 'CREATE',
          entityType: 'Account',
          entityId: crypto.randomUUID(),
        },
      });
      await expect(
        tx.auditLog.update({
          where: { id: log.id },
          data: { action: 'DELETE' },
        }),
      ).rejects.toThrow(/append-only/);
    }));

  it('cannot be deleted', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const log = await tx.auditLog.create({
        data: {
          userId: user.id,
          action: 'LOGIN',
          entityType: 'User',
          entityId: user.id,
        },
      });
      await expect(
        tx.auditLog.delete({ where: { id: log.id } }),
      ).rejects.toThrow(/append-only/);
    }));
});
