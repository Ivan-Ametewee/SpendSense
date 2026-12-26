import { createTestClient, createUser, withRollback } from './db-helpers.js';

const prisma = createTestClient();
afterAll(() => prisma.$disconnect());

describe('Conversation and AIMessage', () => {
  it('lets a user have multiple conversations', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      await tx.conversation.createMany({
        data: [
          { userId: user.id, title: 'Can I afford a laptop?' },
          { userId: user.id, title: 'Rent planning' },
        ],
      });
      expect(await tx.conversation.count({ where: { userId: user.id } })).toBe(
        2,
      );
    }));

  it('returns messages in chronological order with explicit roles', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const conversation = await tx.conversation.create({
        data: { userId: user.id },
      });
      const base = new Date('2026-12-26T08:00:00Z').getTime();
      // Inserted out of order on purpose.
      await tx.aIMessage.createMany({
        data: [
          { role: 'ASSISTANT', content: 'Yes, comfortably.', offset: 2 },
          { role: 'USER', content: 'Can I spend GH₵200?', offset: 1 },
          { role: 'SYSTEM', content: 'Coach instructions', offset: 0 },
        ].map(({ offset, ...m }) => ({
          ...m,
          conversationId: conversation.id,
          createdAt: new Date(base + offset * 1000),
        })),
      });
      const messages = await tx.aIMessage.findMany({
        where: { conversationId: conversation.id },
        orderBy: { createdAt: 'asc' },
      });
      expect(messages.map((m) => m.role)).toEqual([
        'SYSTEM',
        'USER',
        'ASSISTANT',
      ]);
    }));

  it('rejects unknown roles', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const conversation = await tx.conversation.create({
        data: { userId: user.id },
      });
      await expect(
        tx.aIMessage.create({
          data: {
            conversationId: conversation.id,
            role: 'ADMIN' as never,
            content: 'x',
          },
        }),
      ).rejects.toThrow();
    }));
});
