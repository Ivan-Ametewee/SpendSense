# SpendSense AI — Database Schema

**Document:** `database-schema.md`  
**Version:** 1.0  
**Status:** Initial implementation specification  
**Database:** PostgreSQL (Supabase)  
**ORM:** Prisma  
**Backend:** NestJS + TypeScript

---

## 1. Purpose

This document defines the database architecture and schema for SpendSense AI.

The database must support:

- Personal financial accounts.
- Income and expense records.
- Double-entry accounting.
- Financial commitments and recurring events.
- Expected and irregular income.
- Savings goals.
- Borrowed and lent money.
- Cash-flow forecasts.
- Financial snapshots.
- Financial time-travel scenarios.
- Affordability assessments.
- Financial resilience indicators.
- AI conversations.
- Notifications.
- Offline synchronization.
- Audit trails.

PostgreSQL is the primary source of truth. SQLite is used by the Flutter application for local persistence and offline functionality.

## 2. Database design principles

### 2.1 Data ownership

Every user-owned financial record must have a clear ownership relationship.

All queries involving user-owned records must be scoped to the authenticated user.

Never trust a `userId` supplied by a client as proof of ownership.

### 2.2 Monetary representation

All monetary amounts must use integer minor units.

For Ghanaian cedis:

| Amount | Stored value |
|---|---:|
| GH₵1.00 | 100 |
| GH₵25.50 | 2,550 |
| GH₵150.00 | 15,000 |
| GH₵2,400.00 | 240,000 |

Use PostgreSQL `BIGINT` and Prisma `BigInt`.

Do not use JavaScript `number`, TypeScript floating-point arithmetic, or Dart `double` for authoritative monetary calculations.

Use `bigint` in TypeScript domain logic and `int` in Dart. Serialize monetary values as decimal strings in JSON to avoid JavaScript precision loss.

Currency must always be explicitly recorded.

### 2.3 Currency handling

Every financial account has a currency.

Every financial transaction has a currency.

Every journal entry has a currency.

The initial MVP should support GHS, but the schema must not assume that every user will always transact in one currency.

For the initial release, prevent cross-currency transfers unless an explicit exchange-rate and conversion workflow is implemented.

### 2.4 Dates and timezones

Store timestamps in PostgreSQL `TIMESTAMPTZ`.

Use UTC for server timestamps.

Store the user's preferred IANA timezone, such as `Africa/Accra`, in their preferences.

Date-only financial events, such as bill due dates, should use PostgreSQL `DATE` rather than converting them unnecessarily into timestamps.

### 2.5 Financial record immutability

Posted accounting entries must not be edited or deleted.

Corrections must be performed through reversal entries and replacement transactions.

Draft records may be edited before posting.

### 2.6 Financial facts versus estimates

The database must distinguish:

- Actual recorded income.
- Expected income.
- Confirmed expenses.
- Planned expenses.
- Estimated expenses.
- Hypothetical scenario events.

Never combine these categories without preserving their original classification.

---

# 3. Database Domain Organization

The database is divided into the following logical domains.

| Domain | Responsibility |
|---|---|
| Identity | Users and preferences |
| Accounts | Financial accounts |
| Accounting | Chart of accounts and journal entries |
| Transactions | Recorded financial activities |
| Income | Income sources and expected payments |
| Commitments | Upcoming financial obligations |
| Recurring | Recurring financial event definitions |
| Savings | Savings goals and contributions |
| Debts | Borrowed and lent money |
| Forecasting | Financial snapshots and projections |
| Scenarios | Hypothetical financial decisions |
| Affordability | Purchase assessments |
| Resilience | Financial preparedness indicators |
| AI | Conversations and messages |
| Notifications | Alerts and notification preferences |
| Synchronization | Offline operations and device states |
| Audit | Sensitive operation history |

These are logical domains within one PostgreSQL database, not separate databases.

# 4. Entity Relationship Overview

The main relationships are:

```mermaid
erDiagram
    USER ||--o{ ACCOUNT : owns
    USER ||--o{ TRANSACTION : records
    USER ||--o{ INCOME_SOURCE : manages
    USER ||--o{ COMMITMENT : manages
    USER ||--o{ SAVINGS_GOAL : creates
    USER ||--o{ DEBT : manages
    USER ||--o{ FORECAST : generates
    USER ||--o{ SCENARIO : creates
    USER ||--o{ CONVERSATION : owns

    ACCOUNT ||--o{ TRANSACTION : contains
    TRANSACTION ||--o| JOURNAL_ENTRY : posts
    JOURNAL_ENTRY ||--|{ JOURNAL_LINE : contains
    LEDGER_ACCOUNT ||--o{ JOURNAL_LINE : receives

    INCOME_SOURCE ||--o{ EXPECTED_INCOME : generates
    COMMITMENT ||--o{ SCHEDULED_EVENT : generates
    SAVINGS_GOAL ||--o{ SAVINGS_CONTRIBUTION : receives
    DEBT ||--o{ DEBT_PAYMENT : receives

    FINANCIAL_SNAPSHOT ||--o{ SNAPSHOT_ACCOUNT : contains
    FINANCIAL_SNAPSHOT ||--o{ SNAPSHOT_EVENT : contains
    FINANCIAL_SNAPSHOT ||--o{ FORECAST : informs

    SCENARIO ||--o{ SCENARIO_EVENT : contains
    SCENARIO ||--o{ SCENARIO_RESULT : produces

    CONVERSATION ||--o{ AI_MESSAGE : contains
    USER ||--o{ NOTIFICATION : receives
    USER ||--o{ SYNC_OPERATION : creates
    USER ||--o{ AUDIT_LOG : generates
```

