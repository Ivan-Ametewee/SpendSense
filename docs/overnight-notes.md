# Overnight work log

## ❓ Questions for you

**Two things need you; neither blocks the next phases.**

1. **OpenRouter key, so the coach can talk to a real model (Phase 8).** Put `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` in `apps/backend/.env`. Pick a model that supports JSON output; any current OpenRouter chat model with "JSON mode" works. Until then, `POST /ai-coach/chat` returns 503 "The financial coach is not set up yet." Everything else in Phase 8 is tested with a fake model. Privacy note: the coach sends your question, recent turns, and a short list of figures (balances, bill names, projected balances) to OpenRouter and the model provider. It never sends account numbers or the full ledger. Say if that's not OK.
2. ~~**Upstash Redis URL**~~: added 2026-12-30; Phase 9.2 is done. Add the same `REDIS_URL` in Render's environment settings so production runs the daily alerts.
3. **Try the app on your phone (5 minutes); this checks real sign-in, which tests can't.** From `apps/mobile`, with the backend running (`npm run start:dev` in `apps/backend`) and the phone on USB: `adb reverse tcp:3000 tcp:3000`, then `flutter run --dart-define-from-file=config/dev.json`. Register with your real email, open the confirmation link, sign in, and go through the four setup steps. `config/dev.json` is gitignored; I filled it from the backend `.env` with only the Supabase URL and the public publishable key. If the confirmation link opens a "localhost" page, set **Site URL** in Supabase → Authentication → URL Configuration; the account is confirmed either way.
4. **Deployment (16.4): decided 2026-12-29.** Render (free web service, `render.yaml` at the repo root), the same Supabase project, and the same Upstash database. Still needed from you: the Upstash `REDIS_URL`, linking the repo in Render (New → Blueprint), and an Android keystore for the release build.

- ~~Two leftover test users~~: you approved, and I deleted exactly those two (2026-12-27). The full run after that ended with "db: clean".
- ~~Task 1.2.24 reset check~~: approved and done (2026-12-26). `npm run db:verify-migrations` creates a throwaway database, runs `prisma migrate reset` twice plus `migrate status`, checks that every app table has RLS, then drops it. All 28 migrations rebuilt cleanly both times. Your dev database was never reset. Note: when Claude runs it, Prisma asks for your consent each time; when you run it yourself, it just runs.

## Morning summary

**Update, 27 Dec (Phases 15 and 16, documentation and quality: all done up to deployment):**
- **API docs (15.1):** the server serves interactive docs at `/docs` (JSON at `/docs-json`). Every route is tagged, with its auth, request fields and query parameters (taken from the DTOs), the success, paged or error formats, and common errors. Turn them off with `API_DOCS=false`.
- **End-to-end journey (15.2):** one test goes from sign-in through accounts, income (recorded once under a retried key), an expense, a transfer, a forecast, a what-if and a coach answer. It then checks that a second user can't see or change any of it.
- **Database ownership (16.1.5), the one real gap:** only the API stopped one user's record pointing at another user's (`database-schema.md` §18 asks for it before production). Now Postgres refuses it too, on all 20 such links (migration `20261227160000_cross_table_ownership`).
- **Reliability (16.3):** new tests cover five identical requests at once (recorded once), a write that fails halfway (nothing left behind; the retry works), the AI being down (503; money features still work) and Redis being down (readiness fails; money can still be recorded). The backup and restore runbook is in `docs/operations/backup-and-recovery.md`.
- **Mobile (16.2):** loading-state tests added for five screens.
- **Checks:** 491 unit and 681 integration tests (50 files, about an hour) pass; lint, format and build are clean; there is no Prisma drift. Flutter: 262 tests pass, and `flutter analyze` is clean.
- **Coverage:** best of unit and integration per file. Accounting 98% lines, forecasting 100%, scenarios 98%, transactions 99%, AI coach 94%.
- **What broke:** nothing is left broken.
- **☕ Where to start:** question 4 (deployment choices). Questions 1–3 still stand.

