# SpendSense AI — MVP Implementation Tasks

## 1. Purpose

This document defines the incremental implementation plan for the SpendSense AI MVP.

The objective is to build a functional personal cash-flow management application with:

1. A reliable personal financial record.
2. A deterministic cash-flow forecasting system.
3. An AI financial decision coach that explains verified financial results.

Every task must be independently testable, have a clearly defined scope, and produce an observable result.

## 2. Engineering principles

All implementation work must follow these principles:

- Implement one task at a time.
- Do not begin a task until its dependencies are complete.
- Do not combine unrelated changes into one task.
- Write tests alongside the feature being implemented.
- Do not proceed when the current task's acceptance criteria fail.
- Prefer simple, maintainable implementations over premature abstractions.
- Keep business logic out of controllers and Flutter widgets.
- Use integer minor units for monetary calculations. Never use floating-point arithmetic for money.
- Store monetary amounts in PostgreSQL `BIGINT`; serialize them as strings in API responses.
- Keep all actual financial records separate from hypothetical scenario data.
- AI must never calculate authoritative balances, profits, affordability or forecasts.
- Enforce user ownership on every financial resource.
- Use database transactions for operations that affect multiple financial records.

## 3. Project structure

The implementation uses a monorepo structure.

```text
spendsense-ai/
│
├── apps/
│   ├── backend/
│   │   ├── prisma/
│   │   ├── src/
│   │   └── test/
│   │
│   └── mobile/
│       ├── lib/
│       │   ├── core/
│       │   ├── features/
│       │   └── shared/
│       └── test/
│
├── packages/
│   └── contracts/
│
├── docs/
│
└── README.md
```

The backend owns financial data and business rules. The mobile application communicates with it through the versioned REST API, while maintaining a local database for offline use.

---

# PHASE 0 — Project Foundation

## 0.1 Repository setup

### Task 0.1.1 — Create the monorepo directory structure

**Start:** An empty project repository.

**Work:**
- Create `apps/backend`.
- Create `apps/mobile`.
- Create `packages/contracts`.
- Create `docs`.

**Acceptance criteria:**
- All directories exist.
- Git tracks the directory structure through appropriate placeholder files where necessary.

### Task 0.1.2 — Add the root README

**Work:**
- Document the product purpose.
- Describe the repository structure.
- Document the technology stack.
- Add development setup instructions.

**Acceptance criteria:**
- A developer can understand the project structure and its purpose from the README.

### Task 0.1.3 — Configure Git ignore rules

**Work:**
- Ignore build artifacts.
- Ignore environment files.
- Ignore IDE-specific temporary files.
- Ignore generated dependencies.

**Acceptance criteria:**
- `.env`, `node_modules`, `.dart_tool` and build artifacts are not committed.

### Task 0.1.4 — Create the environment variable examples

**Work:**
- Create `.env.example` for the backend.
- Document required Supabase, PostgreSQL, Redis and AI provider configuration.

**Acceptance criteria:**
- The example contains all required variable names.
- No real secrets are committed.

## 0.2 Backend initialization

### Task 0.2.1 — Initialize the NestJS application

**Work:**
- Initialize NestJS inside `apps/backend`.
- Configure TypeScript.
- Configure the development start command.

**Acceptance criteria:**
- The application starts successfully.
- The default NestJS endpoint responds.

### Task 0.2.2 — Configure the global API prefix

**Work:**
- Configure `/api/v1` as the global prefix.

**Acceptance criteria:**
- API endpoints are accessible under `/api/v1`.
- Unprefixed application routes do not accidentally expose business endpoints.

### Task 0.2.3 — Configure global validation

**Work:**
- Register NestJS `ValidationPipe`.
- Enable transformation.
- Enable whitelist validation.
- Reject unexpected properties.

**Acceptance criteria:**
- Invalid request payloads return HTTP 400.
- Unknown request properties are rejected.

### Task 0.2.4 — Configure global exception handling

**Work:**
- Create a consistent exception response format.
- Add a global exception filter.

**Acceptance criteria:**
- Application errors use the documented API error structure.
- Internal stack traces are not exposed in production responses.

### Task 0.2.5 — Implement the health endpoint

**Work:**
- Create `GET /health`.
- Return application name and liveness status.

**Acceptance criteria:**
- Endpoint responds successfully without requiring a database connection.

### Task 0.2.6 — Implement the readiness endpoint

**Work:**
- Create `GET /health/ready`.
- Check database connectivity.
- Check Redis connectivity when configured.

**Acceptance criteria:**
- Healthy dependencies produce a successful readiness response.
- An unavailable required dependency produces an unhealthy response.

## 0.3 Flutter initialization

### Task 0.3.1 — Create the Flutter application

**Work:**
- Initialize the Flutter application inside `apps/mobile`.
- Configure the application name and package identifier.

**Acceptance criteria:**
- Application launches on an emulator or physical device.

### Task 0.3.2 — Configure the application theme

**Work:**
- Create the light theme.
- Define typography.
- Define spacing and radius conventions.
- Define reusable color tokens.

**Acceptance criteria:**
- A sample screen renders using the application theme.
- No feature-specific styling is required yet.

### Task 0.3.3 — Configure Riverpod

**Work:**
- Add Riverpod dependencies.
- Configure `ProviderScope`.
- Create a sample provider.

**Acceptance criteria:**
- A widget can read and display provider state.

### Task 0.3.4 — Configure navigation

**Work:**
- Add the selected routing package.
- Create placeholder routes for authentication and the main application.

**Acceptance criteria:**
- Navigation between the placeholder routes works.

## 0.4 Development tooling

### Task 0.4.1 — Configure backend formatting and linting

**Acceptance criteria:**
- Formatting and lint commands execute successfully.

### Task 0.4.2 — Configure Flutter formatting and analysis

**Acceptance criteria:**
- `dart format` and `flutter analyze` execute successfully.

### Task 0.4.3 — Configure backend unit testing

**Acceptance criteria:**
- A sample unit test runs successfully.

### Task 0.4.4 — Configure Flutter widget testing

**Acceptance criteria:**
- A sample widget test runs successfully.

### Task 0.4.5 — Add environment-specific configuration

**Work:**
- Separate development, test and production configuration.
- Validate required environment variables at startup.

**Acceptance criteria:**
- Missing mandatory configuration produces a clear startup error.

---

# PHASE 1 — Database and Authentication

## 1.1 Database connection

### Task 1.1.1 — Install and configure Prisma

**Acceptance criteria:**
- Prisma is installed.
- The Prisma schema is initialized.
- The backend can invoke Prisma commands.

### Task 1.1.2 — Configure the PostgreSQL connection

**Acceptance criteria:**
- Prisma successfully connects to the configured PostgreSQL database.

### Task 1.1.3 — Configure Prisma service

**Work:**
- Create a reusable Prisma service.
- Connect during application startup.
- Disconnect during application shutdown.

**Acceptance criteria:**
- Database connections are managed through the application lifecycle.