# 5. Enumerations

Define shared enums in `prisma/schema.prisma`.

```prisma
enum AccountType {
  CASH
  BANK
  MOBILE_MONEY
  SAVINGS
  OTHER
}

enum TransactionType {
  INCOME
  EXPENSE
  TRANSFER
  ADJUSTMENT
}

enum TransactionStatus {
  DRAFT
  POSTED
  REVERSED
  VOIDED
}

enum TransactionSource {
  MANUAL
  AI_ASSISTED
  IMPORTED
  RECURRING
  SYSTEM
}

enum LedgerAccountType {
  ASSET
  LIABILITY
  EQUITY
  INCOME
  EXPENSE
}

enum NormalBalance {
  DEBIT
  CREDIT
}

enum JournalEntryStatus {
  DRAFT
  POSTED
  REVERSED
}

enum FinancialEventStatus {
  EXPECTED
  CONFIRMED
  RECEIVED
  PAID
  DELAYED
  CANCELLED
  OVERDUE
}

enum IncomeFrequency {
  ONE_TIME
  DAILY
  WEEKLY
  BIWEEKLY
  MONTHLY
  QUARTERLY
  YEARLY
  IRREGULAR
}

enum CommitmentFrequency {
  ONE_TIME
  DAILY
  WEEKLY
  BIWEEKLY
  MONTHLY
  QUARTERLY
  YEARLY
  CUSTOM
}

enum CommitmentPriority {
  CRITICAL
  HIGH
  MEDIUM
  LOW
}

enum CommitmentStatus {
  ACTIVE
  PAUSED
  COMPLETED
  CANCELLED
}

enum ConfidenceLevel {
  LOW
  MEDIUM
  HIGH
}

enum DebtType {
  MONEY_OWED
  MONEY_LENT
}

enum DebtStatus {
  ACTIVE
  PARTIALLY_PAID
  SETTLED
  CANCELLED
}

enum ForecastStatus {
  PENDING
  PROCESSING
  COMPLETED
  FAILED
  STALE
}

enum ForecastEventType {
  CONFIRMED_INCOME
  EXPECTED_INCOME
  CONFIRMED_EXPENSE
  EXPECTED_EXPENSE
  COMMITMENT
  DEBT_REPAYMENT
  SAVINGS_CONTRIBUTION
}

enum ScenarioEventType {
  ONE_TIME_INCOME
  ONE_TIME_EXPENSE
  INCOME_DELAY
  INCOME_CHANGE
  EXPENSE_CHANGE
  RECURRING_EXPENSE_CHANGE
  SAVINGS_ADJUSTMENT
  DEBT_PAYMENT
}

enum AffordabilityStatus {
  COMFORTABLE
  POSSIBLE_WITH_CAUTION
  NOT_RECOMMENDED
  INSUFFICIENT_INFORMATION
}

enum NotificationType {
  UPCOMING_BILL
  CASH_SHORTFALL
  INCOME_DELAY
  SAFETY_BUFFER_BREACH
  SAVINGS_MILESTONE
  SPENDING_ALERT
  GENERAL
}

enum NotificationStatus {
  PENDING
  SENT
  READ
  FAILED
  DISMISSED
}

enum MessageRole {
  USER
  ASSISTANT
  SYSTEM
  TOOL
}

enum SyncOperationStatus {
  PENDING
  PROCESSING
  SYNCED
  FAILED
  CONFLICT
}

enum SyncOperationType {
  CREATE_TRANSACTION
  UPDATE_TRANSACTION
  REVERSE_TRANSACTION
  CREATE_COMMITMENT
  UPDATE_COMMITMENT
  CREATE_ACCOUNT
  UPDATE_ACCOUNT
}

enum AuditAction {
  CREATE
  UPDATE
  POST
  REVERSE
  DELETE
  LOGIN
  LOGOUT
  SETTINGS_CHANGE
}
```

# 6. Core Prisma Models

The following models establish the initial database schema.

They are organized by domain. All monetary values are represented in minor units.

## 6.1 User and preferences

