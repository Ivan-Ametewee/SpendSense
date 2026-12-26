import { createTestClient } from './db-helpers.js';

const prisma = createTestClient();
afterAll(() => prisma.$disconnect());

describe('Database schema', () => {
  it('has an index leading with every foreign-key column', async () => {
    const unindexed = await prisma.$queryRaw<{ fk: string }[]>`
      SELECT c.conrelid::regclass::text || '.' || a.attname AS fk
      FROM pg_constraint c
      JOIN pg_attribute a
        ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
      WHERE c.contype = 'f'
        AND c.connamespace = 'public'::regnamespace
        AND NOT EXISTS (
          SELECT 1 FROM pg_index i
          WHERE i.indrelid = c.conrelid AND i.indkey[0] = c.conkey[1]
        )
      ORDER BY 1`;
    expect(unindexed.map((r) => r.fk)).toEqual([]);
  });

  it('has row level security enabled on every application table', async () => {
    const withoutRls = await prisma.$queryRaw<{ table: string }[]>`
      SELECT relname AS table FROM pg_class
      WHERE relnamespace = 'public'::regnamespace
        AND relkind = 'r'
        AND relname <> '_prisma_migrations'
        AND NOT relrowsecurity
      ORDER BY 1`;
    expect(withoutRls.map((r) => r.table)).toEqual([]);
  });

  it.each([
    ['transactions', 'transactions_user_id_transaction_date_idx'],
    ['journal_entries', 'journal_entries_user_id_entry_date_idx'],
    ['scheduled_events', 'scheduled_events_user_id_due_date_idx'],
    ['expected_income', 'expected_income_user_id_expected_date_idx'],
    [
      'financial_commitments',
      'financial_commitments_user_id_next_due_date_idx',
    ],
    ['forecasts', 'forecasts_user_id_created_at_idx'],
    ['notifications', 'notifications_user_id_status_created_at_idx'],
    ['conversations', 'conversations_user_id_updated_at_idx'],
  ])('indexes the main retrieval pattern on %s', async (table, index) => {
    const rows = await prisma.$queryRaw<{ indexname: string }[]>`
      SELECT indexname FROM pg_indexes
      WHERE schemaname = 'public' AND tablename = ${table}`;
    expect(rows.map((r) => r.indexname)).toContain(index);
  });
});