### Task 1.1.4 — Configure database migrations

**Acceptance criteria:**
- A migration can be generated and applied to the development database.

## 1.2 Initial database schema

Implement each group independently.

### Task 1.2.1 — Create the User model

**Acceptance criteria:**
- User records can be represented in the Prisma schema.
- User identifiers are UUIDs.

### Task 1.2.2 — Create the UserProfile model

**Acceptance criteria:**
- A user can have one profile.
- Profile records reference their owning user.

### Task 1.2.3 — Create the UserPreference model

**Acceptance criteria:**
- A user can store currency, timezone and application preferences.

### Task 1.2.4 — Create the FinancialAccount model

**Purpose:** Represents a user's real-world financial accounts, such as cash, bank accounts and Mobile Money wallets.

**Acceptance criteria:**
- Accounts belong to users.
- Accounts have names, types and currencies.
- Account balances are not stored as independently editable values.

### Task 1.2.5 — Create the LedgerAccount model

**Purpose:** Represents the accounting chart of accounts, such as cash assets, income, expenses and equity.

**Acceptance criteria:**
- Ledger accounts have account types and normal balance definitions.
- Ledger accounts can be associated with financial accounts where appropriate.

### Task 1.2.6 — Create the JournalEntry model

**Acceptance criteria:**
- Journal entries have unique identifiers.
- Entries have dates, statuses and descriptions.
- Entries support links to reversals.

### Task 1.2.7 — Create the JournalLine model

**Acceptance criteria:**
- Each line references a journal entry and ledger account.
- Each line contains a debit or credit amount.
- Money uses integer minor units.

### Task 1.2.8 — Create the Transaction model

**Acceptance criteria:**
- Transactions belong to users.
- Transactions reference their accounting journal entry when posted.
- Transactions support income, expense and transfer types.

### Task 1.2.9 — Create the Category model

**Acceptance criteria:**
- Users can have their own categories.
- System-provided categories can be distinguished from custom categories.

### Task 1.2.10 — Create the ExpectedIncome model

**Acceptance criteria:**
- Expected income is stored separately from actual transactions.
- Expected income supports expected dates and amounts.

### Task 1.2.11 — Create the Commitment model

**Acceptance criteria:**
- Users can define recurring or one-time financial commitments.
- Commitments support due dates, amounts and recurrence information.

### Task 1.2.12 — Create the ScheduledEvent model

**Acceptance criteria:**
- Scheduled events can represent future income and expenses.
- Events can reference their originating commitment or expected income.

### Task 1.2.13 — Create the SavingsGoal model

**Acceptance criteria:**
- Users can define savings targets.
- Goals have target amounts and target dates.

### Task 1.2.14 — Create the Debt model

**Acceptance criteria:**
- Users can record money owed and money they owe.
- Debt records support outstanding principal amounts.

### Task 1.2.15 — Create the Scenario model

**Acceptance criteria:**
- Users can save hypothetical financial scenarios.
- Scenario records are separate from actual financial transactions.

### Task 1.2.16 — Create the FinancialSnapshot model

**Acceptance criteria:**
- Financial snapshots can preserve the financial state used by a forecast or simulation.
- Snapshots include a creation timestamp and calculation version.

### Task 1.2.17 — Create the Forecast model

**Acceptance criteria:**
- Forecast records contain their forecast horizon, generation date and engine version.

### Task 1.2.18 — Create the ForecastPoint model

**Acceptance criteria:**
- Forecasts can contain dated projected balances and supporting values.

### Task 1.2.19 — Create the Conversation and Message models

**Acceptance criteria:**
- Users can have multiple AI conversations.
- Messages are stored in chronological order.
- Messages have explicit roles.

### Task 1.2.20 — Create the Notification model

**Acceptance criteria:**
- Notifications belong to users.
- Notifications support read and unread states.

### Task 1.2.21 — Create the AuditLog model

**Acceptance criteria:**
- Important financial mutations can be recorded with actor, action, entity and timestamp.

### Task 1.2.22 — Create the IdempotencyRecord model

**Acceptance criteria:**
- An idempotency key can be associated with a user and operation.
- Duplicate keys can be detected.

### Task 1.2.23 — Add database indexes

**Work:**
- Add user ownership indexes.
- Add transaction date indexes.
- Add journal entry indexes.
- Add scheduled event date indexes.
- Add forecast and conversation indexes.

**Acceptance criteria:**
- The schema contains indexes for the main retrieval patterns.

### Task 1.2.24 — Create the initial database migration

**Acceptance criteria:**
- The complete initial schema migrates successfully.
- The database can be reset and migrated again.

## 1.3 Authentication

### Task 1.3.1 — Configure Supabase authentication

**Acceptance criteria:**
- The backend can verify Supabase-issued JWTs.

### Task 1.3.2 — Implement the authentication guard

**Acceptance criteria:**
- Protected routes reject unauthenticated requests.
- Valid tokens are accepted.

### Task 1.3.3 — Implement the current-user decorator

**Acceptance criteria:**
- Controllers can access the authenticated user's identifier.

### Task 1.3.4 — Implement the current-user endpoint

**Endpoint:** `GET /api/v1/users/me`

**Acceptance criteria:**
- Authenticated users can retrieve their own profile.
- Users cannot retrieve another user's profile through this endpoint.

### Task 1.3.5 — Implement profile creation

**Acceptance criteria:**
- A newly authenticated user can create their profile.
- Duplicate profiles are prevented.

### Task 1.3.6 — Implement profile updates

**Acceptance criteria:**
- Users can update permitted profile fields.
- Ownership is enforced.

### Task 1.3.7 — Implement user preference retrieval

**Acceptance criteria:**
- Users can retrieve their saved preferences.

### Task 1.3.8 — Implement user preference updates

**Acceptance criteria:**
- Users can update currency, timezone and other permitted preferences.

## 1.4 Database security

### Task 1.4.1 — Implement user ownership validation

**Acceptance criteria:**
- Every user-owned resource is checked against the authenticated user's ID.

### Task 1.4.2 — Configure Supabase Row Level Security where applicable

**Acceptance criteria:**
- Direct database access, if enabled, is restricted to authorized user-owned records.
- Backend authorization remains enforced independently of RLS.

### Task 1.4.3 — Add cross-user access tests

**Acceptance criteria:**
- A user cannot retrieve or modify another user's financial records by guessing or supplying their IDs.

---

# PHASE 2 — Accounting Engine

**Priority:** Critical.

The accounting engine must be implemented before advanced financial analytics or forecasting.

## 2.1 Accounting foundation

### Task 2.1.1 — Create the accounting module

**Location:** `src/modules/accounting`

**Acceptance criteria:**
- `AccountingModule` is registered in the application.
- The module can be imported by other business modules.

### Task 2.1.2 — Define accounting enums

**Work:**
- Define asset, liability, equity, income and expense account types.
- Define debit and credit entry sides.
- Define journal entry statuses.

**Acceptance criteria:**
- Accounting services use consistent domain enums.