```prisma
model User {
  id        String   @id @default(uuid()) @db.Uuid
  email     String   @unique
  fullName  String?  @map("full_name")
  avatarUrl String?  @map("avatar_url")

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  preference UserPreference?

  accounts          Account[]
  transactions      Transaction[]
  categories        TransactionCategory[]
  incomeSources     IncomeSource[]
  expectedIncome    ExpectedIncome[]
  commitments       FinancialCommitment[]
  scheduledEvents   ScheduledEvent[]
  savingsGoals      SavingsGoal[]
  debts             Debt[]
  forecasts         Forecast[]
  snapshots         FinancialSnapshot[]
  scenarios         Scenario[]
  affordability     AffordabilityAssessment[]
  resilience        ResilienceSnapshot[]
  conversations     Conversation[]
  notifications     Notification[]
  notificationPrefs NotificationPreference?
  syncOperations    SyncOperation[]
  deviceSyncStates  DeviceSyncState[]
  auditLogs         AuditLog[]

  @@map("users")
}

model UserPreference {
  id     String @id @default(uuid()) @db.Uuid
  userId String @unique @map("user_id") @db.Uuid

  defaultCurrency String @default("GHS") @map("default_currency") @db.VarChar(3)
  timezone        String @default("Africa/Accra")
  safetyBuffer    BigInt @default(0) @map("safety_buffer")
  weekStartsOn    Int    @default(1) @map("week_starts_on")

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@map("user_preferences")
}
```

The `User.id` must map to the authenticated Supabase Auth identity. The implementation must ensure the identity is provisioned correctly before creating application-owned records.

## 6.2 Financial accounts

```prisma
model Account {
  id     String @id @default(uuid()) @db.Uuid
  userId String @map("user_id") @db.Uuid

  name        String
  accountType AccountType @map("account_type")
  currency    String      @db.VarChar(3)

  openingBalance BigInt @default(0) @map("opening_balance")

  isActive  Boolean  @default(true) @map("is_active")
  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  user         User          @relation(fields: [userId], references: [id])
  transactions Transaction[]

  @@index([userId, isActive])
  @@map("accounts")
}
```

Account balances should be calculated from opening balances and posted journal entries.

A cached balance may be maintained for performance, but the journal must remain the authoritative source.

## 6.3 Transaction categories

```prisma
model TransactionCategory {
  id     String @id @default(uuid()) @db.Uuid
  userId String @map("user_id") @db.Uuid

  name        String
  description String?
  type        TransactionType

  icon      String?
  color     String?
  isDefault Boolean @default(false) @map("is_default")
  isActive  Boolean @default(true) @map("is_active")

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  user         User          @relation(fields: [userId], references: [id])
  transactions Transaction[]

  @@unique([userId, name, type])
  @@index([userId, type])
  @@map("transaction_categories")
}
```

Default categories should be provisioned for new users. User-created categories should remain user-owned.

Transfers should not require an income or expense category.

## 6.4 Transactions

```prisma
model Transaction {
  id     String @id @default(uuid()) @db.Uuid
  userId String @map("user_id") @db.Uuid

  accountId  String  @map("account_id") @db.Uuid
  categoryId String? @map("category_id") @db.Uuid

  type        TransactionType
  status      TransactionStatus @default(DRAFT)
  source      TransactionSource @default(MANUAL)

  amount      BigInt
  currency    String @db.VarChar(3)
  description String?

  transactionDate DateTime @map("transaction_date")

  idempotencyKey String? @map("idempotency_key")

  transferGroupId String? @map("transfer_group_id") @db.Uuid

  reversedById String? @unique @map("reversed_by_id") @db.Uuid

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  user     User                 @relation(fields: [userId], references: [id])
  account  Account              @relation(fields: [accountId], references: [id])
  category TransactionCategory? @relation(fields: [categoryId], references: [id])

  journalEntry JournalEntry?

  @@unique([userId, idempotencyKey])
  @@index([userId, transactionDate])
  @@index([userId, type, status])
  @@index([accountId, transactionDate])
  @@map("transactions")
}
```

Important rules:

- `amount` must be positive.
- The transaction type determines the accounting treatment.
- The transaction currency must match the account currency in the initial implementation.
- `idempotencyKey` prevents duplicate submissions.
- A transfer is represented by one business operation that produces a balanced journal entry affecting two ledger accounts.
- A reversal creates a separate transaction and journal entry.

The `reversedById` relation above is an optional reference field; the production migration should also enforce that the referenced transaction belongs to the same user.

## 6.5 Accounting chart of accounts

```prisma
model LedgerAccount {
  id     String @id @default(uuid()) @db.Uuid
  userId String @map("user_id") @db.Uuid

  code String
  name String

  accountType  LedgerAccountType @map("account_type")
  normalBalance NormalBalance    @map("normal_balance")

  currency String @db.VarChar(3)

  isSystem  Boolean @default(false) @map("is_system")
  isActive  Boolean @default(true) @map("is_active")

  createdAt DateTime @default(now()) @map("created_at")

  journalLines JournalLine[]

  @@unique([userId, code])
  @@index([userId, accountType])
  @@map("ledger_accounts")
}
```

Each user should receive a default chart of accounts during account initialization.

Examples:

| Code | Name | Type |
|---|---|---|
| 1000 | Cash | ASSET |
| 1010 | Bank | ASSET |
| 1020 | Mobile Money | ASSET |
| 2000 | Personal Loans | LIABILITY |
| 3000 | Opening Equity | EQUITY |
| 4000 | Salary Income | INCOME |
| 4100 | Freelance Income | INCOME |
| 5000 | Housing Expenses | EXPENSE |
| 5100 | Transport Expenses | EXPENSE |

## 6.6 Journal entries

