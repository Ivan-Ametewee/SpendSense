import { createTestClient, createUser, withRollback } from './db-helpers.js';

const prisma = createTestClient();
afterAll(() => prisma.$disconnect());

describe('Notification', () => {
  it('belongs to a user and supports unread and read states', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const [bill, shortfall] = await Promise.all([
        tx.notification.create({
          data: {
            userId: user.id,
            type: 'UPCOMING_BILL',
            status: 'SENT',
            title: 'Rent due soon',
            message: 'Rent of GH₵1,500.00 is due on 1 Jan.',
          },
        }),
        tx.notification.create({
          data: {
            userId: user.id,
            type: 'CASH_SHORTFALL',
            status: 'SENT',
            title: 'You may run short',
            message: 'You may run short by GH₵250 around 24 Dec.',
          },
        }),
      ]);
      expect(bill.readAt).toBeNull();

      await tx.notification.update({
        where: { id: bill.id },
        data: { status: 'READ', readAt: new Date() },
      });
      const unread = await tx.notification.findMany({
        where: { userId: user.id, readAt: null },
      });
      expect(unread.map((n) => n.id)).toEqual([shortfall.id]);
    }));
});