### Task 2.1.3 — Define the money value object

**Work:**
- Create a reusable money representation.
- Include amount in minor units and ISO currency code.

**Acceptance criteria:**
- Money cannot be represented using floating-point values in accounting operations.
- Currency mismatches can be detected.

### Task 2.1.4 — Implement money addition

**Acceptance criteria:**
- Two compatible monetary values can be added.
- Different currencies cannot be added without an explicit conversion process.

### Task 2.1.5 — Implement money subtraction

**Acceptance criteria:**
- Compatible monetary values can be subtracted accurately.

### Task 2.1.6 — Implement currency validation

**Acceptance criteria:**
- Invalid currency codes are rejected.
- Valid ISO currency codes are accepted.

## 2.2 Chart of accounts

### Task 2.2.1 — Define the default chart of accounts

**Work:**
Define the minimum system accounts needed for:
- Cash and bank assets.
- Mobile Money assets.
- Income.
- Expenses.
- Opening equity.
- Receivables.
- Payables.

**Acceptance criteria:**
- The system has a documented default chart of accounts.

### Task 2.2.2 — Implement chart-of-accounts initialization

**Acceptance criteria:**
- A newly created user receives the required system accounts.
- Initialization is safe to retry.

### Task 2.2.3 — Implement ledger account retrieval

**Acceptance criteria:**
- Users can retrieve their chart of accounts.
- Other users' ledger accounts are inaccessible.

## 2.3 Journal entry processing

### Task 2.3.1 — Create the journal entry DTO

**Acceptance criteria:**
- The DTO validates journal descriptions, dates and entry lines.

### Task 2.3.2 — Implement journal balancing validation

**Work:**
- Calculate total debits.
- Calculate total credits.
- Compare the totals per currency.

**Acceptance criteria:**
- Balanced entries are accepted.
- Unbalanced entries are rejected.

### Task 2.3.3 — Implement journal line validation

**Acceptance criteria:**
- Every journal line references a valid ledger account.
- Amounts are positive integer minor units.
- Each line has exactly one debit or credit side.

### Task 2.3.4 — Implement draft journal entry creation

**Acceptance criteria:**
- A valid journal entry can be created in draft status.
- Draft entries do not affect account balances.

### Task 2.3.5 — Implement journal posting

**Work:**
- Validate the journal entry.
- Verify its balance.
- Persist the posted status atomically.

**Acceptance criteria:**
- A valid journal entry can be posted.
- An invalid entry cannot be posted.
- Concurrent posting cannot duplicate the accounting effect.

### Task 2.3.6 — Prevent editing posted journal entries

**Acceptance criteria:**
- Posted entries cannot be modified directly.

### Task 2.3.7 — Implement journal reversal

**Work:**
- Create a new entry with reversed debit and credit lines.
- Link the reversal to the original entry.

**Acceptance criteria:**
- Reversal entries exactly offset the original entry.
- The original entry remains unchanged.
- Duplicate reversal is prevented.

### Task 2.3.8 — Add database-level journal consistency protection

**Work:**
- Add appropriate PostgreSQL constraints or deferred constraint triggers for journal balancing and posting integrity.

**Acceptance criteria:**
- Invalid posted journal data cannot be introduced through ordinary database operations that bypass application validation.

## 2.4 Financial account operations

### Task 2.4.1 — Implement financial account creation

**Acceptance criteria:**
- A user can create a cash, bank or Mobile Money account.

### Task 2.4.2 — Implement financial account retrieval

**Acceptance criteria:**
- Users can retrieve their own financial accounts.

### Task 2.4.3 — Implement financial account updates

**Acceptance criteria:**
- Users can update permitted account metadata.
- Account ownership is enforced.

### Task 2.4.4 — Implement opening balance posting

**Work:**
- Create an opening balance journal entry.
- Use opening equity as the balancing account.

**Acceptance criteria:**
- A financial account can receive an opening balance.
- The opening balance is represented in the ledger rather than stored as an editable balance.

### Task 2.4.5 — Implement account balance calculation

**Work:**
- Retrieve posted journal lines.
- Calculate the balance using the account's normal balance.

**Acceptance criteria:**
- The calculated balance matches the sum of posted ledger activity.
- Draft entries do not affect the balance.

### Task 2.4.6 — Implement account transaction history

**Acceptance criteria:**
- Users can retrieve transactions associated with an account in chronological or reverse chronological order.

## 2.5 Transaction accounting integration

### Task 2.5.1 — Implement the transaction module

**Acceptance criteria:**
- Transaction module is registered.
- Its services can use the accounting module.

### Task 2.5.2 — Implement transaction DTOs

**Acceptance criteria:**
- Income, expense and transfer requests have validated DTOs.

### Task 2.5.3 — Implement income journal mapping

**Accounting example:**
- Debit: Cash or bank.
- Credit: Income.

**Acceptance criteria:**
- An income transaction produces a balanced journal entry.

### Task 2.5.4 — Implement expense journal mapping

**Accounting example:**
- Debit: Expense.
- Credit: Cash or bank.

**Acceptance criteria:**
- An expense transaction produces a balanced journal entry.

### Task 2.5.5 — Implement transfer journal mapping

**Accounting example:**
- Debit: Destination asset account.
- Credit: Source asset account.

**Acceptance criteria:**
- A transfer affects two financial accounts.
- The total assets remain unchanged for a same-currency transfer.

### Task 2.5.6 — Implement transaction posting service

**Acceptance criteria:**
- A transaction and its journal entry are created atomically.
- A failed journal posting does not leave an orphaned transaction.

### Task 2.5.7 — Implement transaction idempotency

**Acceptance criteria:**
- Retrying the same request with the same idempotency key does not create a duplicate transaction.

### Task 2.5.8 — Implement transaction retrieval

**Acceptance criteria:**
- Users can retrieve individual transactions.
- Ownership is enforced.

### Task 2.5.9 — Implement transaction listing

**Acceptance criteria:**
- Users can filter transactions by date, account, type and category.
- Pagination works correctly.

### Task 2.5.10 — Implement transaction correction

**Work:**
- Reverse the original accounting entry.
- Create the replacement transaction and journal entry.

**Acceptance criteria:**
- The original posted transaction remains auditable.
- The corrected financial effect is reflected in the ledger.

### Task 2.5.11 — Implement transaction deletion policy

**Acceptance criteria:**
- Posted transactions cannot be physically deleted.
- Corrections use reversals.
- Unposted or draft records follow the documented deletion rules.

## 2.6 Accounting engine tests

### Task 2.6.1 — Test money arithmetic

### Task 2.6.2 — Test currency mismatch rejection

### Task 2.6.3 — Test journal balancing

### Task 2.6.4 — Test journal posting

### Task 2.6.5 — Test rejection of unbalanced journal entries

### Task 2.6.6 — Test journal reversal

### Task 2.6.7 — Test opening balances

### Task 2.6.8 — Test income posting

### Task 2.6.9 — Test expense posting

### Task 2.6.10 — Test same-currency transfers