```prisma
model JournalEntry {
  id     String @id @default(uuid()) @db.Uuid
  userId String @map("user_id") @db.Uuid

  transactionId String @unique @map("transaction_id") @db.Uuid

  description String?
  status      JournalEntryStatus @default(DRAFT)

  entryDate DateTime @map("entry_date")
  postedAt  DateTime? @map("posted_at")

  reversalOfId String? @unique @map("reversal_of_id") @db.Uuid

  createdAt DateTime @default(now()) @map("created_at")

  transaction Transaction   @relation(fields: [transactionId], references: [id])
  lines       JournalLine[]

  @@index([userId, entryDate])
  @@index([userId, status])
  @@map("journal_entries")
}

model JournalLine {
  id String @id @default(uuid()) @db.Uuid

  journalEntryId String @map("journal_entry_id") @db.Uuid
  ledgerAccountId String @map("ledger_account_id") @db.Uuid

  debitAmount  BigInt @default(0) @map("debit_amount")
  creditAmount BigInt @default(0) @map("credit_amount")

  currency String @db.VarChar(3)

  journalEntry JournalEntry @relation(fields: [journalEntryId], references: [id])
  ledgerAccount LedgerAccount @relation(fields: [ledgerAccountId], references: [id])

  @@index([journalEntryId])
  @@index([ledgerAccountId])
  @@map("journal_lines")
}
```

**Database-level integrity requirements:**

The Prisma schema alone cannot enforce every accounting invariant.

Add SQL migration constraints:

- Debit amount must be non-negative.
- Credit amount must be non-negative.
- A journal line cannot contain both a debit and a credit.
- A journal line must contain one positive side.
- Posted entries must balance.
- Posted entries and their lines cannot be modified or deleted.

Use a controlled posting transaction and database-level enforcement where practical.

Do not rely on a normal Prisma `CHECK` constraint on individual journal lines to enforce the total balance across multiple rows. Cross-row validation belongs in the posting transaction and, if desired, a deferred constraint trigger.

## 6.7 Income sources

```prisma
model IncomeSource {
  id     String @id @default(uuid()) @db.Uuid
  userId String @map("user_id") @db.Uuid

  name      String
  frequency IncomeFrequency

  expectedAmount BigInt? @map("expected_amount")
  currency       String  @db.VarChar(3)

  isActive Boolean @default(true) @map("is_active")

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  user           User             @relation(fields: [userId], references: [id])
  expectedIncome ExpectedIncome[]

  @@index([userId, isActive])
  @@map("income_sources")
}

model ExpectedIncome {
  id     String @id @default(uuid()) @db.Uuid
  userId String @map("user_id") @db.Uuid

  incomeSourceId String? @map("income_source_id") @db.Uuid

  amount   BigInt
  currency String @db.VarChar(3)

  expectedDate DateTime @map("expected_date")
  receivedAt   DateTime? @map("received_at")

  confidence ConfidenceLevel @default(MEDIUM)
  status     FinancialEventStatus @default(EXPECTED)

  notes String?

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  user         User         @relation(fields: [userId], references: [id])
  incomeSource IncomeSource? @relation(fields: [incomeSourceId], references: [id])

  @@index([userId, expectedDate])
  @@index([userId, status])
  @@map("expected_income")
}
```

Expected income must not increase actual account balances.

When income is received, create an actual income transaction and link or reconcile it with the expected income record.

## 6.8 Financial commitments

```prisma
model FinancialCommitment {
  id     String @id @default(uuid()) @db.Uuid
  userId String @map("user_id") @db.Uuid

  name        String
  description String?

  amount   BigInt
  currency String @db.VarChar(3)

  frequency CommitmentFrequency
  priority  CommitmentPriority @default(MEDIUM)
  status    CommitmentStatus @default(ACTIVE)

  isMandatory Boolean @default(true) @map("is_mandatory")

  nextDueDate DateTime @map("next_due_date")

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  user   User             @relation(fields: [userId], references: [id])
  events ScheduledEvent[]

  @@index([userId, nextDueDate])
  @@index([userId, status])
  @@map("financial_commitments")
}
```

## 6.9 Scheduled events

```prisma
model ScheduledEvent {
  id     String @id @default(uuid()) @db.Uuid
  userId String @map("user_id") @db.Uuid

  commitmentId String? @map("commitment_id") @db.Uuid

  amount   BigInt
  currency String @db.VarChar(3)

  dueDate DateTime @map("due_date")
  status  FinancialEventStatus @default(EXPECTED)

  actualTransactionId String? @map("actual_transaction_id") @db.Uuid

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  user       User                 @relation(fields: [userId], references: [id])
  commitment FinancialCommitment? @relation(fields: [commitmentId], references: [id])

  @@index([userId, dueDate])
  @@index([userId, status])
  @@map("scheduled_events")
}
```

Scheduled events represent individual occurrences of a commitment.

For example, a monthly rent commitment generates a scheduled event for each applicable month.

An occurrence must be reconciled with its actual payment. It must not remain an expected expense after it has been paid.

## 6.10 Savings goals