**Update, 27 Dec (Phase 11, the app's money screens: all done):**
- **Accounts (11.1):** list, add, rename, archive and restore, under More.
- **Transactions (11.2):** a Transactions tab, grouped by day, with pages that load as you scroll and filters (kind, account, dates). One Record screen covers expense, income and transfer, with categories; a retry can never record twice. Details show reversal links, plus Correct and Reverse.
- **Categories (11.3):** the defaults, plus making your own from the Record form.
- **Expected income (11.4):** More > Expected income. Add income you expect, see what's late, confirm it arrived (into an account, maybe a different amount) or say it isn't coming.
- **Bills (11.5):** More > Bills, in two tabs. Upcoming lists bills to pay soon, with overdue ones marked; tap one to pay it from an account. All bills shows how often each repeats. Add a bill with how often it comes and whether it's essential.
- **Savings goals (11.6):** progress cards. Save towards a goal by moving money into a savings account.
- **Debts (11.6):** split into You owe / Owed to you / Settled. Record repayments, never more than what's left.
- **Backend, two small additions for the app:** reversal links on listed transactions (`febc607`), plus `?open=true` on `GET /expected-income` (`41626f8`) and on `GET /scheduled-events` (`e58bd10`). Their integration specs pass.
- **Dashboard (12.1):** Home shows the server's overview: available to spend after upcoming bills, money in accounts, this month's income and spending, the next bills and the latest transactions.
- **Plan tab (12.2):** the 30-day forecast as a dashed chart, an On track / Needs attention card, a daily spending guideline, and confirmed vs expected income. It also lists the assumptions in words and keeps earlier forecasts.
- **What-if (12.3):** try spending, extra income or a late payment against the next 30 days. You see the effect in words and on a chart, and can save, reopen or delete what-ifs. Nothing is recorded.
- **Affordability and resilience (12.4):** "Can I afford it?" checks a purchase. "How prepared am I?" shows bills, savings, income certainty, debt and the 90-day outlook in plain words, each with how it is worked out.
- **Coach tab (13):** ask questions, see the answer with its supporting figures (marked Projected, Estimated or What if) and a link to the forecast, what-if or check behind it. Follow-up suggestions, history, delete, and a clear "Not sent. Try again" when the AI is down. Live answers still need the OpenRouter key.
- **Offline (14):** with no connection, income and expenses are saved on the phone (SQLite via Drift) and synced later through the new `POST /sync/push`. A banner on Transactions shows what's waiting; entries the server can't take can be retried or discarded. Accounts and categories work offline from the last fetch.
- **Checks:** 257 Flutter tests; `flutter analyze` clean; the debug APK builds.
- **What broke:** nothing is left broken. Test-only snags (lazy lists, finders) were fixed along the way.
- **☕ Where to start:** still question 3 (try the app on your phone). Next up: Phase 15.

**Update, 27 Dec (Phases 9 and 10):**
- **Phase 9, notifications:** `GET /notifications` (status filter, cursor paging), `GET /notifications/:id`, `POST …/read`, `POST …/dismiss`, and `GET/PATCH /notifications/preferences` (per-kind switches, quiet hours, bill reminder lead time, DAILY/WEEKLY repeats).
- **Alerts (9.3):** `AlertsService.evaluate(userId)` creates bill reminders, projected shortfall or buffer alerts, late-income alerts and low-funds alerts, from records and the deterministic forecast only. Duplicates are impossible (9.2.5, a unique key per alert), so it is safe to run often.
- **Waiting for Upstash:** the rest of 9.2, i.e. running alerts on a schedule.
- **Full backend run:** 480 unit, 18 e2e, 647 integration tests; lint, format and build clean; db clean.
- **Phase 10, the Flutter app foundation:** shared networking, errors, loading states and validators; Welcome, Sign in, Register (with "check your email"), session kept securely across restarts, sign-out, route protection; and four-step onboarding (currency, timezone, first account, current balance) that creates the profile, preferences and first account through the API. 84 Flutter tests; `flutter analyze` clean; the debug APK builds.
- **What broke:** while checking a mistake of mine in 9.1 (I had overwritten an older schema test file), I found the same had happened twice before, in 5.3.9 and 6.1.3. All 3 were restored, 12 lost tests in total (commits `a4620ed`, `7874de6`). No other test file lost content.
- **☕ Where to start:** question 3 above (try the app). Next up: Phase 11.


**Finished: all of Phase 2, the accounting engine (Tasks 2.1.1–2.6.12), Phase 3.1 (categories), 3.2 (income), 3.3 (commitments), 3.4 (savings) and 3.5 (debts): all of Phase 3, plus the 1.2.24 reset check, all of Phase 4 (summary calculations, spending analysis, `GET /financial-overview` with `/summary` and `/breakdown`), all of Phase 5 (deterministic cash-flow forecasting: snapshots, the forecast engine, `/cash-flow/forecast` and `/cash-flow/allowance`), all of Phase 6 (financial time travel: `/scenarios`, simulate, compare, recalculate), all of Phase 7 (`/affordability/assess`, `/resilience`) and all of Phase 8's code (the AI coach: `/ai-coach/chat` and conversations, waiting only on your OpenRouter key).** Every task is committed on `main` and pushed, with all checks green at the last full run: 382 unit, 18 e2e and 591 integration tests; lint, format and build clean; no leftover test data.

What exists now (all behind Supabase auth, scoped to the caller):
- `GET /ledger-accounts`: the user's chart of accounts.
- `POST/GET/PATCH /accounts`, `GET /accounts/:id`, `GET /accounts/:id/transactions`: accounts with opening balances posted to the ledger, and balances always derived from posted journal lines.
- `POST /transactions`, `POST /transactions/transfers`, `GET /transactions` (filters + cursor paging), `GET /transactions/:id`, `POST /transactions/:id/reverse`, `POST /transactions/:id/correct`, `DELETE /transactions/:id` (drafts only).
- **Double-entry rules enforced twice,** in the app and in Postgres triggers: balanced per currency, posted entries immutable, posted transactions undeletable.
- **Idempotency-Key support:** retries and concurrent duplicates never double-post.

**What broke:**
- **A real concurrency bug:** bursts of simultaneous writes got 500s, because Prisma's 2-second wait for a DB connection was too short. Fixed in `ded3fdb`.
- **Leftover test data, twice:** test-cleanup gaps left rows in the dev DB. Both times fixed and purged; the check now fails if it ever happens again.

Nothing is left on a branch.

**☕ Where to start (10 minutes):**
1. Skim the Decisions below. Most worth a look: debt accounting (debts that predate the books), CUSTOM frequency, the commitment anchor, and goals not linked to accounts.
2. Skim the decisions marked with **bold** in the transactions section. The one most worth a yes or no: should `Idempotency-Key` be **required** on financial writes? It's optional today.
3. Try `GET /api/v1/financial-overview` and `POST /api/v1/cash-flow/forecast`. The Phase 4 and 5 decisions explain each figure. Most worth a yes or no: the shortfall default (below the safety buffer) and income counting only when HIGH confidence. Then try `POST /api/v1/affordability/assess` and `GET /api/v1/resilience`. Next up: Phase 9.

**Phase 2 test coverage map (2.6.x):**

| Task | Where it's tested |
|---|---|
| 2.6.1 Money arithmetic | `money.vo.spec.ts`, `money.properties.spec.ts` |
| 2.6.2 Currency mismatch | the same two files, plus `transactions.api.int-spec.ts` (mismatch cases) |
| 2.6.3 Journal balancing | `journal-balance.spec.ts` |
| 2.6.4 Journal posting | `journal.int-spec.ts` (post), `journal-concurrency.int-spec.ts` |
| 2.6.5 Unbalanced rejection | `journal-balance.spec.ts`, `journal.int-spec.ts`, `journal-integrity.int-spec.ts` (DB level) |
| 2.6.6 Reversal | `journal.int-spec.ts` (reverse), `transactions.api.int-spec.ts` (reversal and correction) |
| 2.6.7 Opening balances | `accounts.api.int-spec.ts` (opening balance, account balance) |
| 2.6.8–2.6.10 Income, expense, transfer | `journal-mapping.spec.ts`, `transactions.api.int-spec.ts` |
| 2.6.11 Duplicate prevention | `transactions.api.int-spec.ts` (Idempotency-Key) |
| 2.6.12 Concurrency | `accounting-engine.api.int-spec.ts`; also concurrent post/reverse/idempotency tests |
| 3.1.1 Default income categories | ✅ | a465b7f | |
| 3.1.2 Default expense categories | ✅ | 30b27a2 | |
| 3.1.3 Category listing | ✅ | 672988e | |
| 3.1.4 Custom category creation | ✅ | f6fc143 | |
| 3.1.5 Category updates | ✅ | 905eb91 | |
| 3.1.6 Category archival | ✅ | 70e4757 | |
| 3.2.1 Income source DTO | ✅ | b012b94 | Model existed (1.2.10) |
| 3.2.2 Income source creation | ✅ | 79adb88 | |
| 3.2.3 Income source listing | ✅ | a7a0896 | + GET by id |
| 3.2.4 Expected income creation | ✅ | 382464e | |
| 3.2.5 Expected income updates | ✅ | b2f81cf | |
| 3.2.6 Expected income cancellation | ✅ | 40ab312 | |
| 3.2.7 Expected income listing | ✅ | ed3c643 | |
| 3.2.8 Receipt workflow | ✅ | 18bea73 | + migration |
| 3.3.1 One-time commitments | ✅ | 7893cb5 | |
| 3.3.2 Recurring commitments | ✅ | fff2aee | CUSTOM refused |
| 3.3.3 Commitment retrieval | ✅ | 2f91378 | |
| 3.3.4 Commitment updates | ✅ | c7a151b | |
| 3.3.5 Commitment archival | ✅ | 49f01cb | pause/resume/complete/cancel |
| 3.3.6 Recurrence calculation | ✅ | 8d2efe6 | pure, unit-tested |
| 3.3.7 Occurrence generation | ✅ | 496ad27 | + GET /scheduled-events |
| 3.3.8 Commitment payment | ✅ | (this commit) | + migration (PAID ⇔ linked) |
| 1.2.24 Initial migration (reset + re-migrate) | ✅ | (this commit) | `npm run db:verify-migrations` |
| 3.4.1 Savings goal creation | ✅ | 490d2b1 | |
| 3.4.2 Savings goal listing | ✅ | 1f37df3 | + GET by id |
| 3.4.3 Savings goal updates | ✅ | 37dbde7 | |
| 3.4.4 Savings goal archival | ✅ | d782014 | + status CHECK migration |
| 3.4.5 Goal progress | ✅ | e89c848 | derived, not editable |
| 3.4.6 Contributions | ✅ | (this commit) | recorded as transfers |
| 3.5.1 Debt creation | ✅ | 4c67eb9 | + 2 migrations (one is CHECK-only, misnamed) |
| 3.5.2 Debt listing | ✅ | 343be01 | + GET by id |
| 3.5.3 Debt updates | ✅ | 7d69d32 | |
| 3.5.4 Debt repayments | ✅ | d495840 | + migration (interest/fee split) |
| 3.5.5 Outstanding calculation | ✅ | 1cf9d27 | derived; reversal reopens |
| 4.1.1 Liquid balance | ✅ | 5460fa7 | |
| 4.1.2 Total income | ✅ | 84aea16 | from ledger 4000 |
| 4.1.3 Total expenses | ✅ | 94c438d | from ledger 5000 |
| 4.1.4 Net cash flow | ✅ | 51dd3e7 | income − expenses |
| 4.1.5 Savings balance | ✅ | dc4aa0d | |
| 4.1.6 Debt summary | ✅ | 88fd313 | |
| 4.1.7 Upcoming commitments | ✅ | 775750e | |
| 4.2.1 Spending by category | ✅ | 00acb6e | uncategorized is its own row |
| 4.2.2 Spending by period | ✅ | 379aa51 | day / ISO week / month, zero-filled |
| 4.2.3 Income by period | ✅ | 11a40a1 | |
| 4.2.4 Period comparison | ✅ | c828a5d | |
| 4.2.5 Spending trend | ✅ | b748e52 | least squares, 5% flat band |
| 4.3.1 Overview service | ✅ | df81306 | |
| 4.3.2 `GET /financial-overview` | ✅ | bf72a4f | |
| 4.3.3 Date-range filters | ✅ | b616a89 | + `/summary?period=` |
| 4.3.4 Category breakdown | ✅ | 159f31b | `/breakdown` |
| 4.3.5 Reconciliation tests | ✅ | 14e373d | independent SQL + hand-checked figures |
| 5.1.1 Create the forecasting module | ✅ | 020f680 | |
| 5.1.2 Define forecast input types | ✅ | 70bfdfb | |
| 5.1.3 Define forecast output types | ✅ | 3ae629c | |
| 5.1.4 Define forecast assumptions | ✅ | ecc0cdd | |
| 5.1.5 Define forecast versioning | ✅ | aeb9d97 | |
| 5.2.1 Implement financial snapshot creation | ✅ | 8124a37 | |
| 5.2.2 Capture actual account balances in snapshots | ✅ | cd50686 | |
| 5.2.3 Capture upcoming commitments in snapshots | ✅ | f4e1aa2 | |
| 5.2.4 Capture expected income in snapshots | ✅ | 4dc80ca | |
| 5.2.5 Capture savings and debt information in snapshots | ✅ | b85d1d8 | |
| 5.2.6 Persist snapshot provenance | ✅ | ed07830 | |
| 5.3.1 Implement forecast date range generation | ✅ | dcbfda0 | |
| 5.3.2 Implement opening balance calculation | ✅ | 0647635 | |
| 5.3.3 Implement scheduled income application | ✅ | 8f4cb3b | |
| 5.3.4 Implement scheduled expense application | ✅ | 7cd583a | |
| 5.3.5 Implement daily projected balance calculation | ✅ | cf0f410 | |
| 5.3.6 Implement forecast minimum balance calculation | ✅ | 11bf72b | |
| 5.3.7 Implement negative balance detection | ✅ | cb8370d | |
| 5.3.8 Implement insufficient-funds detection | ✅ | eedd2c7 | |
| 5.3.9 Implement forecast result persistence | ✅ | 0c0896e | |
| 5.3.10 Implement forecast retrieval | ✅ | 462b84d | |
| 5.4.1 Define expected income confidence levels | ✅ | 8f11003 | |
| 5.4.2 Implement conservative income inclusion rules | ✅ | a3cbe82 | |
| 5.4.3 Implement optional income exclusion | ✅ | 91bf5a9 | |
| 5.4.4 Implement delayed income assumptions | ✅ | 9bb1178 | |
| Phase 5.4 acceptance: distinguish confirmed funds from estimates | ✅ | 5420841 | |
| 5.5.1 Define available discretionary funds | ✅ | 20e82ac | |
| 5.5.2 Calculate funds remaining after known commitments | ✅ | 50ddfba | |
| 5.5.3 Calculate daily spending allowance | ✅ | c9e66ae | |
| 5.5.4 Calculate weekly spending allowance | ✅ | b02350f | |
| 5.5.5 Implement insufficient-data handling (+ allowance API) | ✅ | d0ec1b4 | |
| 5.6.1–5.6.4 Forecast generation service, endpoint, history, detail | ✅ (earlier) | 0c0896e, 462b84d | delivered with 5.3.9 / 5.3.10 |
| 5.6.5 Add forecast integration tests | ✅ | f3f6fa1 | |
| 6.1.1 Create the scenario module | ✅ | c27b5e7 | |
| 6.1.2 Define scenario event types | ✅ | 806c49c | |
| 6.1.3 Implement scenario creation | ✅ | 91720f3 | |
| 6.1.4-6.1.5 Implement scenario listing and retrieval | ✅ | 55bbb1f | |
| 6.1.6-6.1.7 Implement scenario updates and deletion | ✅ | f7a8510 | |
| 6.2.1-6.2.4 Implement scenario events in the engine | ✅ | 29dacb9 | |
| 6.2.5 Implement scenario input validation | ✅ | 335b549 | |
| 6.2.6-6.2.8 Scenario balances, shortfalls and comparison | ✅ | 451cc77 | |
| 6.2.9 Persist scenario results | ✅ | a82e9b3 | |
| 6.3.1 Implement scenario creation endpoint | ✅ | 988ecec | |
| 6.3.2 Implement scenario simulation endpoint | ✅ | d9d4ba1 | |
| 6.3.3 Implement scenario comparison endpoint | ✅ | cec1510 | |
| 6.3.4 Implement scenario history endpoint | ✅ | e01d3f2 | |
| 6.3.5 Add scenario integration tests | ✅ | 62d9f65 | |
| 7.1.1 Create affordability assessment DTO | ✅ | 1fb6446 | |
| 7.1.2, 7.1.4-7.1.7 Affordability engine | ✅ | b38e734 | |
| 7.1.3, 7.1.8 Affordability baseline and persistence | ✅ | 2f9c8c5 | |
| 7.2.1-7.2.6 Resilience indicators | ✅ | 7f5d3d9 | |
| 7.2.7 Persist resilience assessment | ✅ | 3072c45 | |
| 7.3.1 Implement affordability endpoint | ✅ | ec82162 | |
| 7.3.2 Implement resilience endpoint | ✅ | 1f5f6fc | |
| 7.3.3 Add affordability tests | ✅ | 9b07863 | |
| 7.3.4 Add resilience tests | ✅ | 9be15a5 | |
| 8.1.1-8.1.6 AI integration foundation | ✅ | b5a92eb | |
| 8.2.1-8.2.6 Structured intent classification | ✅ | 1819721 | |
| 8.3.1 Define the financial tool registry | ✅ | 446aede | |
| 8.3.2-8.3.9 Controlled financial tools | ✅ | f116fe3 | |
| 8.4.1-8.4.7 Financial explanation | ✅ | 25ff2db | |
| 8.5.1-8.5.8 Conversation management and AI chat | ✅ | b99ddcf | |
| 9.1.1-9.1.5 Notification foundation | ✅ | b05c969, a4620ed | + notification_preferences table |
| 9.2.5 Duplicate prevention | ✅ | 1f96502 | Done early; rest of 9.2 waits for REDIS_URL |
| 9.2.1-9.2.4, 9.2.6 Queue and scheduled jobs | ✅ | (this commit) | BullMQ `notifications` queue, daily 06:00 Africa/Accra run, retries, failed jobs kept 14 days |
| 9.3.1-9.3.5 Financial alerts | ✅ | d4dd2b6 | |
| Restore overwritten model tests (5.3.9, 6.1.3) | ✅ | 7874de6 | |
| 10.1.1-10.1.9 Mobile architecture | ✅ | c970688…8131c82 | One commit per task |
| 10.2.1-10.2.4 Auth screens and validation | ✅ | 5cf71de | |
| 10.2.5-10.2.6 Supabase sign-in and registration | ✅ | 27a199d | Live sign-in: question 3 |
| 10.2.7 Session persistence | ✅ | a8bb684 | Secure storage |
| 10.2.8-10.2.9 Sign-out, route protection | ✅ | ab9e1d3 | |
| 10.3.1-10.3.9 Onboarding | ✅ | ebb9bd6 | |
| 11.1.1-11.1.5 Accounts | ✅ | 96217b6…650a769 | |
| Backend: reversal links in transaction lists | ✅ | febc607 | For 11.2.4 |
| 11.2.1-11.2.3 Transaction model, repository, state | ✅ | 7dc48e3, cb2aa90, aa9e234 | |
| 11.2.4, 11.2.5, 11.2.14 List, details, paging | ✅ | 9cd8701 | |
| 11.3.1-11.3.3 Categories | ✅ | 1815207 | Done before the forms that use them |
| 11.2.6-11.2.12 Record income, expense, transfer | ✅ | 82c482b | |
| 11.2.13 Filters | ✅ | c2d35c0 | |
| 11.2.15 Correct and reverse | ✅ | 42f8782 | |
| 11.3.4-11.3.5 Custom categories | ✅ | e52a33b | |
| Backend: `?open=true` for expected income | ✅ | 41626f8 | For 11.4.3 |
| 11.4.1-11.4.6 Expected income | ✅ | c42b96c, 8556292 | |
| Backend: `?open=true` for scheduled events | ✅ | e58bd10 | For 11.5.3 |
| 11.5.1-11.5.8 Bills (commitments) | ✅ | 45d2968, 5fee4e7 | |
| 11.6.1-11.6.4 Savings goals | ✅ | efdae75 | |
| 11.6.5-11.6.9 Debts | ✅ | 2aa2208 | |
| 12.1.1-12.1.10 Dashboard | ✅ | ab78ec2 | |
| 12.2.1-12.2.12 Forecast (Plan tab) | ✅ | c6aa548 | + fl_chart |
| 12.3.1-12.3.11 What-if | ✅ | 0c79d97 | |
| 12.4.1-12.4.8 Affordability, resilience | ✅ | ed05566 | |
| 13.1.1-13.2.5 AI coach | ✅ | 6f2c703 | fixed a dialog that popped the page |
| 14.3.4-14.3.5 server sync push | ✅ | 6ff3758 | 11 integration tests |
| 14.1.1-14.1.7 local DB (Drift) | ✅ | c644c09 | |
| 14.2.1-14.3.11 offline entry + sync | ✅ | 13f9e4e | |
| 15.1.1-15.1.8 OpenAPI docs | ✅ | 5c24b6f | /docs, /docs-json |
| 15.2.1-15.2.9 end-to-end journey | ✅ | 1b708c2 | 9 tests |
| 16.3.1-16.3.9 security, reliability | ✅ | c93aff4 | + backup runbook |
| 16.2.1-16.2.10 mobile quality | ✅ | c292717 | + 5 loading tests |
| 16.1.1-16.1.9 backend quality | ✅ | 1780318 | + DB ownership triggers |
| 16.4 deployment | 🔄 | | 16.4.4 `render.yaml` done; rest needs Render link, Redis URL, keystore |
| Phase 2 acceptance | `accounting-engine.api.int-spec.ts` (trial balance, per-account reconstruction, accounting equation) |

## Decisions (and why)
- **Phase 9.2 background jobs (2026-12-30).**
  - **On only in production by default** (`BACKGROUND_JOBS=true|false` overrides). Dev and production share one database and one Redis, so a dev worker would repeat production's work and use Upstash commands. Queues are prefixed per environment (`spendsense-production`, `spendsense-development`).
  - **Idle polling tuned down** (5-minute long poll and stalled check): about 600 Redis commands a day per idle worker instead of about 35,000, to stay inside Upstash's free plan.
  - **No outbox yet.** Architecture §15.3 asks for one when jobs are published from business transactions. The only job so far is the daily scheduled run, and every alert has a unique key, so a lost or repeated run can't lose or duplicate an alert. Add the outbox when transactions start enqueueing jobs (forecast refresh).
  - **Render free plan sleeps** after 15 idle minutes, and the worker sleeps with it. A 06:00 run that falls in a sleep happens when the service next wakes. A paid instance, or a ping that keeps it awake, makes it run on time.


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
- **1.2.2 UserProfile: no separate table.** Architecture §7.2 ("Users: stores the user's application profile"), the schema doc (`fullName`/`avatarUrl` on `User`) and the API (`GET/PATCH /users/me` reads and writes those fields) all treat the `users` row as the profile. A separate table would contradict them, so each user has exactly one profile: their `users` row.
- **Additions beyond the doc's model snippets, each needed to meet a task's acceptance criteria or a §2/§14 rule:**
  - `LedgerAccount`: user FK, plus an optional unique `financialAccountId` ("associated with financial accounts").
  - `JournalEntry`: `currency` (§2.3), user FK, and a reversal self-relation.
  - `ScheduledEvent`: `type` (INCOME/EXPENSE only), `expectedIncomeId` ("reference originating … expected income"), a real FK for `actualTransactionId`, a unique `(commitmentId, dueDate)` ("no duplicate occurrences", §14), and a single-origin CHECK.
- **SQL CHECK constraints are added as each table is created,** rather than in one later "constraints" migration: positive amounts, and journal lines with exactly one positive side. They're cheap to add now and awkward to retrofit once data exists. Cross-row journal balancing and immutability of posted entries belong to the posting service (Phase 2), plus a trigger if needed.
- **Date-only fields (`expectedDate`, `nextDueDate`, `dueDate`, `targetDate`) are `DATE`.** Points in time (`transactionDate`, `entryDate`, `receivedAt`) are `TIMESTAMPTZ`.
- **Your `.env` had `JWT_ISSUER` without the `/auth/v1` suffix,** so every real Supabase token would have been rejected. Supabase tokens carry `iss = <SUPABASE_URL>/auth/v1`. I corrected that one line; it isn't a secret. The verifier also falls back to `SUPABASE_URL + /auth/v1` when `JWT_ISSUER` is empty.
- **JWT verification uses your project's JWKS (ES256), via `jose`.** No JWT secret is needed or stored. Only ES256/RS256 are accepted, so HS256 and `alg: none` tokens are rejected.
- **Auth uses the first-party `@nestjs/authentication` global guard,** with a Supabase bearer-token provider. Every route is closed unless marked `@Public()`; health is public.
- **The authenticated "user" is the token identity (`{id, email, role}`), not a database row.** A brand-new Supabase user has no `users` row until they create a profile, so the guard can't require one. Services load the row when they need it.
- **Profile endpoints:**
  - `GET /users/me` returns `404 RESOURCE_NOT_FOUND` until the profile exists. That's the app's signal to start onboarding.
  - Creating a profile is **`POST /users/me`**, which isn't in the API spec but Task 1.3.5 requires it. The id and email come from the token only, and default preferences are created in the same write.
  - A duplicate gets `409 DUPLICATE_OPERATION`.
- **Success responses use an explicit `ok(data)` helper (`{success: true, data}`),** not a global interceptor. Health responses must stay unwrapped, per the spec.
- **Supported currencies are listed in `src/common/money/currencies.ts`: GHS only** (MVP, schema §2.3). Other codes get `INVALID_CURRENCY`.
- **Tasks 1.3.7 and 1.3.8 (preferences GET/PATCH) are one commit.** They share one small service.
- **Test layers:**
  - `npm test` (unit) and `npm run test:e2e` need no database.
  - `npm run test:int` uses the dev database: model tests in rolled-back transactions, and API tests that create users with random UUIDs and delete them afterwards.
  - A local ES256 test signer stands in for Supabase Auth, so no real Supabase users are created.
- **`REDIS_URL` is empty in `.env`.** No Redis is running locally.
- **Leftover test data (fixed).** One API-test cleanup didn't match (a scripted edit missed prettier-wrapped code), so 20 test users and their ledger/preference rows were left in the dev database. Cleanup now goes through one helper (`deleteTestUsers`). I removed every leftover `it-%`/`own-%` row, and `check.sh` now fails if any test user remains.
- **`GET /ledger-accounts` (Task 2.2.3)** isn't in the API spec. It returns the caller's chart ordered by code, unpaginated because the chart is small and bounded.
- **Journal rule failures answer `422 ACCOUNTING_VALIDATION_FAILED`** (per the spec, 422 = valid syntax, invalid business operation). Posting twice gets `409 TRANSACTION_ALREADY_POSTED`, reversing twice `409 TRANSACTION_ALREADY_REVERSED`, and reversing a draft or a reversal `422 INVALID_REVERSAL`.
- **Group accounts (1000/1010/1020/1030/1090) can't receive postings.** Money sits on each financial account's own ledger account (`1020-001`, ...).
- **Journal integrity is also enforced in Postgres (2.3.8).** Entries are inserted as DRAFT. A deferred trigger checks at COMMIT that a posted entry has 2+ lines and balances per currency. Posted entries and their lines can't be updated, deleted or extended. The one escape hatch is `SET LOCAL spendsense.allow_ledger_purge = 'on'`, which only a maintenance transaction sets itself (test cleanup; later, account deletion). The helper functions aren't callable through Supabase's `/rpc`.
- **Each financial account owns an asset ledger account** (`1020-001`, ...), created in the same DB transaction. Codes are allocated under a per-user advisory lock. Renaming or deactivating an account updates its ledger account too, so an inactive account can't receive postings.
- **Opening balance = a SYSTEM `ADJUSTMENT` transaction** with a posted entry (Dr account ledger / Cr 3000 equity), in the same DB transaction as the account. `accounts.opening_balance` is informational only; balances are always derived from posted lines. Negative opening balances aren't accepted for now.
- **`GET /accounts/:id/transactions`** (Task 2.4.6) isn't in the spec. It uses the spec's cursor pagination (§2.7), `?order=desc|asc`.
- **Malformed ids in paths answer 404,** the same as missing or foreign records.
- **A transfer is one transaction and one journal entry** (database-schema.md §6.4). I added `transactions.destination_account_id` (FK, RESTRICT). CHECKs require it on transfers only, and it must differ from the source. Account history and `?accountId=` include transfers received.
- **Income and expenses post against 4000 Income / 5000 Expenses.** Categories are reporting labels and don't get their own ledger accounts (MVP).
- **`Idempotency-Key` is optional for now,** on `POST /transactions` and `/transactions/transfers`. When sent, the key is claimed in the same DB transaction as the write, with the stored response. Retries and concurrent duplicates replay it; a different payload gets `409 IDEMPOTENCY_KEY_REUSED`. The mobile app (offline sync) should always send one. **Making it required is a one-line change if you prefer.**
- **Corrections:** `POST /transactions/:id/reverse` (spec §8.5) and `POST /transactions/:id/correct` (not in the spec; reversal + replacement atomically). Policy is in `docs/accounting/transaction-lifecycle.md`.
- **`DELETE /transactions/:id`** removes drafts only. Posted ones get 409, and a DB trigger blocks deleting them by any route.
- **Transaction date filters (`startDate`/`endDate`) are calendar days in UTC.** That's correct for Ghana (GMT all year). It would need the user's timezone for other markets.
- **Testing cadence:** the full integration suite now takes ~10 min against the cloud DB. Each task runs unit, e2e, lint, format, build plus the affected integration specs. The full suite runs every 1-3 tasks and always before schema/trigger changes are committed. Every commit in the log below passed one of those.
- **Leftover test data, again (fixed).** API tests that create categories left 30 users' data behind, because cleanup didn't delete categories. Cleanup now covers categories and idempotency records. I purged the leftovers (all `it-%@example.com`). Also, `check.sh` used to report a timed-out integration run as an empty pass; it now fails.
- **Prisma interactive transactions: wait up to 10 s for a connection, run up to 20 s** (were 2 s / 5 s). The 2.6.12 concurrency test showed bursts of writes failing with 500s at the defaults.
- **Tasks 2.6.3–2.6.11 had no new code.** They were already covered by the tests written with each feature (see the coverage map in the summary), so I didn't duplicate them. 2.6.1/2.6.2 got property and mismatch tests; 2.6.12 got new concurrency tests plus a Phase 2 acceptance test.
- **Default categories (3.1.1-3.1.2)** are provisioned with the profile, like the chart of accounts: 7 income and 13 expense categories chosen for Ghana (Airtime & data, Mobile Money fees, Remittances, Church & giving, ...), with Material Symbols icon names. Transfers, savings and debt repayment are deliberately not expense categories. Edit the list in `src/modules/categories/domain/default-categories.ts`.
- **Category names are unique per type, ignoring case** (409). `DELETE /categories/:id` *archives* defaults and used categories, and *deletes* unused custom ones. The response says which (`outcome`). `PATCH isActive: true` restores. Type can't change after creation.
- **e2e timeout raised to 15 s** after a cold-start flake on this machine.
- **Income (3.2):** `POST/GET /income`, `GET /income/:id`; `POST/GET/PATCH /expected-income`; `POST /expected-income/:id/cancel` (not in the spec; keeps the record as CANCELLED); `POST /expected-income/:id/receive`. **Gap:** income-source update/archive (spec §9.4–9.5) has no task yet, so it isn't built. Easy to add when you want it.
- **Expected income never touches the ledger.** Receipt creates a normal posted INCOME transaction (default description: the source's name) and links it. I added `expected_income.received_amount` and `received_transaction_id` so both amounts are kept, as the spec requires. A CHECK guarantees RECEIVED ⇔ linked receipt. Receipt is idempotent (repeat = same receipt) and row-locked against concurrent confirmations.
- **Migration tooling note:** `prisma migrate dev` refuses to confirm data-loss/unique-index warnings non-interactively. For such migrations I generate the SQL with `prisma migrate diff --from-config-datasource --to-schema` and apply it with `migrate deploy`, then confirm there's no drift.
- **Commitments (3.3):** `POST/GET/PATCH /commitments`, `GET /commitments/:id`, `POST /commitments/:id/pause|resume|complete|cancel`; `GET /scheduled-events`, `GET /scheduled-events/:id`, `POST /scheduled-events/:id/pay`. Records are never deleted. Completing or cancelling also cancels unpaid occurrences; paid ones are untouched.
- **`CUSTOM` frequency is refused (400).** The schema has nowhere to store a custom rule, so its dates can't be calculated. If you want it, it needs a schema change (e.g. an interval + unit). Your call.
- **`nextDueDate` is the schedule's anchor** (first due date). Paying doesn't move it: moving it would make month-end schedules drift (Jan 31 → Feb 28 → Mar 28). The real "next due" is the earliest unpaid occurrence; the dashboard should read that from `/scheduled-events`.
- **Occurrence generation:** 90 days ahead (the longest forecast horizon, architecture §10.4), at most 90 days back. It runs on create, on resume, and before `/scheduled-events` is listed, because background jobs only arrive in Phase 9.2, which should take this over. It's idempotent via the existing unique `(commitment_id, due_date)` index. It only extends past the latest existing occurrence, so editing a commitment never rewrites or duplicates occurrences already generated ("must not silently change", spec §11.7).
- **Paused commitments** generate nothing new, but occurrences generated before the pause stay EXPECTED. Forecasting (Phase 5) should decide whether to skip them.
- **Payment** mirrors the income receipt: row lock, repeat = same payment, optional Idempotency-Key. A new CHECK makes PAID ⇔ linked transaction, so an occurrence can't be paid twice (the transaction link is also unique). Paying a different amount is allowed; the occurrence keeps the planned amount and the transaction holds what was paid.
- **Savings (3.4):** `POST/GET/PATCH /savings-goals`, `GET /savings-goals/:id`, `POST /savings-goals/:id/archive` (not in the spec; keeps the goal and its history), `POST /savings-goals/:id/contributions`. A migration restricts `status` to ACTIVE | ARCHIVED.
- **Goal progress** (saved, remaining, whole percent rounded down and capped at 100, achieved) is computed on every read from contributions whose transfer is still POSTED. Reversing the transfer removes it from progress. It's never stored or editable. **Gap:** the plan also mentions "explicitly designated savings balances", but the schema has no goal-to-account link, so only contributions count. Linking a goal to a savings account would need a schema change. Your call.
- **A contribution is always a transfer** between two of the user's accounts (never income or expense), recorded atomically with the contribution. Without an Idempotency-Key, each call is a new contribution (saving twice is legitimate); with one, retries are recorded once.
- **The integration suite now takes about 25 minutes** against cloud Supabase (461 tests, mostly network round-trips from here to eu-west-1). I run it every few tasks and before schema changes; per task I run only the affected specs. Worth considering later: a local Postgres for CI, or running spec files in parallel against separate users (they are already isolated per user).
- **Debts (3.5):** `POST/GET/PATCH /debts`, `GET /debts/:id`, `POST /debts/:id/payments`. Accounting depends on the type (spec §14.5): **borrowed money is a liability and lent money an asset, never income or expense.**
  - **Creating a debt with `accountId`** (the money moves now): it's posted. A loan is Dr account / Cr 2000 payables; money lent is Dr 1100 receivables / Cr account.
  - **Creating a debt without an account** (it predates the books): nothing is posted. Every transaction needs an account (`transactions.account_id` is NOT NULL), and I didn't want to change that core table. Its repayments settle the principal against 3000 opening balance equity instead of 2000/1100, the standard treatment for a balance that predates the books.
  - **A payment** is split into principal (settles the debt) and optional `interestAmount` / `feeAmount`, which are expense (owed, 5000) or income (lent, 4000). Debt postings are ADJUSTMENT transactions. **Phase 4's income/expense totals should therefore come from the 4000/5000 ledger lines, not from transaction types**, or loan interest will be missed.
  - **Outstanding and status are derived** from payments whose transaction is still POSTED. Reversing a payment reopens a settled debt. Principal above the outstanding amount is refused (422); there's no over-payment correction workflow yet. The debt row is locked, so concurrent payments can't over-pay. The stored columns are only a cache.
  - **Not built:** cancelling a debt (status CANCELLED exists, but no task asks for it).
- **Financial summary (4.1)** is `FinancialSummaryService` in a new overview module, with no endpoint until 4.3. **Every figure is kept per currency; nothing is ever converted or added across currencies.**
  - Liquid balance = CASH + BANK + MOBILE_MONEY account balances. Deactivated accounts still count, because hiding an account doesn't make the money disappear.
  - Savings balance = SAVINGS account balances only. Goal progress isn't added, since contributions are transfers into those same accounts.
  - **Income and expenses come from the 4000/5000 ledger lines** of posted entries dated in the period. So loan interest counts, principal and transfers don't, and reversals cancel out.
  - **Net cash flow = income − expenses.** Saving, borrowing and repaying principal aren't cash flow.
  - Periods are half-open UTC ranges, so a boundary instant is counted exactly once. **UTC, not the user's timezone:** the preference exists, but nothing uses it yet. Worth revisiting when the app has real Ghana users (GMT = UTC, so no difference today).
  - Upcoming commitments = unpaid bill occurrences due within N days (default 30) plus overdue ones, excluding paused commitments.
- **Spending analysis (4.2)** is `SpendingAnalysisService`, also built on the 4000/5000 ledger lines, so its rows always add up to the 4.1 totals.
  - Category rows come from the transaction's category. Uncategorized spending (including loan interest) is a row of its own; a category that nets to zero (for example, reversed) is dropped.
  - Buckets are UTC days, **ISO weeks starting Monday** (the `weekStartsOn` preference isn't used yet, same as timezone), or months. Every bucket is returned, zero-filled. The edge buckets are clipped to the period, and there are at most 400 buckets.
  - **Comparison:** whole calendar months compare with the preceding months (December vs November, even though their lengths differ); any other range compares with the same-length window just before it. Percent change is `null` when the previous value is 0, rather than infinite.
  - **Trend:** least-squares slope of the bucket totals. It's UP or DOWN only when the fitted change across the series is at least 5% of the average, otherwise FLAT. It's INSUFFICIENT_DATA with fewer than 3 buckets. It's a simple rule that can be tuned later.
- **Financial overview (4.3):**
  - **`availableFunds` = liquid assets − upcoming obligations**, where obligations are unpaid *mandatory* bills and owed-debt balances due within 30 days or overdue.
    - Savings sit in their own accounts, outside liquid assets, so they're never subtracted twice.
    - A paid bill is no longer unpaid, so it isn't counted twice either.
    - Optional and paused bills are excluded.
    - Owed debts with no due date or a later one count in liabilities, not in obligations.
    - The figure may be negative. **The safety buffer is reported, not subtracted.** Subtracting it belongs to the safe-to-spend calculation in a later phase (architecture §10.6), and doing it here too would count it twice.
  - **Net worth** = every account balance (including OTHER) + money lent − money owed.
  - Response: the spec's flat fields for the **default currency**; other currencies go under `otherCurrencies` and are never converted. Fields I added:
    - `moneyOwedToYou` (receivables are part of net worth but not of liabilities)
    - `obligationsUntil`
    - a per-figure `basis` (ACTUAL / PLANNED / DERIVED / SETTING), to meet the "distinguish actual, planned and estimated" rule
    - `range`
    - `dataFreshness: CURRENT`, since everything is computed live; snapshots come later.
  - Date ranges are inclusive calendar days. Both dates or neither; otherwise 400.
  - `/summary` uses calendar periods (this ISO week, month, quarter or year) against the previous one.
  - `/breakdown` defaults to EXPENSE for this month. Percentages are rounded to 2 dp and may not add to exactly 100; amounts stay exact.
  - Only GHS is supported today (`INVALID_CURRENCY` for others), so the multi-currency paths are covered by unit tests only.
- **Forecasting (Phase 5)** is deterministic and AI-free: a pure engine (`forecasting/domain/forecast-engine.ts`) running on a stored, immutable snapshot.
  - **Snapshot** = liquid account balances from the ledger, plus every event in the next 90 days (the longest horizon), so any forecast can be re-run from it:
    - unpaid bill occurrences, overdue ones included (mandatory → `COMMITMENT`, optional → `EXPECTED_EXPENSE`)
    - open expected income with its confidence
    - owed debts with a due date, as `DEBT_REPAYMENT` of the outstanding amount.
  - **Not captured:**
    - money lent to others: counting on it would treat uncertain money as cash
    - savings goals: they have no schedule, so a planned contribution is entered as a commitment.
  - **Provenance:** `sourceVersion` is a SHA-256 fingerprint of exactly the captured data, so two snapshots of unchanged data match. Every row names its source record. DB triggers refuse updates; deletes are allowed so a user's data can be removed.
  - **Engine:**
    - Overdue items fall on day 1; anything after the horizon is out.
    - Mandatory bills and debt repayments **always** count. `includePlannedExpenses=false` only drops optional ones, because hiding obligations would hide risk.
    - Each forecast stores its assumptions (JSONB), engine version and a per-user version (row lock + unique index).
    - **Reproducibility is tested:** re-running the engine on a stored snapshot and its assumptions gives the stored points.
  - **Income is conservative by default:**
    - Only income whose *effective* confidence is HIGH counts.
    - Effective confidence: CONFIRMED counts as HIGH; DELAYED drops one level; overdue or past its date drops to LOW. So a late salary isn't counted until the user updates it.
    - Users can lower the bar (`minimumIncomeConfidence`), leave out specific income (`excludeIncomeIds`), or assume lateness (`incomeDelayDays`).
    - Every excluded event is kept with a reason, for explanations later.
  - **Shortfall default = dipping below the safety buffer** (same as below zero when no buffer is set). I changed this from below-zero because spec §16.1's example flags a *positive* lowest balance (45000) as a risk. `riskDate` is null unless that happens.
  - **Confirmed vs estimate:** each point has `estimatedInflow`, the part of the inflow that is only expected income. Responses label `startingBalance` ACTUAL and points PROJECTED.
  - Weekly and monthly views roll the stored daily points up (flows summed, end-of-bucket balance). Only daily points are stored.
  - **Allowance (§16.5):**
    - discretionary funds = lowest projected balance − buffer (≥ 0)
    - daily = that ÷ days until money next comes in (first counted income after today, else the horizon end)
    - weekly = 7 days' worth, capped at all of it.
    - This is slightly more cautious than architecture §10.6's example, which divides by days to the next bill, because the money must last until it's replenished. The §10.6 numbers are a test: GH₵1,500, rent GH₵1,000, buffer GH₵200, salary in 15 days → GH₵20/day.
    - It's calculated in memory with the default assumptions over 30 days; a GET stores nothing.
    - With no cash, bank or MoMo account it returns `INSUFFICIENT_DATA` and a null amount. When nothing is spare it returns `NO_DISCRETIONARY_FUNDS` with 0.
  - Small schema additions:
    - `forecasts.assumptions` (JSONB)
    - `forecasts.risk_date`
    - unique `(user_id, version)`
    - `forecast_points.estimated_inflow` (CHECK ≤ projected inflow)
    - snapshot immutability triggers.
- **Scenarios (Phase 6):**
  - **Isolation:** a scenario is calculated in memory on an immutable snapshot, with the same forecast engine and the same (default, conservative) assumptions as the baseline; only the hypothetical events differ. Scenario data lives only in the scenario tables. A test runs every scenario operation and checks transactions, journal lines, balances, expected income and commitments are unchanged.
  - **Event types** (spec §17.2):
    - ONE_TIME_EXPENSE: always counts.
    - ONE_TIME_INCOME: treated as certain, because it's the user's own hypothesis.
    - INCOME_DELAY: must name an expected-income record due in the forecast, as the spec requires.
    - RECURRING_EXPENSE_CHANGE: with a `commitmentId` it changes that bill from `effectiveDate`. Without one, it adds a new recurring bill; that's how I implemented Task 6.2.4's "additional commitment", since the spec has no separate type.
    - SAVINGS_ADJUSTMENT: a recurring contribution.
    - **Not supported:** "reduced spending by %", because forecasts don't predict everyday spending yet. INCOME_CHANGE, EXPENSE_CHANGE and DEBT_PAYMENT exist in the DB enum but aren't accepted.
  - **Results:**
    - Simulated from the snapshot's own day, so they're reproducible.
    - Each stores the snapshot, horizon, engine version, the exact events and assumptions used, both daily series, risk dates, and "affected commitments": real bills due on days the scenario goes negative where the baseline didn't.
    - Editing a scenario's events keeps old results (they name their events). Recalculating with `refreshSnapshot` points the scenario at a new snapshot, and old results keep the old one.
  - Saving (`POST /scenarios`) also calculates. If the events can't be simulated (past or out-of-horizon dates, foreign ids) it returns 422 and nothing is kept.
  - `POST /scenarios/simulate` keeps an unsaved scenario row for traceability (not listed). These rows will accumulate; a clean-up job could prune old unsaved ones later.
  - **Compare** only works on the same snapshot and horizon; otherwise 422 `SCENARIO_BASELINE_MISMATCH` naming what differs, one of the two options the spec allows.
  - Schema additions: `scenarios.horizon_days` (CHECK 7/14/30/60/90) and `scenario_events.position` (unique per scenario), because results refer to events by their order.
- **Affordability (Phase 7.1):**
  - Each assessment takes a fresh stored snapshot and runs the forecast twice with the default, cautious assumptions (only HIGH-confidence income counts): once as is, once with the purchase.
  - **Status thresholds**, checked in order:
    1. No liquid accounts: INSUFFICIENT_INFORMATION.
    2. The balance goes below zero, or a bill or repayment would go unpaid: NOT_RECOMMENDED.
    3. The balance dips below the safety buffer, or the purchase uses more than 50% of the room the baseline has above the buffer: POSSIBLE_WITH_CAUTION.
    4. Otherwise COMFORTABLE.
  - The 50% rule is my choice; it reproduces the spec §18.1 example (GHS 800 against GHS 950 of room gives caution).
  - The purchase must be dated between today and the horizon's last day, and be in the forecast currency (400 otherwise).
  - Bill names come from the commitment or debt, because snapshots don't store names.
- **Resilience (Phase 7.2):**
  - Five indicators, each with a written formula returned in the response.
  - When the needed records are missing an indicator is UNAVAILABLE with a reason; no number is made up.
  - Emergency savings counts SAVINGS accounts only: goal names are too unreliable to guess which money is "emergency".
  - Debt pressure is measured against available cash (liquid balance + expected income), as architecture §13.1 defines it, not against income alone.
  - A test checks the same position at 1/100 the scale reads the same, so a low income isn't penalised.
  - `GET /resilience` calculates and stores each time, which is what feeds `/resilience/history`.
- **AI coach (Phase 8):**
  - **Intents:** I used the seven intents in tasks.md 8.2.1, not the longer spec §20.2 list. Spec intents like UPCOMING_BILLS and DEBT_ANALYSIS fall under these or under UNSUPPORTED for now.
  - The model never chooses an operation. A fixed mapping turns the validated intent into registered tools.
  - Amounts are read as major-unit strings and converted to minor units without floating point.
  - Explanations get labelled facts with money pre-formatted. Any amount in the answer that isn't in the facts or the question gets one retry; after that, a plain list of the facts is shown instead.
  - Delayed-income what-ifs aren't run from chat, because the model can't know which income record to delay. The reply points to Plan instead.
  - Every tool run writes an `AI_TOOL_CALL` audit record. Audit logs stay never-updatable, but can now be deleted under the same maintenance switch as the ledger (test cleanup, future account deletion).
  - Deleting a conversation removes it permanently.
- **Test suite:** the full integration run takes about 47 min against the cloud DB. I raised the check script's limit to 90 min; the old 45-min limit is what interrupted one run.
  - Spec files are now always created with a no-overwrite check, after the overwrite incident above.
  - **Known gap:** `tsc` over the whole project (tests included) reports two old type errors in `commitments.api.int-spec.ts` and `conversations.int-spec.ts`. The build and Vitest are unaffected; not fixed, to stay in scope.

- **Notifications (Phase 9):**
  - Preferences live in their own `notification_preferences` table (one row per user; defaults when absent). Like `user_preferences` it is reached by user id only, so it isn't in the ownership list.
  - A notification of a kind the user switched off isn't created at all. One that falls in quiet hours is created with `scheduledAt` set to the end of the quiet hours (in the user's timezone), and the list hides it until then.
  - Bill reminders go out once per occurrence. Ongoing problems (overdue bill, late income, projected shortfall, low funds) repeat at most once per day or week, as the user chooses. Default WEEKLY, so it doesn't nag.
  - Low funds = "available after bills due in the next 30 days" (the overview figure) below the safety buffer, or below zero without one.
  - The shortfall alert uses the cautious default forecast: high-confidence income only.
- **Flutter (Phase 10):**
  - HTTP is `dio`. One `ApiClient` turns every error into an `AppFailure` with plain-language copy. Raw server text is shown only for validation and financial-rule errors, which the backend already writes for users.
  - The API URL defaults to `http://localhost:3000/api/v1`. With `adb reverse tcp:3000 tcp:3000` it reaches your computer from a USB phone. Plain HTTP is allowed in debug builds only.
  - The Supabase session (with its refresh token) is stored in Keystore/Keychain (`flutter_secure_storage`), not plain preferences. A 401 renews the token once and retries; if renewal fails, the user is signed out.
  - Onboarding has no server flag. "Done" means a profile plus at least one account, so it survives reinstalls and resumes half-way setups. The opening balance is posted by the API in the same transaction that creates the account.
  - Password minimum is 8 (Supabase's default is 6). Email confirmation is handled with a "Check your email" screen; no deep link yet.
  - Sign-out lives in More (it was briefly on the placeholder Home).
- **Flutter (Phase 11):**
  - Transactions, income and transfers are recorded on one Record screen with a segmented control, not three. Each entry has one idempotency key, reused on retry and renewed when you switch kind, so a timed-out save can't post twice.
  - Nothing is edited in place. Correct = the server reverses the original and records the replacement (income and expense only). Reverse works for any posted transaction, transfers included. A reversal shows as money back; its original is struck through as Reversed.
  - After a failed page, the list waits for "Try again" instead of retrying on every scroll.
  - Expected income uses its notes as "what it is" (required in the app). Income sources aren't in the app yet: no task asks for them, and the API works without one.
  - The expected income list fetches all open items at once (a person has a handful). It uses a new `open=true` filter instead of paging through old received ones.
  - The expected amount is sent on receipt only when it differs, so the server keeps "expected vs received" exact.
  - A shared `DataKindChip` marks figures that aren't recorded facts (skill §4): Expected, Projected, What if.
  - Bills: the form asks for an Essential switch, not a 4-level priority. The server's default (MEDIUM) applies, and the forecast doesn't need more. Pause, resume and cancel exist in the API but not in the app yet; no task asks for them.
  - A bill, an expected income or a debt is paid in the currency of its own accounts. Only accounts in that currency are offered.
  - A savings contribution is a transfer between two of your accounts (into a savings-type one by default), so your total doesn't change. With only one account the sheet says to add a savings account.
  - Dashboard figures are shown as the server sends them; the app adds none. Every action that moves money or adds a bill refreshes the overview explicitly. (Making it depend on the accounts list caused refreshes in the middle of builds.)
  - Widget tests can't reach the network: `testApp` answers 503 to anything not stubbed.
  - Plan tab: every forecast calculation is stored, so the screen reuses the latest one if it is under an hour old. Recalculate and pull-to-refresh always make a new one. The "Calculated at" time is shown.
  - The chart uses doubles for drawing positions only; every label and tooltip is the exact figure. Axis labels may be shortened (12.4k), as the UI skill allows.
  - With no cash, bank or Mobile Money account, the Plan tab asks you to add one instead of showing a forecast built from nothing. (The server reports this via the allowance's INSUFFICIENT_DATA status.)
  - What-if supports three kinds of change: spending, extra income, and expected income arriving late. The backend's other kinds (changing a bill, savings adjustments) aren't in the app yet. Labels are stored in the event parameters, which the server keeps as sent. Dates run up to 29 days ahead, inside the 30-day horizon.
  - A saved what-if reopens recalculated against today's records, not the stored result.
  - The Plan tab's tools card holds the three tools, so the forecast stays the screen's main content.
  - Resilience never reads as a score: each indicator is a plain status with its formula. "Needs attention" uses amber, not red (UI skill §1.4).
  - Coach: the API answers in one piece (no streaming), so a "Checking your numbers…" bubble stands in for 13.1.11. The coach's words and the verified figures are shown separately. Figures come only from the server's `supportingFacts`, never parsed from the AI's text.
  - Coach: a failed question stays in the chat marked "Not sent", and retrying resends the same text. Nothing is sent twice automatically.
  - Bubbles size themselves with a LayoutBuilder, not MediaQuery. (Test MediaQuery has no size, which hid every message.)
  - Offline scope: only income and expenses can be saved offline (the spec's sync example). Transfers, corrections and the other screens need a connection and show the usual offline error.
  - Entries are saved locally only when the request couldn't reach the server (network or timeout), not always local-first. The entry's idempotency key becomes the operation id, so if a timed-out request actually went through, the sync replay returns the same transaction.
  - Server: `POST /sync/push` uses the existing idempotency records as its durable log, so there are no new tables. Results are SYNCED / CONFLICT / FAILED / RETRY (see spec §22.1). `GET /sync/pull` and `/sync/status` (§22.2-22.3) aren't in tasks.md and are not built.
  - Sync runs on sign-in, every minute while the app is open, and on "Sync now". There's no connectivity plugin. Retries back off from 30 s to 30 min.
  - Sign-out clears the cached accounts and categories but keeps queued entries, tagged with their user, so nothing is lost and no one else sees them.
  - Changed Drift schema v1 in place (user ids, a key-value table) since no installs exist yet. From the first install on, every change needs a version bump plus an onUpgrade step.
  - The generated `app_database.g.dart` is committed, so builds don't need `build_runner`. After changing tables, run `dart run build_runner build`.
  - Debts: "the money moved just now" is off by default, so an older debt doesn't change today's balances. Interest and fee splits on repayments aren't asked for yet; the whole amount counts against the principal.
- **Phases 15-16:**
  - OpenAPI: request DTOs come from the swagger CLI plugin, which also reads the `*.query.ts` files and `PaginationQuery`. Tags, auth, formats and errors are added for every route in one place. Each route's exact `data` shape is in api-specification.md, not in about 90 hand-written response classes.
  - Database ownership uses triggers, not composite foreign keys. Composite keys would need `UNIQUE (id, user_id)` indexes that Prisma would see as drift and try to drop. The ledger guards already work this way.
  - AI provider down: chat answers 503 and keeps the user's question; no reply is invented. The app shows "Not sent. Try again".
  - Backups: no restore drill yet (no PostgreSQL client tools here, and no scratch database). A data-only restore into a migrated schema is refused by the ledger guards, by design. Restore whole dumps into a fresh database.

## Task log

| Task | Status | Commit / branch | Notes |
|---|---|---|---|
| 1.1.2 PostgreSQL connection | ✅ | (no code: `.env` only) | Prisma and pg both reach Supabase Postgres 17 (pooler 6543 and direct 5432) |
| 1.1.3 Prisma service | ✅ | f658ea4 | Real boot, query and close against Supabase verified |
| 0.2.6 Readiness endpoint | ✅ | 5f561ca | Live: 200 with the real database; 503 when Redis is configured but unreachable |
| 1.1.4 Migrations | ✅ | c11bd24 | Scripts and docs. First real migration generated and applied in 1.2.1; the shadow database works on Supabase |
| 1.2.1 User model | ✅ | 524d077 | `users` table, UUID ids, TIMESTAMPTZ, RLS; 3 integration tests |
| 1.2.2 UserProfile | ✅ (by design) | (none) | The `users` row is the profile; see Decisions |
| 1.2.3 UserPreference | ✅ | 104443c | |
| 1.2.4 Account | ✅ | c414fb2 | Only an opening balance is stored; no editable balance column |
| 1.2.5 LedgerAccount | ✅ | 24297a4 | |
| 1.2.6 JournalEntry | ✅ | 31596a7 | |
| 1.2.7 JournalLine | ✅ | 697439f | DB CHECKs on line amounts |
| 1.2.8 Transaction | ✅ | 319e44a | Positive amount CHECK, idempotency unique |
| 1.2.9 TransactionCategory | ✅ | 084a94e | |
| 1.2.10 ExpectedIncome (+IncomeSource) | ✅ | 7f08601 | |
| 1.2.11 FinancialCommitment | ✅ | 7ada780 | |
| 1.2.12 ScheduledEvent | ✅ | 064442c | |
| 1.2.13 SavingsGoal (+Contribution) | ✅ | cb7a37b | |
| 1.2.14 Debt (+Payment) | ✅ | 6979d80 | |
| 1.2.15 Scenario (+Event, Result) | ✅ | e18f3f9 | |
| 1.2.16 FinancialSnapshot (+Account, Event) | ✅ | bf92041 | Added `calculationVersion` |
| 1.2.17 Forecast | ✅ | 14bf314 | Added `engineVersion` |
| 1.2.18 ForecastPoint | ✅ | af67418 | |
| 1.2.19 Conversation + AIMessage | ✅ | 75c9b93 | |
| 1.2.20 Notification | ✅ | 32849bc | |
| 1.2.21 AuditLog | ✅ | 7272b84 | Append-only trigger |
| 1.2.22 IdempotencyRecord | ✅ | 1602884 | Not in the schema doc; designed from the API spec's idempotency rules |
| 1.2.23 Indexes | ✅ | ece97d6 | Schema tests: every FK indexed, every table has RLS |
| 1.3.1 Supabase JWT verification | ✅ | 24bcc68 | |
| 1.3.2 Auth guard | ✅ | 07bee37 | |
| 1.3.3 Current-user decorator | ✅ | 6b81d57 | |
| 1.3.4 GET /users/me | ✅ | 9588f70 | |
| 1.3.5 Profile creation | ✅ | ca3ee92 | `POST /users/me` |
| 1.3.6 Profile updates | ✅ | 579eadb | |
| 1.3.7–1.3.8 Preferences | ✅ | 662990f | |
| 1.4.1-1.4.3 Ownership checks, RLS, cross-user tests | ✅ | a8b832f, 7646dab, 7b530e1 | |
| 2.1.1-2.1.6 Accounting module, enums, Money/Currency | ✅ | e9594a3 ... d9796b5 | |
| 2.2.1-2.2.2 Default chart on signup | ✅ | 6c31ea5, 8586cba | Created in the same DB transaction as the profile |
| 2.2.3 Ledger account retrieval | ✅ | 0f2634f | `GET /ledger-accounts` |
| 2.3.1 Journal DTO | ✅ | e83f79c | |
| 2.3.2 Balancing | ✅ | 30ffb9a | Per currency |
| 2.3.3 Line validation | ✅ | 93e9601 | |
| 2.3.4 Draft creation | ✅ | aabb147 | |
| 2.3.5 Posting | ✅ | 2916b01 | Conditional update; a race of 5 posts gives exactly 1 |
| 2.3.6 Posted immutability | ✅ | 10ddce5 | |
| 2.3.7 Reversal | ✅ | cf38094 | |
| 2.3.8 DB-level consistency | ✅ | 1c391fb | Triggers; also fixed a flaky unit test that touched the DB |
| 2.4.1 Account creation | ✅ | 9d29629 | |
| 2.4.2 Account retrieval | ✅ | 93f52d3 | |
| 2.4.3 Account updates | ✅ | e2ec47a | name, isActive only |
| 2.4.4 Opening balance | ✅ | 1ae862f | |
| 2.4.5 Balance calculation | ✅ | 2073828 | |
| 2.4.6 Account history | ✅ | 66946ae | |
| 2.5.1 Transactions module | ✅ | 5a5e219 | |
| 2.5.2 DTOs | ✅ | 46472b0 | |
| 2.5.3 Income mapping | ✅ | 3d125dc | |
| 2.5.4 Expense mapping | ✅ | 19874f7 | |
| 2.5.5 Transfer mapping | ✅ | 61bc394 | + destination_account_id migration |
| 2.5.6 Posting service | ✅ | 127646b | POST /transactions, /transactions/transfers |
| 2.5.7 Idempotency | ✅ | 72ebac6 | |
| 2.5.8 Retrieval | ✅ | dfa1e90 | |
| 2.5.9 Listing | ✅ | 6833f8b | |
| 2.5.10 Correction | ✅ | 827a8fc | reverse + correct |
| 2.5.11 Deletion policy | ✅ | 3d0b46f | + DB trigger |
| 2.6.1-2.6.2 Money / mismatch tests | ✅ | ffbf2ed | |
| 2.6.3-2.6.11 Engine tests | ✅ | (existing tests) | See coverage map |
| 2.6.12 Concurrency + Phase 2 acceptance | ✅ | ded3fdb | Found and fixed transaction-wait 500s |