### Task 2.6.11 — Test duplicate transaction prevention

### Task 2.6.12 — Test concurrent transaction posting

**Acceptance criteria for Phase 2:**
- All accounting tests pass.
- Account balances can be reconstructed from posted journal entries.
- Income, expense and transfer operations produce balanced ledger entries.
- No financial write operation can silently duplicate an accounting effect.

---

# PHASE 3 — Core Financial Records

## 3.1 Categories

### Task 3.1.1 — Create default income categories

### Task 3.1.2 — Create default expense categories

### Task 3.1.3 — Implement category listing

### Task 3.1.4 — Implement custom category creation

### Task 3.1.5 — Implement category updates

### Task 3.1.6 — Implement category archival

**Acceptance criteria:**
- Users can manage categories without changing previously recorded transaction history.

## 3.2 Income management

### Task 3.2.1 — Create income source model and DTO

### Task 3.2.2 — Implement income source creation

### Task 3.2.3 — Implement income source listing

### Task 3.2.4 — Implement expected income creation

### Task 3.2.5 — Implement expected income updates

### Task 3.2.6 — Implement expected income cancellation

### Task 3.2.7 — Implement expected income listing

### Task 3.2.8 — Implement expected income receipt workflow

**Work:**
- Allow the user to confirm receipt.
- Create the actual income transaction.
- Mark the expected income as received.
- Link the two records.

**Acceptance criteria:**
- Expected income does not affect actual account balances until receipt is confirmed.
- Receipt confirmation is idempotent.

## 3.3 Commitments and recurring expenses

### Task 3.3.1 — Implement one-time commitment creation

### Task 3.3.2 — Implement recurring commitment creation

### Task 3.3.3 — Implement commitment retrieval

### Task 3.3.4 — Implement commitment updates

### Task 3.3.5 — Implement commitment archival

### Task 3.3.6 — Implement recurrence calculation

**Acceptance criteria:**
- Supported recurrence rules produce the expected future dates.

### Task 3.3.7 — Implement commitment occurrence generation

**Acceptance criteria:**
- Recurring commitments generate individual scheduled occurrences.
- Retrying occurrence generation does not create duplicates.

### Task 3.3.8 — Implement commitment payment workflow

**Work:**
- Allow a user to mark an occurrence as paid.
- Create the corresponding expense transaction.
- Link the transaction to the occurrence.

**Acceptance criteria:**
- A paid occurrence cannot be paid twice.
- Actual account balances change only through the posted transaction.

## 3.4 Savings goals

### Task 3.4.1 — Implement savings goal creation

### Task 3.4.2 — Implement savings goal listing

### Task 3.4.3 — Implement savings goal updates

### Task 3.4.4 — Implement savings goal archival

### Task 3.4.5 — Implement savings goal progress calculation

**Acceptance criteria:**
- Progress is calculated from recorded contributions or explicitly designated savings balances.
- Goal progress is not an independently editable financial balance.

### Task 3.4.6 — Implement savings contribution recording

**Acceptance criteria:**
- Contributions are linked to actual financial activity.
- Moving money between owned accounts is represented as a transfer, not income or expense.

## 3.5 Debt management

### Task 3.5.1 — Implement debt creation

### Task 3.5.2 — Implement debt listing

### Task 3.5.3 — Implement debt updates

### Task 3.5.4 — Implement debt repayment recording

### Task 3.5.5 — Implement outstanding debt calculation

**Acceptance criteria:**
- Outstanding debt is derived from recorded debt activity.
- Repayments cannot exceed outstanding amounts without an explicit correction workflow.

---

# PHASE 4 — Financial Overview and Analytics

## 4.1 Financial summary

### Task 4.1.1 — Implement total liquid balance calculation

**Acceptance criteria:**
- The result is derived from the balances of eligible financial accounts.

### Task 4.1.2 — Implement total income calculation

### Task 4.1.3 — Implement total expense calculation

### Task 4.1.4 — Implement net cash-flow calculation

### Task 4.1.5 — Implement savings balance calculation

### Task 4.1.6 — Implement outstanding debt summary

### Task 4.1.7 — Implement upcoming commitment summary

**Acceptance criteria:**
- All summary values are derived from underlying financial records.
- Currency aggregation does not silently combine incompatible currencies.

## 4.2 Spending analysis

### Task 4.2.1 — Implement spending totals by category

### Task 4.2.2 — Implement spending totals by period

### Task 4.2.3 — Implement income totals by period

### Task 4.2.4 — Implement spending comparison between periods

### Task 4.2.5 — Implement spending trend calculation

**Acceptance criteria:**
- Aggregations use posted transactions.
- Date range boundaries are handled consistently.

## 4.3 Financial overview API

### Task 4.3.1 — Implement financial overview service

### Task 4.3.2 — Implement financial overview endpoint

**Endpoint:** `GET /api/v1/financial-overview`

### Task 4.3.3 — Add date-range filters

### Task 4.3.4 — Add category breakdown response

### Task 4.3.5 — Add financial overview integration tests

**Acceptance criteria:**
- The API returns accurate financial summaries for a user.
- The results agree with independently calculated ledger values.

---

# PHASE 5 — Deterministic Cash-Flow Forecasting

**Priority:** Critical.

The forecasting engine uses verified accounting balances and future scheduled events. It must not depend on AI calculations.

## 5.1 Forecasting foundation

### Task 5.1.1 — Create the forecasting module

### Task 5.1.2 — Define forecast input types

### Task 5.1.3 — Define forecast output types

### Task 5.1.4 — Define forecast assumptions

### Task 5.1.5 — Define forecast versioning

**Acceptance criteria:**
- Forecast inputs and outputs have explicit, validated structures.
- Each forecast records its engine version and assumptions.

## 5.2 Financial snapshot generation

### Task 5.2.1 — Implement financial snapshot creation

### Task 5.2.2 — Capture actual account balances

### Task 5.2.3 — Capture upcoming commitments

### Task 5.2.4 — Capture expected income

### Task 5.2.5 — Capture forecast-relevant savings and debt information

### Task 5.2.6 — Persist snapshot provenance

**Acceptance criteria:**
- A snapshot captures the exact information used for a forecast.
- Snapshot values can be traced to their underlying records.
- The snapshot is immutable after creation.

## 5.3 Forecast calculation

### Task 5.3.1 — Implement forecast date range generation

### Task 5.3.2 — Implement opening balance calculation

### Task 5.3.3 — Implement scheduled income application

### Task 5.3.4 — Implement scheduled expense application

### Task 5.3.5 — Implement daily projected balance calculation

### Task 5.3.6 — Implement forecast minimum balance calculation

### Task 5.3.7 — Implement negative balance detection

### Task 5.3.8 — Implement insufficient-funds detection

### Task 5.3.9 — Implement forecast result persistence

### Task 5.3.10 — Implement forecast retrieval

**Acceptance criteria:**
- The forecast is calculated from actual opening balances and explicitly identified future events.
- Every projected amount can be traced to an input or calculation.
- The same snapshot and assumptions produce reproducible results.

