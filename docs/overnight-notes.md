# Overnight work log

## ❓ Questions for you (blocking)

_None yet._

## Morning summary

_(filled in at the end of the run)_

## Decisions (and why)

- **Cloud Supabase replaces the local Docker stack.** You created a cloud project. `apps/backend/supabase/config.jsonc` is kept: it's harmless, and the Supabase CLI can use it to link the project later.
- **The Prisma client is generated into `apps/backend/src/generated/prisma`** (gitignored). The production build only compiles `src/`. With the client outside `src/`, `nest build` failed (TS6059). Prisma's own guides use this location.
- **`PrismaService` connects in `onModuleInit` and disconnects in `onModuleDestroy`.** `app.enableShutdownHooks()` makes SIGTERM/SIGINT trigger the disconnect. With the pg driver adapter, `$connect()` doesn't open a socket until the first query, so the app still boots when the database is down. The readiness endpoint is what reports database health.
- **The readiness check (0.2.6) is written by hand rather than with `@nestjs/terminus`.** The API spec fixes the response shape (`{status, checks:{database, redis}}`), and terminus has its own format. Redis shows as `not_configured` when `REDIS_URL` is empty, which doesn't count as unhealthy. Each check times out after 3 s. Failures are logged on the server only; clients just see `up`/`down`.
- **`ioredis` was added now for the Redis readiness ping.** BullMQ needs it anyway. A proper `RedisModule` is Task 9.2.1.
- **Model names follow `database-schema.md`, not `tasks.md`.** The schema doc has the full model definitions and a different naming scheme: `Account`, not `FinancialAccount`; `TransactionCategory`, not `Category`; `FinancialCommitment`, not `Commitment`. Each task maps to the matching schema-doc model.
- **Timestamps use `@db.Timestamptz(3)` and date-only fields use `@db.Date`.** Schema doc §2.4 requires TIMESTAMPTZ. The model snippets in the doc leave this out, and Prisma's default is TIMESTAMP without a time zone, so I add it to every model.
- **Every migration ends with `ALTER TABLE … ENABLE ROW LEVEL SECURITY`.** Supabase serves the `public` schema through its Data API to anyone holding the anon key. Verified: the anon key now reads `[]` from `users` and its inserts are rejected with 401. The backend connects as the table owner, so RLS doesn't affect it. Your project also has Supabase's auto-RLS event trigger (`ensure_rls`); the explicit statements keep migrations correct without it.
- **⚠️ Never run `prisma migrate reset` on this database.** It drops the whole `public` schema, which would delete Supabase's `public.rls_auto_enable` function and break the `ensure_rls` trigger. To redo an uncommitted migration I drop only its tables and its `_prisma_migrations` row.
- **Integration tests (`npm run test:int`) run against the real dev database.** Each test runs inside a transaction that is always rolled back, so no test data is left behind. Unit and e2e tests still need no database.
- **`npm run prisma:migrate:dev` now also runs `prisma generate`.** Prisma 7's `migrate dev` no longer regenerates the client on its own.
- **`REDIS_URL` is empty in `.env`.** No Redis is running locally.

## Task log

| Task | Status | Commit / branch | Notes |
|---|---|---|---|
| 1.1.2 PostgreSQL connection | ✅ | (no code: `.env` only) | Prisma and pg both reach Supabase Postgres 17 (pooler 6543 and direct 5432) |
| 1.1.3 Prisma service | ✅ | f658ea4 | Real boot, query and close against Supabase verified |
| 0.2.6 Readiness endpoint | ✅ | 5f561ca | Live: 200 with the real database; 503 when Redis is configured but unreachable |
| 1.1.4 Migrations | ✅ | c11bd24 | Scripts and docs. First real migration generated and applied in 1.2.1; the shadow database works on Supabase |
| 1.2.1 User model | ✅ | (next commit) | `users` table, UUID ids, TIMESTAMPTZ, RLS; 3 integration tests |