```prisma
model SavingsGoal {
  id     String @id @default(uuid()) @db.Uuid
  userId String @map("user_id") @db.Uuid

  name String

  targetAmount BigInt @map("target_amount")
  currency     String @db.VarChar(3)

  targetDate DateTime? @map("target_date")

  status String @default("ACTIVE")

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  user          User                   @relation(fields: [userId], references: [id])
  contributions SavingsContribution[]

  @@index([userId, status])
  @@map("savings_goals")
}

model SavingsContribution {
  id String @id @default(uuid()) @db.Uuid

  savingsGoalId String @map("savings_goal_id") @db.Uuid

  amount   BigInt
  currency String @db.VarChar(3)

  transactionId String? @map("transaction_id") @db.Uuid
  contributedAt DateTime @map("contributed_at")

  createdAt DateTime @default(now()) @map("created_at")

  savingsGoal SavingsGoal @relation(fields: [savingsGoalId], references: [id])

  @@index([savingsGoalId, contributedAt])
  @@map("savings_contributions")
}
```

A savings goal is a planning object, not an accounting account.

When savings are moved between two accounts owned by the user, record an account transfer rather than an expense.

## 6.11 Debts

```prisma
model Debt {
  id     String @id @default(uuid()) @db.Uuid
  userId String @map("user_id") @db.Uuid

  name String
  type DebtType

  principalAmount BigInt @map("principal_amount")
  outstandingAmount BigInt @map("outstanding_amount")

  currency String @db.VarChar(3)

  dueDate DateTime? @map("due_date")

  status DebtStatus @default(ACTIVE)

  interestRate Decimal? @map("interest_rate") @db.Decimal(8, 4)

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  user     User         @relation(fields: [userId], references: [id])
  payments DebtPayment[]

  @@index([userId, status])
  @@map("debts")
}

model DebtPayment {
  id String @id @default(uuid()) @db.Uuid

  debtId String @map("debt_id") @db.Uuid

  amount   BigInt
  currency String @db.VarChar(3)

  transactionId String? @map("transaction_id") @db.Uuid

  paymentDate DateTime @map("payment_date")

  createdAt DateTime @default(now()) @map("created_at")

  debt Debt @relation(fields: [debtId], references: [id])

  @@index([debtId, paymentDate])
  @@map("debt_payments")
}
```

`MONEY_OWED` means the user owes another party. `MONEY_LENT` means another party owes the user.

Debt balances must be reconciled with actual transactions and must not be independently treated as available cash.

# 7. Financial Snapshots and Forecasting

## 7.1 Financial snapshots

A snapshot captures the financial state used for a calculation.

```prisma
model FinancialSnapshot {
  id     String @id @default(uuid()) @db.Uuid
  userId String @map("user_id") @db.Uuid

  snapshotDate DateTime @map("snapshot_date")

  currency String @db.VarChar(3)

  totalLiquidAssets BigInt @map("total_liquid_assets")
  totalLiabilities  BigInt @map("total_liabilities")
  availableFunds    BigInt @map("available_funds")

  safetyBuffer BigInt @map("safety_buffer")

  sourceVersion String @map("source_version")

  createdAt DateTime @default(now()) @map("created_at")

  user     User             @relation(fields: [userId], references: [id])
  accounts SnapshotAccount[]
  events   SnapshotEvent[]
  forecasts Forecast[]

  @@index([userId, snapshotDate])
  @@map("financial_snapshots")
}

model SnapshotAccount {
  id String @id @default(uuid()) @db.Uuid

  snapshotId String @map("snapshot_id") @db.Uuid

  accountId String @map("account_id") @db.Uuid

  balance  BigInt
  currency String @db.VarChar(3)

  snapshot FinancialSnapshot @relation(fields: [snapshotId], references: [id])

  @@unique([snapshotId, accountId])
  @@map("snapshot_accounts")
}

model SnapshotEvent {
  id String @id @default(uuid()) @db.Uuid

  snapshotId String @map("snapshot_id") @db.Uuid

  eventType ForecastEventType @map("event_type")

  amount   BigInt
  currency String @db.VarChar(3)

  eventDate DateTime @map("event_date")

  status     FinancialEventStatus
  confidence ConfidenceLevel?

  sourceId String? @map("source_id") @db.Uuid

  snapshot FinancialSnapshot @relation(fields: [snapshotId], references: [id])

  @@index([snapshotId, eventDate])
  @@map("snapshot_events")
}
```

Snapshots must preserve sufficient information to reproduce the financial inputs of a calculation.

`sourceVersion` should represent the relevant financial data version or a versioning token generated by the application.

## 7.2 Forecasts

```prisma
model Forecast {
  id     String @id @default(uuid()) @db.Uuid
  userId String @map("user_id") @db.Uuid

  snapshotId String @map("snapshot_id") @db.Uuid

  version Int @default(1)

  currency String @db.VarChar(3)

  horizonDays Int @map("horizon_days")

  status ForecastStatus @default(PENDING)

  startingBalance       BigInt @map("starting_balance")
  lowestProjectedBalance BigInt @map("lowest_projected_balance")

  shortfallRisk Boolean @default(false) @map("shortfall_risk")

  calculatedAt DateTime? @map("calculated_at")
  staleAt      DateTime? @map("stale_at")

  createdAt DateTime @default(now()) @map("created_at")

  user     User             @relation(fields: [userId], references: [id])
  snapshot FinancialSnapshot @relation(fields: [snapshotId], references: [id])
  points   ForecastPoint[]

  @@index([userId, createdAt])
  @@index([snapshotId])
  @@map("forecasts")
}

model ForecastPoint {
  id String @id @default(uuid()) @db.Uuid

  forecastId String @map("forecast_id") @db.Uuid

  pointDate DateTime @map("point_date")

  projectedBalance BigInt @map("projected_balance")
  projectedInflow  BigInt @default(0) @map("projected_inflow")
  projectedOutflow BigInt @default(0) @map("projected_outflow")

  confidence ConfidenceLevel?

  forecast Forecast @relation(fields: [forecastId], references: [id])

  @@unique([forecastId, pointDate])
  @@index([forecastId, pointDate])
  @@map("forecast_points")
}
```