## 5.4 Irregular income handling

### Task 5.4.1 — Define expected income confidence levels

### Task 5.4.2 — Implement conservative income inclusion rules

### Task 5.4.3 — Implement optional income exclusion

### Task 5.4.4 — Implement delayed income assumptions

**Acceptance criteria:**
- Uncertain income is not silently treated as guaranteed cash.
- Forecast outputs distinguish confirmed funds from estimates.

## 5.5 Spending allowance

### Task 5.5.1 — Define available discretionary funds

### Task 5.5.2 — Calculate funds remaining after known commitments

### Task 5.5.3 — Calculate daily spending allowance

### Task 5.5.4 — Calculate weekly spending allowance

### Task 5.5.5 — Implement insufficient-data handling

**Acceptance criteria:**
- Allowances are derived from the forecast and documented assumptions.
- The system does not suggest an allowance when required data is insufficient.

## 5.6 Forecast API

### Task 5.6.1 — Implement forecast generation service

### Task 5.6.2 — Implement forecast generation endpoint

### Task 5.6.3 — Implement forecast history endpoint

### Task 5.6.4 — Implement forecast detail endpoint

### Task 5.6.5 — Add forecast integration tests

**Acceptance criteria:**
- Users can generate, retrieve and inspect forecasts.
- Forecasts are isolated by user and currency.

---

# PHASE 6 — Financial Time Travel and Scenario Simulation

This phase implements the MVP's most distinctive feature.

## 6.1 Scenario foundation

### Task 6.1.1 — Create the scenario module

### Task 6.1.2 — Define scenario event types

### Task 6.1.3 — Implement scenario creation

### Task 6.1.4 — Implement scenario listing

### Task 6.1.5 — Implement scenario retrieval

### Task 6.1.6 — Implement scenario updates

### Task 6.1.7 — Implement scenario deletion or archival

## 6.2 Scenario simulation

### Task 6.2.1 — Implement hypothetical expense event

### Task 6.2.2 — Implement hypothetical income event

### Task 6.2.3 — Implement delayed income event

### Task 6.2.4 — Implement additional commitment event

### Task 6.2.5 — Implement scenario input validation

### Task 6.2.6 — Implement scenario balance calculation

### Task 6.2.7 — Implement scenario shortfall detection

### Task 6.2.8 — Implement scenario comparison

### Task 6.2.9 — Persist scenario results

**Acceptance criteria:**
- A scenario can simulate changes without modifying actual transactions, journal entries or account balances.
- Results can be compared with the baseline forecast.
- Every scenario result is traceable to its input events.

## 6.3 Scenario API

### Task 6.3.1 — Implement scenario creation endpoint

### Task 6.3.2 — Implement scenario simulation endpoint

### Task 6.3.3 — Implement scenario comparison endpoint

### Task 6.3.4 — Implement scenario history endpoint

### Task 6.3.5 — Add scenario integration tests

---

# PHASE 7 — Affordability and Financial Resilience

## 7.1 Affordability assessment

### Task 7.1.1 — Create affordability assessment DTO

### Task 7.1.2 — Implement proposed purchase input validation

### Task 7.1.3 — Implement baseline forecast retrieval

### Task 7.1.4 — Implement hypothetical purchase simulation

### Task 7.1.5 — Implement upcoming commitment coverage calculation

### Task 7.1.6 — Implement post-purchase minimum balance calculation

### Task 7.1.7 — Implement affordability outcome classification

### Task 7.1.8 — Persist affordability assessment

**Acceptance criteria:**
- An affordability result comes from deterministic calculations.
- Results explain the assumptions used.
- The system can distinguish between affordable, potentially risky and insufficient-data outcomes.

## 7.2 Financial resilience

### Task 7.2.1 — Define resilience indicators

Initial indicators:
- Upcoming commitment coverage.
- Emergency savings coverage.
- Exposure to delayed income.
- Available liquid funds.
- Shortfall frequency.

### Task 7.2.2 — Implement commitment coverage calculation

### Task 7.2.3 — Implement emergency savings coverage calculation

### Task 7.2.4 — Implement delayed income exposure calculation

### Task 7.2.5 — Implement liquidity indicator calculation

### Task 7.2.6 — Implement resilience assessment aggregation

### Task 7.2.7 — Persist resilience assessment

**Acceptance criteria:**
- Every indicator has a transparent formula.
- Missing data is represented as unavailable rather than fabricated.
- The result does not imply an unsupported creditworthiness or personal worthiness score.

## 7.3 API

### Task 7.3.1 — Implement affordability endpoint

### Task 7.3.2 — Implement resilience endpoint

### Task 7.3.3 — Add affordability tests

### Task 7.3.4 — Add resilience tests

---

# PHASE 8 — AI Financial Decision Coach

**Priority:** Important, but dependent on the deterministic financial services.

## 8.1 AI integration foundation

### Task 8.1.1 — Create the AI coach module

### Task 8.1.2 — Configure the OpenRouter client

### Task 8.1.3 — Add AI provider environment configuration

### Task 8.1.4 — Implement AI request timeout handling

### Task 8.1.5 — Implement AI provider error handling

### Task 8.1.6 — Implement model response logging metadata

**Acceptance criteria:**
- The backend can communicate with the configured model.
- API failures do not crash the application.
- Sensitive financial information is not unnecessarily written to logs.

## 8.2 Structured intent classification

### Task 8.2.1 — Define supported financial question intents

Initial intents:
- Financial summary.
- Spending explanation.
- Cash-flow forecast.
- Purchase affordability.
- Scenario simulation.
- Savings planning.
- Commitment prioritization.

### Task 8.2.2 — Define the intent classification schema

### Task 8.2.3 — Implement structured intent extraction

### Task 8.2.4 — Validate model-generated structured output

### Task 8.2.5 — Implement unsupported intent handling

### Task 8.2.6 — Add intent classification tests

**Acceptance criteria:**
- Model responses are parsed into validated structured data.
- Invalid or incomplete output is rejected or sent through a controlled retry.
- The model cannot directly execute arbitrary backend operations.

## 8.3 Controlled financial tools

### Task 8.3.1 — Define the financial tool registry

### Task 8.3.2 — Register financial summary tool

### Task 8.3.3 — Register spending analysis tool

### Task 8.3.4 — Register forecast tool

### Task 8.3.5 — Register affordability tool

### Task 8.3.6 — Register scenario simulation tool

### Task 8.3.7 — Implement tool input validation

### Task 8.3.8 — Implement user authorization for tool execution

### Task 8.3.9 — Implement tool execution audit records

**Acceptance criteria:**
- The AI can only invoke explicitly registered tools.
- Each tool validates its arguments and user ownership.
- Financial calculations remain within deterministic backend services.

## 8.4 Financial explanation

### Task 8.4.1 — Define the financial explanation input schema

### Task 8.4.2 — Implement context preparation

**Work:**
- Retrieve verified results from deterministic services.
- Include relevant supporting figures.
- Distinguish recorded facts from estimates.

