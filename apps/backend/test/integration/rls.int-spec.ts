import {
  createAccount,
  createTestClient,
  createUser,
  withRollback,
  type Tx,
} from './db-helpers.js';

const prisma = createTestClient();
afterAll(() => prisma.$disconnect());

/** Runs `fn` as a Supabase Data API role inside the current transaction. */
async function asRole<T>(
  tx: Tx,
  role: 'anon' | 'authenticated',
  fn: () => Promise<T>,
) {
  await tx.$executeRawUnsafe(`SET LOCAL ROLE ${role}`);
  try {
    return await fn();
  } finally {
    await tx.$executeRawUnsafe('RESET ROLE');
  }
}

describe('Row Level Security (direct Supabase access)', () => {
  it('has no policies, so Data API roles are denied by default', async () => {
    const policies = await prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM pg_policies WHERE schemaname = 'public'`;
    expect(policies[0]?.n).toBe(0);
  });

  it.each(['anon', 'authenticated'] as const)(
    'hides user-owned rows from the %s role',
    (role) =>
      withRollback(prisma, async (tx) => {
        const user = await createUser(tx);
        await createAccount(tx, user.id);
        const visible = await asRole(
          tx,
          role,
          () =>
            tx.$queryRaw<{ n: number }[]>`
            SELECT (SELECT count(*) FROM users)::int
                 + (SELECT count(*) FROM accounts)::int AS n`,
        );
        expect(visible[0]?.n).toBe(0);
      }),
  );

  it('blocks writes from the authenticated role', () =>
    withRollback(prisma, async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL ROLE authenticated');
      await expect(
        tx.$executeRaw`INSERT INTO users (id, email, updated_at)
          VALUES (gen_random_uuid(), 'rls@example.com', now())`,
      ).rejects.toThrow(/row-level security/);
    }));

  it('does not restrict the backend connection, which enforces ownership itself', () =>
    withRollback(prisma, async (tx) => {
      const user = await createUser(tx);
      await createAccount(tx, user.id);
      expect(await tx.account.count({ where: { userId: user.id } })).toBe(1);
    }));
});

describe('Internal database functions', () => {
  it.each([
    ['ledger_purge_allowed()', 'SELECT ledger_purge_allowed()'],
    [
      'journal_entry_assert_balanced(uuid)',
      'SELECT journal_entry_assert_balanced(gen_random_uuid())',
    ],
  ])('cannot be called by Data API roles: %s', (_name, sql) =>
    withRollback(prisma, async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL ROLE anon');
      await expect(tx.$queryRawUnsafe(sql)).rejects.toThrow(
        /permission denied/,
      );
    }),
  );
});