Forecast points should be calculated from the snapshot and its financial events.

Store additional forecast explanation metadata, such as contributing events and calculation assumptions, in a versioned JSON field or a dedicated forecast explanation table when the implementation requires it.

# 8. Financial Time Travel

## 8.1 Scenarios

```prisma
model Scenario {
  id     String @id @default(uuid()) @db.Uuid
  userId String @map("user_id") @db.Uuid

  name        String
  description String?

  snapshotId String @map("snapshot_id") @db.Uuid

  currency String @db.VarChar(3)

  isSaved Boolean @default(false) @map("is_saved")

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  user   User          @relation(fields: [userId], references: [id])
  events ScenarioEvent[]
  results ScenarioResult[]

  @@index([userId, createdAt])
  @@map("scenarios")
}

model ScenarioEvent {
  id String @id @default(uuid()) @db.Uuid

  scenarioId String @map("scenario_id") @db.Uuid

  type ScenarioEventType

  amount   BigInt?
  currency String? @db.VarChar(3)

  eventDate DateTime? @map("event_date")

  delayDays Int? @map("delay_days")

  parameters Json?

  createdAt DateTime @default(now()) @map("created_at")

  scenario Scenario @relation(fields: [scenarioId], references: [id])

  @@index([scenarioId])
  @@map("scenario_events")
}

model ScenarioResult {
  id String @id @default(uuid()) @db.Uuid

  scenarioId String @map("scenario_id") @db.Uuid

  baselineMinimumBalance BigInt @map("baseline_minimum_balance")
  scenarioMinimumBalance BigInt @map("scenario_minimum_balance")

  difference BigInt

  safetyBufferBreached Boolean @map("safety_buffer_breached")

  resultData Json @map("result_data")

  calculatedAt DateTime @default(now()) @map("calculated_at")

  scenario Scenario @relation(fields: [scenarioId], references: [id])

  @@index([scenarioId, calculatedAt])
  @@map("scenario_results")
}
```

Scenarios must reference a financial snapshot, and scenario results must preserve the calculation assumptions and baseline comparison.

A scenario is not a real transaction.

Scenario events must never create journal entries.

# 9. Affordability and Resilience

## 9.1 Affordability assessments

```prisma
model AffordabilityAssessment {
  id     String @id @default(uuid()) @db.Uuid
  userId String @map("user_id") @db.Uuid

  snapshotId String? @map("snapshot_id") @db.Uuid

  purchaseAmount BigInt @map("purchase_amount")
  currency       String @db.VarChar(3)

  projectedPostPurchaseBalance BigInt @map("projected_post_purchase_balance")
  safetyBuffer                BigInt @map("safety_buffer")
  lowestProjectedBalance      BigInt @map("lowest_projected_balance")

  status AffordabilityStatus

  assessmentData Json @map("assessment_data")

  calculatedAt DateTime @default(now()) @map("calculated_at")

  user User @relation(fields: [userId], references: [id])

  @@index([userId, calculatedAt])
  @@map("affordability_assessments")
}
```

The `assessmentData` field should contain structured supporting evidence, including affected obligations, calculation assumptions, and relevant forecast dates.

## 9.2 Resilience snapshots

```prisma
model ResilienceSnapshot {
  id     String @id @default(uuid()) @db.Uuid
  userId String @map("user_id") @db.Uuid

  emergencyFundCoverage Decimal? @map("emergency_fund_coverage") @db.Decimal(8, 2)
  obligationCoverage    Decimal? @map("obligation_coverage") @db.Decimal(8, 2)
  incomeReliability     Decimal? @map("income_reliability") @db.Decimal(8, 2)
  debtPressure          Decimal? @map("debt_pressure") @db.Decimal(8, 2)
  cashFlowStability     Decimal? @map("cash_flow_stability") @db.Decimal(8, 2)

  explanationData Json @map("explanation_data")

  calculatedAt DateTime @default(now()) @map("calculated_at")

  user User @relation(fields: [userId], references: [id])

  @@index([userId, calculatedAt])
  @@map("resilience_snapshots")
}
```

Individual indicators should be independently explainable.

Do not make an opaque combined financial score a required field in the initial implementation.

# 10. AI Conversations

## 10.1 Conversations