### Task 8.4.3 — Define AI response schema

### Task 8.4.4 — Implement financial explanation generation

### Task 8.4.5 — Validate AI explanation output

### Task 8.4.6 — Implement unsupported claim handling

### Task 8.4.7 — Add explanation accuracy tests

**Acceptance criteria:**
- The AI explains supplied results without inventing balances or forecasts.
- Estimates are clearly identified.
- Responses are understandable and non-judgmental.
- The AI does not present unsupported assumptions as facts.

## 8.5 Conversation management

### Task 8.5.1 — Implement conversation creation

### Task 8.5.2 — Implement conversation listing

### Task 8.5.3 — Implement conversation retrieval

### Task 8.5.4 — Implement message persistence

### Task 8.5.5 — Implement conversation ownership checks

### Task 8.5.6 — Implement conversation deletion or archival

### Task 8.5.7 — Implement AI chat endpoint

### Task 8.5.8 — Add conversation integration tests

**Acceptance criteria:**
- Users can have multiple conversations.
- Conversation history is isolated by user.
- The AI can use relevant conversation context without treating previous model claims as verified financial records.

---

# PHASE 9 — Notifications and Proactive Coaching

## 9.1 Notification foundation

### Task 9.1.1 — Create notification module

### Task 9.1.2 — Implement notification creation service

### Task 9.1.3 — Implement notification listing

### Task 9.1.4 — Implement notification read status

### Task 9.1.5 — Implement notification preferences

## 9.2 Background processing

### Task 9.2.1 — Configure Redis connection

### Task 9.2.2 — Configure BullMQ

### Task 9.2.3 — Create notification queue

### Task 9.2.4 — Implement scheduled job processing

### Task 9.2.5 — Implement duplicate notification prevention

### Task 9.2.6 — Implement failed job handling

## 9.3 Financial alerts

### Task 9.3.1 — Implement upcoming commitment reminder

### Task 9.3.2 — Implement forecast shortfall alert

### Task 9.3.3 — Implement delayed income alert

### Task 9.3.4 — Implement low liquidity alert

### Task 9.3.5 — Implement configurable notification frequency

**Acceptance criteria:**
- Alerts are based on actual records or deterministic forecasts.
- Users can control notification preferences.
- Duplicate alerts are prevented.

---

# PHASE 10 — Flutter Application Foundation

## 10.1 Mobile architecture

### Task 10.1.1 — Create the core directory structure

### Task 10.1.2 — Create shared constants

### Task 10.1.3 — Create shared error types

### Task 10.1.4 — Create shared loading states

### Task 10.1.5 — Create reusable API client

### Task 10.1.6 — Configure API base URL

### Task 10.1.7 — Configure authentication token handling

### Task 10.1.8 — Create reusable API response models

### Task 10.1.9 — Create reusable form validation utilities

**Acceptance criteria:**
- Feature modules can access shared networking, errors and UI utilities.

## 10.2 Authentication screens

### Task 10.2.1 — Create welcome screen

### Task 10.2.2 — Create sign-in screen

### Task 10.2.3 — Create registration screen

### Task 10.2.4 — Implement authentication form validation

### Task 10.2.5 — Connect sign-in to Supabase

### Task 10.2.6 — Connect registration to Supabase

### Task 10.2.7 — Implement session persistence

### Task 10.2.8 — Implement sign-out

### Task 10.2.9 — Implement authenticated route protection

**Acceptance criteria:**
- Users can register, sign in, maintain a session and sign out.

## 10.3 Onboarding

### Task 10.3.1 — Create onboarding introduction screen

### Task 10.3.2 — Create currency selection screen

### Task 10.3.3 — Create timezone selection screen

### Task 10.3.4 — Create financial account setup screen

### Task 10.3.5 — Create opening balance input screen

### Task 10.3.6 — Connect onboarding profile creation

### Task 10.3.7 — Connect financial account creation

### Task 10.3.8 — Connect opening balance posting

### Task 10.3.9 — Implement onboarding completion state

**Acceptance criteria:**
- A new user can complete onboarding and establish their initial financial position.

---

# PHASE 11 — Flutter Financial Record Management

## 11.1 Financial accounts

### Task 11.1.1 — Create account model

### Task 11.1.2 — Create account repository

### Task 11.1.3 — Create account state provider

### Task 11.1.4 — Create account list screen

### Task 11.1.5 — Create account form

### Task 11.1.6 — Connect account creation API

### Task 11.1.7 — Connect account update API

### Task 11.1.8 — Connect account details API

**Acceptance criteria:**
- Users can create and manage financial accounts from the app.

## 11.2 Transaction management

### Task 11.2.1 — Create transaction model

### Task 11.2.2 — Create transaction repository

### Task 11.2.3 — Create transaction state provider

### Task 11.2.4 — Create transaction list screen

### Task 11.2.5 — Create transaction details screen

### Task 11.2.6 — Create income entry form

### Task 11.2.7 — Create expense entry form

### Task 11.2.8 — Create transfer entry form

### Task 11.2.9 — Implement transaction form validation

### Task 11.2.10 — Connect income creation API

### Task 11.2.11 — Connect expense creation API

### Task 11.2.12 — Connect transfer creation API

### Task 11.2.13 — Implement transaction filters

### Task 11.2.14 — Implement transaction pagination

### Task 11.2.15 — Implement transaction correction interface

**Acceptance criteria:**
- Users can record, view and correct financial transactions.
- The app displays server-confirmed financial results.

## 11.3 Categories

### Task 11.3.1 — Create category model

### Task 11.3.2 — Create category repository

### Task 11.3.3 — Implement category retrieval

### Task 11.3.4 — Implement custom category creation screen

### Task 11.3.5 — Connect custom category API

**Acceptance criteria:**
- Users can select system categories and create their own categories.

## 11.4 Income management

### Task 11.4.1 — Create expected income model

### Task 11.4.2 — Create expected income repository

### Task 11.4.3 — Create expected income list screen

### Task 11.4.4 — Create expected income form

### Task 11.4.5 — Connect expected income creation API

### Task 11.4.6 — Implement expected income receipt confirmation

**Acceptance criteria:**
- Users can record future income and confirm when it is received.

## 11.5 Commitments

### Task 11.5.1 — Create commitment model

### Task 11.5.2 — Create commitment repository

### Task 11.5.3 — Create commitment list screen

### Task 11.5.4 — Create commitment form

### Task 11.5.5 — Implement recurrence selection

### Task 11.5.6 — Connect commitment creation API

### Task 11.5.7 — Implement payment confirmation interface

### Task 11.5.8 — Connect commitment payment API

**Acceptance criteria:**
- Users can manage upcoming bills and recurring commitments.

## 11.6 Savings and debt

### Task 11.6.1 — Create savings goal model

### Task 11.6.2 — Create savings goal list screen

### Task 11.6.3 — Create savings goal form

### Task 11.6.4 — Connect savings goal APIs

