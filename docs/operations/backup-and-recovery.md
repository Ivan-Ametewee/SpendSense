# Backup and recovery (Task 16.3.9)

## What holds state

| Store | What | Source of truth? | Recovery |
|---|---|---|---|
| Supabase Postgres, `public` schema | Ledger, transactions, plans, forecasts, coach history | **Yes** | Backups below |
| Supabase Postgres, `auth` schema | Sign-in identities (managed by Supabase) | Yes | Same backups (whole database) |
| Redis (Upstash) | Job queues only (Phase 9.2) | No | Nothing to restore; jobs are re-derived from the database |
| Phone (Drift) | Cached accounts/categories, unsynced entries | Only for unsynced entries | Cleared caches refill on next sign-in; unsynced entries stay queued on the phone until pushed |

The schema itself is in `apps/backend/prisma/migrations`, so an empty database can be rebuilt with `npx prisma migrate deploy`. Data is the only thing backups must cover.

## Backups

1. **Supabase managed backups.** Daily backups (and point-in-time recovery as an add-on) depend on the Supabase plan. Before launch, check the project's *Database → Backups* page. If the plan has no downloadable backups, rely on step 2.
2. **Own logical backup** (any plan), run from a machine with PostgreSQL client tools of the server's major version or newer:

   ```sh
   pg_dump "$DIRECT_URL" --format=custom --no-owner --no-privileges \
     --schema=public --schema=auth --file=spendsense-$(date +%F).dump
   ```

   Use `DIRECT_URL` (port 5432), not the pooled `DATABASE_URL`. Store dumps encrypted and off the machine. They contain every user's financial records.

## Restore

- **Into an empty database: full restore.**
  `pg_restore --no-owner --no-privileges -d "$TARGET_URL" spendsense-YYYY-MM-DD.dump`.
  This works with the ledger guards because pg_dump creates triggers *after* loading the data.
- **Never do a data-only restore into a migrated schema.** The ledger triggers refuse it: `journal_entries_guard` rejects inserting entries that are already POSTED, and `journal_lines_guard` rejects lines on them. These guards are what keep posted records immutable. Don't disable them to force a restore. Restore the whole dump into a fresh database instead.
- After restoring, run `npx prisma migrate status` against the target. It must say the database is up to date. Then call `GET /api/v1/health/ready`.
- **Verify the ledger.** For a few users, every account balance from `GET /accounts/:id` must equal the sum of its posted journal lines. Posted entries must balance (the deferred `journal_entries_posted_balanced` constraint checks this on every post).

## Drill (to do before launch)

Restore the latest dump into a throwaway Supabase project or a local Postgres. Run the checks above, and record the date and how long it took. A drill has not been done yet: this machine has no PostgreSQL client tools, and there is no scratch database.

## Things that are not backups

- **Reversals.** Mistakes in financial records are fixed by reversal or correction transactions, never by restoring a backup over live data.
- **Soft-deleted rows.** Archived rows stay in the database. Undoing a user's change is an API action, not a recovery.