```prisma
model Conversation {
  id     String @id @default(uuid()) @db.Uuid
  userId String @map("user_id") @db.Uuid

  title String?

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  user     User        @relation(fields: [userId], references: [id])
  messages AIMessage[]

  @@index([userId, updatedAt])
  @@map("conversations")
}

model AIMessage {
  id String @id @default(uuid()) @db.Uuid

  conversationId String @map("conversation_id") @db.Uuid

  role MessageRole

  content String

  intent String?
  structuredData Json? @map("structured_data")

  model String?
  tokenUsage Json? @map("token_usage")

  createdAt DateTime @default(now()) @map("created_at")

  conversation Conversation @relation(fields: [conversationId], references: [id])

  @@index([conversationId, createdAt])
  @@map("ai_messages")
}
```

Do not store API keys, raw authentication tokens, or unnecessary sensitive financial information in conversation records.

Consider configurable conversation retention and deletion policies.

## 10.2 AI usage logs

For production, introduce a dedicated AI usage table:

```prisma
model AIUsageLog {
  id String @id @default(uuid()) @db.Uuid

  userId String @map("user_id") @db.Uuid

  provider String
  model    String

  operation String

  inputTokens  Int? @map("input_tokens")
  outputTokens Int? @map("output_tokens")

  latencyMs Int? @map("latency_ms")

  success Boolean @default(true)
  errorCode String? @map("error_code")

  createdAt DateTime @default(now()) @map("created_at")

  @@index([userId, createdAt])
  @@map("ai_usage_logs")
}
```

This table is for operational usage and cost tracking, not financial accounting.

# 11. Notifications

```prisma
model NotificationPreference {
  id     String @id @default(uuid()) @db.Uuid
  userId String @unique @map("user_id") @db.Uuid

  billsEnabled       Boolean @default(true) @map("bills_enabled")
  shortfallEnabled   Boolean @default(true) @map("shortfall_enabled")
  incomeEnabled      Boolean @default(true) @map("income_enabled")
  savingsEnabled     Boolean @default(true) @map("savings_enabled")

  quietHoursEnabled Boolean @default(false) @map("quiet_hours_enabled")
  quietHoursStart   String? @map("quiet_hours_start")
  quietHoursEnd     String? @map("quiet_hours_end")

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  user User @relation(fields: [userId], references: [id])

  @@map("notification_preferences")
}

model Notification {
  id     String @id @default(uuid()) @db.Uuid
  userId String @map("user_id") @db.Uuid

  type NotificationType
  status NotificationStatus @default(PENDING)

  title   String
  message String

  data Json?

  scheduledAt DateTime? @map("scheduled_at")
  sentAt      DateTime? @map("sent_at")
  readAt      DateTime? @map("read_at")

  createdAt DateTime @default(now()) @map("created_at")

  user User @relation(fields: [userId], references: [id])

  @@index([userId, status, createdAt])
  @@map("notifications")
}
```

Store device registration tokens in a separate device-registration table when implementing FCM. Do not store device tokens in user preferences.

# 12. Offline Synchronization

## 12.1 Sync operations

```prisma
model SyncOperation {
  id     String @id @default(uuid()) @db.Uuid
  userId String @map("user_id") @db.Uuid

  operationType SyncOperationType @map("operation_type")
  status        SyncOperationStatus @default(PENDING)

  entityId String @map("entity_id") @db.Uuid

  payload Json

  idempotencyKey String @map("idempotency_key")

  errorCode    String? @map("error_code")
  errorMessage String? @map("error_message")

  attempts Int @default(0)

  createdAt DateTime @default(now()) @map("created_at")
  syncedAt  DateTime? @map("synced_at")

  user User @relation(fields: [userId], references: [id])

  @@unique([userId, idempotencyKey])
  @@index([userId, status, createdAt])
  @@map("sync_operations")
}

model DeviceSyncState {
  id     String @id @default(uuid()) @db.Uuid
  userId String @map("user_id") @db.Uuid

  deviceId String @map("device_id")

  lastSyncAt DateTime? @map("last_sync_at")

  syncCursor String? @map("sync_cursor")

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  user User @relation(fields: [userId], references: [id])

  @@unique([userId, deviceId])
  @@map("device_sync_states")
}
```

The mobile application should also maintain its own local operation queue in Drift.

The server-side sync operations table is useful for tracking accepted operations and synchronization history. It should not be treated as a substitute for the local queue.

Use stable operation IDs and idempotency keys.

## 12.2 Synchronization metadata

For synchronizable records, maintain:

- Stable UUID.
- Creation timestamp.
- Update timestamp.
- Deletion or archival state where applicable.
- Server version or optimistic concurrency token.
- Synchronization status on the client.

Do not use a hard delete for posted financial records.

# 13. Audit Logs

```prisma
model AuditLog {
  id     String @id @default(uuid()) @db.Uuid
  userId String @map("user_id") @db.Uuid

  action AuditAction

  entityType String @map("entity_type")
  entityId   String @map("entity_id") @db.Uuid

  oldValues Json? @map("old_values")
  newValues Json? @map("new_values")

  metadata Json?

  createdAt DateTime @default(now()) @map("created_at")

  user User @relation(fields: [userId], references: [id])

  @@index([userId, createdAt])
  @@index([entityType, entityId])
  @@map("audit_logs")
}
```

Audit logs should be append-only.

Avoid storing credentials, tokens, or unnecessary personal information in audit metadata.