### Task 11.6.5 — Create debt model

### Task 11.6.6 — Create debt list screen

### Task 11.6.7 — Create debt form

### Task 11.6.8 — Implement debt repayment interface

### Task 11.6.9 — Connect debt APIs

**Acceptance criteria:**
- Users can track savings goals and outstanding debts.

---

# PHASE 12 — Flutter Dashboard and Forecasting Experience

## 12.1 Dashboard

### Task 12.1.1 — Create dashboard layout

### Task 12.1.2 — Create total balance component

### Task 12.1.3 — Create income summary component

### Task 12.1.4 — Create expense summary component

### Task 12.1.5 — Create upcoming commitments component

### Task 12.1.6 — Create recent transactions component

### Task 12.1.7 — Create dashboard repository

### Task 12.1.8 — Connect financial overview API

### Task 12.1.9 — Implement dashboard loading state

### Task 12.1.10 — Implement dashboard error state

**Acceptance criteria:**
- Dashboard figures match the backend financial overview.

## 12.2 Forecasting experience

### Task 12.2.1 — Create forecast model

### Task 12.2.2 — Create forecast repository

### Task 12.2.3 — Create forecast state provider

### Task 12.2.4 — Create forecast screen

### Task 12.2.5 — Create forecast balance chart

### Task 12.2.6 — Create upcoming shortfall component

### Task 12.2.7 — Create daily allowance component

### Task 12.2.8 — Connect forecast generation API

### Task 12.2.9 — Connect forecast history API

### Task 12.2.10 — Display forecast assumptions

### Task 12.2.11 — Display confirmed versus estimated events

### Task 12.2.12 — Implement insufficient-data state

**Acceptance criteria:**
- Users can understand projected balances, potential shortfalls and spending allowances.
- Estimates and recorded facts are visually distinguishable.

## 12.3 Financial time travel

### Task 12.3.1 — Create scenario model

### Task 12.3.2 — Create scenario repository

### Task 12.3.3 — Create scenario state provider

### Task 12.3.4 — Create scenario input screen

### Task 12.3.5 — Create hypothetical expense input

### Task 12.3.6 — Create hypothetical income input

### Task 12.3.7 — Create delayed income input

### Task 12.3.8 — Connect scenario simulation API

### Task 12.3.9 — Create baseline versus scenario comparison view

### Task 12.3.10 — Display scenario shortfalls

### Task 12.3.11 — Implement scenario save and retrieval

**Acceptance criteria:**
- Users can simulate financial decisions and compare their effects without changing actual financial records.

## 12.4 Affordability and resilience screens

### Task 12.4.1 — Create purchase affordability input screen

### Task 12.4.2 — Connect affordability API

### Task 12.4.3 — Create affordability result component

### Task 12.4.4 — Create resilience overview screen

### Task 12.4.5 — Create commitment coverage component

### Task 12.4.6 — Create emergency savings coverage component

### Task 12.4.7 — Create delayed income exposure component

### Task 12.4.8 — Connect resilience API

**Acceptance criteria:**
- Users can inspect affordability assessments and transparent resilience indicators.

---

# PHASE 13 — Flutter AI Coach

## 13.1 Chat interface

### Task 13.1.1 — Create conversation model

### Task 13.1.2 — Create message model

### Task 13.1.3 — Create conversation repository

### Task 13.1.4 — Create chat state provider

### Task 13.1.5 — Create conversation list screen

### Task 13.1.6 — Create chat screen

### Task 13.1.7 — Create message bubble component

### Task 13.1.8 — Create message input component

### Task 13.1.9 — Implement send message interaction

### Task 13.1.10 — Connect AI chat API

### Task 13.1.11 — Implement streaming or loading feedback as supported by the API

### Task 13.1.12 — Implement conversation history retrieval

### Task 13.1.13 — Implement AI error state

## 13.2 Financial explanation interface

### Task 13.2.1 — Create supporting figures component

### Task 13.2.2 — Create fact versus estimate indicator

### Task 13.2.3 — Create forecast reference component

### Task 13.2.4 — Create scenario result reference component

### Task 13.2.5 — Create suggested follow-up question component

**Acceptance criteria:**
- The chat interface clearly distinguishes explanations from verified financial figures.
- Users can inspect supporting results rather than relying only on conversational claims.

---

# PHASE 14 — Offline Support and Synchronization

Offline functionality should be introduced after the core online financial workflows are stable.

## 14.1 Local database

### Task 14.1.1 — Add Drift dependencies

### Task 14.1.2 — Initialize local SQLite database

### Task 14.1.3 — Create local transaction table

### Task 14.1.4 — Create local category table

### Task 14.1.5 — Create local account cache table

### Task 14.1.6 — Create local synchronization queue table

### Task 14.1.7 — Implement local database migrations

## 14.2 Offline transaction entry

### Task 14.2.1 — Implement local transaction creation

### Task 14.2.2 — Implement local transaction listing

### Task 14.2.3 — Add local transaction pending status

### Task 14.2.4 — Display synchronization status

**Acceptance criteria:**
- Users can record transactions without an internet connection.
- Locally created transactions remain available after restarting the application.

## 14.3 Synchronization

### Task 14.3.1 — Define synchronization operation schema

### Task 14.3.2 — Assign stable UUIDs to offline operations

### Task 14.3.3 — Implement pending operation retrieval

### Task 14.3.4 — Implement synchronization request API

### Task 14.3.5 — Implement server-side idempotent synchronization

### Task 14.3.6 — Implement synchronization response processing

### Task 14.3.7 — Implement successful operation acknowledgement

### Task 14.3.8 — Implement retry handling

### Task 14.3.9 — Implement synchronization conflict detection

### Task 14.3.10 — Implement conflict resolution interface

### Task 14.3.11 — Implement synchronization status display

**Acceptance criteria:**
- Retried operations do not create duplicate financial transactions.
- Conflicts are explicit and do not silently overwrite posted financial records.
- Server-confirmed balances remain authoritative.

---

# PHASE 15 — API Documentation and Integration

## 15.1 API documentation

### Task 15.1.1 — Install Swagger dependencies

### Task 15.1.2 — Configure Swagger document generation

### Task 15.1.3 — Add API tags

### Task 15.1.4 — Document authentication requirements

### Task 15.1.5 — Document request DTOs

### Task 15.1.6 — Document response DTOs

### Task 15.1.7 — Document error responses

### Task 15.1.8 — Document pagination

**Acceptance criteria:**
- Swagger accurately represents implemented endpoints.
- The documentation can be accessed in the development environment.

## 15.2 API integration verification

### Task 15.2.1 — Test authentication flow end to end

### Task 15.2.2 — Test financial account creation end to end

### Task 15.2.3 — Test income recording end to end

### Task 15.2.4 — Test expense recording end to end

### Task 15.2.5 — Test transfer recording end to end

### Task 15.2.6 — Test forecast generation end to end

### Task 15.2.7 — Test scenario simulation end to end

### Task 15.2.8 — Test AI chat end to end

