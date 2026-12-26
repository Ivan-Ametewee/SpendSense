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

describe('UserPreference', () => {
  it('defaults to GHS, Africa/Accra, no buffer and Monday', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const pref = await tx.userPreference.create({
        data: { userId: user.id },
      });
      expect(pref).toMatchObject({
        defaultCurrency: 'GHS',
        timezone: 'Africa/Accra',
        safetyBuffer: 0n,
        weekStartsOn: 1,
      });
    }));

  it('stores the safety buffer as an exact BigInt in minor units', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      const big = 9_007_199_254_740_993n; // beyond Number.MAX_SAFE_INTEGER
      await tx.userPreference.create({
        data: { userId: user.id, safetyBuffer: big, defaultCurrency: 'USD' },
      });
      const found = await tx.user.findUniqueOrThrow({
        where: { id: user.id },
        include: { preference: true },
      });
      expect(found.preference?.safetyBuffer).toBe(big);
      expect(found.preference?.defaultCurrency).toBe('USD');
    }));

  it('allows only one preference record per user', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      await tx.userPreference.create({ data: { userId: user.id } });
      await expect(
        tx.userPreference.create({ data: { userId: user.id } }),
      ).rejects.toThrow();
    }));

  it('is removed with its user', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      await tx.userPreference.create({ data: { userId: user.id } });
      await tx.user.delete({ where: { id: user.id } });
      expect(
        await tx.userPreference.count({ where: { userId: user.id } }),
      ).toBe(0);
    }));
});