# 14. Database Constraints and Integrity Rules

The following rules are mandatory.

| Rule | Enforcement |
|---|---|
| Financial amounts must be positive where applicable | DTO validation + database constraints |
| Debit and credit amounts cannot be negative | Database CHECK |
| Journal entries must balance | Accounting posting service + database trigger where appropriate |
| Posted journal entries are immutable | Database permissions/triggers |
| User records must not cross ownership boundaries | Service authorization + RLS where applicable |
| Transaction idempotency | Unique constraint |
| Currency must be valid | Application validation |
| Account and transaction currencies must match initially | Application validation |
| Expected income must not increase actual balances | Financial domain rules |
| Scenario events must not create actual journal entries | Domain boundaries |
| Duplicate scheduled occurrences must not be generated | Unique occurrence key |
| Reversed transactions must preserve their original history | Reversal workflow |

## 14.1 Additional database indexes

Add indexes based on real query patterns.

Priority indexes:

```sql
CREATE INDEX idx_transactions_user_date
ON transactions (user_id, transaction_date DESC);

CREATE INDEX idx_commitments_user_due
ON financial_commitments (user_id, next_due_date)
WHERE status = 'ACTIVE';

CREATE INDEX idx_scheduled_events_user_date
ON scheduled_events (user_id, due_date);

CREATE INDEX idx_expected_income_user_date
ON expected_income (user_id, expected_date);

CREATE INDEX idx_forecasts_user_created
ON forecasts (user_id, created_at DESC);

CREATE INDEX idx_notifications_user_status
ON notifications (user_id, status);
```

Check the generated Prisma migrations before applying custom SQL indexes. Avoid creating duplicate indexes.

# 15. Database Security

## 15.1 Supabase Auth relationship

Use Supabase Auth for identity.

The application `users.id` should match the Supabase Auth user UUID.

For a Supabase-hosted database, consider a foreign key to `auth.users(id)` through a reviewed SQL migration if the application's provisioning and deletion lifecycle are designed around that relationship.

## 15.2 Row Level Security

Enable RLS on user-owned tables when direct Supabase client access or defense-in-depth protection is required.

Policies must enforce ownership using the authenticated Supabase identity.

Important: Prisma's server connection may use a privileged database role that bypasses RLS. Therefore, NestJS must independently enforce user ownership on every request.

Never expose the service-role key to Flutter.

## 15.3 Database connection management

Use:

- Pooled connection URLs for application runtime where appropriate.
- Direct database URLs for migrations when required by the Supabase configuration.
- Connection limits suitable for the deployment environment.

Prisma connection configuration must be tested against the actual Supabase connection mode.

# 16. Prisma Project Structure

```text
apps/backend/
│
├── prisma/
│   ├── schema.prisma
│   ├── seed.ts
│   │
│   ├── migrations/
│   │   ├── 0001_initial_schema/
│   │   ├── 0002_accounting_constraints/
│   │   ├── 0003_financial_indexes/
│   │   └── 0004_rls_policies/
│   │
│   └── seeds/
│       ├── default-categories.seed.ts
│       └── chart-of-accounts.seed.ts
│
└── src/
    └── infrastructure/
        └── database/
            ├── prisma.module.ts
            └── prisma.service.ts
```

Use Prisma migrations for versioned schema changes.

Custom SQL should be included in migration files when Prisma Schema Language cannot express the required constraint, trigger, extension, or policy.

# 17. Migration Strategy

Implement database changes incrementally.

Recommended sequence:

1. Identity and preferences.
2. Accounts and categories.
3. Ledger accounts.
4. Transactions and journal entries.
5. Income sources and expected income.
6. Commitments and scheduled events.
7. Savings and debts.
8. Financial snapshots.
9. Forecasts.
10. Scenarios and scenario results.
11. Affordability and resilience.
12. AI conversations.
13. Notifications.
14. Synchronization.
15. Audit logs.
16. Database integrity constraints and indexes.

Every migration must be reviewed before deployment.

Never modify an already-applied production migration to change the database history.

# 18. Implementation Notes

The schema above is the initial relational design, not a substitute for domain-level validation.

Before production deployment, the implementation must additionally address:

- Cross-table user ownership constraints.
- Transaction and journal-entry atomicity.
- Reversal relationships.
- Scheduled-event deduplication.
- Financial snapshot reproducibility.
- Forecast version invalidation.
- Optimistic concurrency.
- Data retention and account deletion.
- Multi-currency conversion if introduced.
- Database backup and restoration.

In particular, `Scenario.snapshotId` and `AffordabilityAssessment.snapshotId` must have explicit ownership validation even where foreign-key relations are added in the final Prisma schema.

## 19. Definition of Done

The database foundation is ready when:

- All core models are implemented.
- Prisma migrations execute successfully.
- User ownership is enforced.
- Accounting journal entries balance.
- Posted entries cannot be silently modified.
- Transaction idempotency works.
- Expected income is separate from received income.
- Recurring commitments are separate from actual expenses.
- Scenarios are isolated from actual accounting records.
- Financial snapshots can be reproduced.
- Integration tests cover the principal relationships.
- Database indexes and constraints are verified.
- Development and production database configurations are separated.

---

**End of database-schema.md**