### Task 15.2.9 — Test cross-user authorization end to end

---

# PHASE 16 — Quality Assurance and MVP Release

## 16.1 Backend quality

### Task 16.1.1 — Review accounting test coverage

### Task 16.1.2 — Review forecasting test coverage

### Task 16.1.3 — Review scenario test coverage

### Task 16.1.4 — Review AI tool authorization tests

### Task 16.1.5 — Review database ownership constraints

### Task 16.1.6 — Review API validation

### Task 16.1.7 — Review idempotency behavior

### Task 16.1.8 — Run backend unit tests

### Task 16.1.9 — Run backend integration tests

## 16.2 Mobile quality

### Task 16.2.1 — Run Flutter analyzer

### Task 16.2.2 — Run Flutter unit tests

### Task 16.2.3 — Run Flutter widget tests

### Task 16.2.4 — Test authentication screens

### Task 16.2.5 — Test transaction entry screens

### Task 16.2.6 — Test dashboard loading and error states

### Task 16.2.7 — Test forecast screens

### Task 16.2.8 — Test scenario screens

### Task 16.2.9 — Test chat interface

### Task 16.2.10 — Test offline transaction entry

## 16.3 Security and reliability

### Task 16.3.1 — Review secret handling

### Task 16.3.2 — Review authentication expiration behavior

### Task 16.3.3 — Review authorization on financial endpoints

### Task 16.3.4 — Review sensitive logging

### Task 16.3.5 — Test duplicate financial requests

### Task 16.3.6 — Test failed database transactions

### Task 16.3.7 — Test AI provider downtime

### Task 16.3.8 — Test Redis downtime behavior

### Task 16.3.9 — Review backup and recovery procedures

## 16.4 Deployment

### Task 16.4.1 — Configure production environment variables

### Task 16.4.2 — Configure production database

### Task 16.4.3 — Configure production Redis

### Task 16.4.4 — Configure backend deployment

### Task 16.4.5 — Apply production database migrations

### Task 16.4.6 — Configure production API URL in Flutter

### Task 16.4.7 — Build Android release application

### Task 16.4.8 — Perform production smoke tests

### Task 16.4.9 — Verify production authentication

### Task 16.4.10 — Verify production financial transaction posting

### Task 16.4.11 — Verify production forecasting

### Task 16.4.12 — Verify production AI coach

**MVP release acceptance criteria:**
- Users can register and establish their financial profile.
- Users can record income, expenses and transfers.
- Account balances are derived from the accounting ledger.
- Users can record future income and commitments.
- Users can view their financial position.
- Users can generate deterministic cash-flow forecasts.
- Users can simulate hypothetical financial decisions.
- Users can assess purchase affordability.
- Users can ask financial questions and receive explanations grounded in verified data.
- Users can use core transaction entry features offline and synchronize later.
- Financial records are isolated between users.

---

# 4. Recommended MVP implementation order

The phases above define the complete implementation sequence. The following milestones help manage delivery and avoid building too many features before the financial foundation is proven.

| Milestone | Included phases | Expected outcome |
|---|---|---|
| M1 — Foundation | 0–1 | Working backend, Flutter app, database and authentication |
| M2 — Financial core | 2–3 | Reliable accounting ledger and financial record management |
| M3 — Financial intelligence | 4–5 | Financial overview and cash-flow forecasting |
| M4 — Time travel | 6–7 | Scenario simulation and affordability assessments |
| M5 — AI coach | 8 | Grounded financial question answering |
| M6 — Mobile experience | 10–13 | Complete core Flutter user experience |
| M7 — Reliability | 9, 14–16 | Notifications, offline sync, testing and deployment |

For the first usable MVP, prioritize M1 through M5 and the essential parts of M6. Notifications, extensive resilience scoring and advanced offline synchronization can follow once the main financial workflows are reliable.

# 5. Engineering workstreams

For a two-engineer team, divide responsibilities as follows.

## Engineer A — Backend, Database and Accounting

**Primary ownership:**
- Phase 0: Backend foundation.
- Phase 1: Database and authentication.
- Phase 2: Accounting engine.
- Phase 3: Financial records.
- Phase 4: Financial overview.
- Phase 5: Forecasting engine.
- Phase 6: Scenario engine.
- Phase 7: Affordability and resilience.
- Phase 9: Notification backend.
- Phase 15: API documentation and integration.

**Primary responsibility:** Ensure that financial data, calculations, APIs and database operations are correct, consistent and secure.

## Engineer B — AI/ML and Flutter

**Primary ownership:**
- Phase 0: Flutter foundation.
- Phase 8: AI coach, in coordination with Engineer A's financial tool interfaces.
- Phase 10: Flutter application foundation.
- Phase 11: Financial record management UI.
- Phase 12: Dashboard and forecasting UI.
- Phase 13: AI coach UI.
- Phase 14: Offline Flutter implementation.

**Primary responsibility:** Build the mobile experience and AI interaction layer while consuming the backend's validated financial services.

## Shared responsibilities

Both engineers should participate in:

- API contract reviews.
- Cross-module integration tests.
- Financial calculation verification.
- Security reviews.
- End-to-end testing.
- Release validation.

The backend engineer should publish stable API contracts before the mobile engineer implements each corresponding integration. The mobile engineer can build screens using mock repositories while waiting for those endpoints.

# 6. Definition of Done

A task is complete only when:

1. Its stated functionality has been implemented.
2. Its acceptance criteria have been met.
3. Relevant unit or widget tests pass.
4. Relevant integration tests pass where applicable.
5. No unrelated functionality has been changed.
6. Error and edge cases are handled.
7. Code follows the project's architecture and naming conventions.
8. The implementation has been reviewed.
9. The task has been updated in the project tracker.

**Important:** Do not mark a task complete simply because its code has been written. It must be tested and its expected behavior demonstrated.

---

# 7. Instructions for the coding agent

When executing this document:

1. Read the architecture, database schema and API specification before implementation.
2. Identify the next incomplete task whose dependencies are satisfied.
3. Implement only that task.
4. Add or update the relevant tests.
5. Run the required checks.
6. Report the files created or modified.
7. Report the test commands and their results.
8. Explain any assumptions or blockers.
9. Stop and wait for the developer's review before proceeding to the next task.

Do not implement an entire phase in one execution.

Each task should result in a small, reviewable change that can be tested independently.

If an implementation detail conflicts with the architecture, database schema or API specification, report the conflict before making an architectural change.

Do not silently expand the task scope.

# 8. Explicitly deferred features

The following are not required for the first MVP release:

- Bank account integrations.
- Automatic Mobile Money transaction imports.
- Automated bank statement reconciliation.
- Machine-learning-based spending predictions.
- Investment portfolio management.
- Credit scoring.
- Loan recommendations.
- Advanced multi-currency foreign exchange accounting.
- Shared household financial accounts.
- Financial advisor marketplace.
- Complex AI agent autonomy.

These features should only be introduced after the core accounting, forecasting and AI explanation workflows have been validated.