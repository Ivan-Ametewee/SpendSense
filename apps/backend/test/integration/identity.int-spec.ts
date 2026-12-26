import { createTestClient, createUser, withRollback } from './db-helpers.js';

const prisma = createTestClient();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

afterAll(() => prisma.$disconnect());

describe('User', () => {
  it('stores users with UUID identifiers', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      expect(user.id).toMatch(UUID);
      expect(user.createdAt).toBeInstanceOf(Date);
    }));

  it('accepts an explicit Supabase Auth UUID as the id', () =>
    withRollback(prisma, async (tx) => {
      const id = crypto.randomUUID();
      const user = await tx.user.create({
        data: { id, email: `${id}@example.com` },
      });
      expect(user.id).toBe(id);
    }));

  it('rejects duplicate emails', () =>
    withRollback(prisma, async (tx) => {
      await createUser(tx, { email: 'dup@example.com' });
      await expect(
        createUser(tx, { email: 'dup@example.com' }),
      ).rejects.toThrow();
    }));
});
