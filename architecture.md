# SpendSense AI — System Architecture Document

(Architecture specification v1.0) (Flutter · NestJS · PostgreSQL)

This document defines the proposed architecture for **SpendSense AI**, an AI-powered personal cash-flow management and financial decision-support application.

The architecture is designed around one central principle:

> **SpendSense AI must be a financial calculation engine first and an AI-powered conversational coach second.**

The application must always be able to calculate balances, forecast cash flow, evaluate affordability, and simulate financial decisions without relying on an AI model.

AI makes the financial information easier to understand, helps users interact with their records, and explains the consequences of their decisions. It does not become the source of financial truth.

---

# 1. Architectural Overview

## 1.1 Product vision

SpendSense AI helps individuals understand their financial position, anticipate future cash shortages, and make better financial decisions.

Unlike traditional budgeting applications that primarily report historical spending, SpendSense AI operates as a predictive financial assistant.

Its architecture revolves around five capabilities:

1. **Financial record management:** Maintain accurate records of income, expenses, savings, debts, and financial commitments.
2. **Financial intelligence:** Calculate the user's actual financial position using a custom double-entry accounting engine.
3. **Cash-flow forecasting:** Predict future balances using scheduled transactions, recurring commitments, and expected income.
4. **Financial simulation:** Calculate alternative financial outcomes before users commit to spending decisions.
5. **AI financial coaching:** Translate financial data and calculated outcomes into understandable explanations and recommendations.

## 1.2 Technology stack

| Layer                 | Technology                 | Responsibility                               |
| --------------------- | -------------------------- | -------------------------------------------- |
| Mobile frontend       | Flutter / Dart             | Cross-platform mobile application            |
| State management      | Riverpod                   | Application and feature state                |
| Navigation            | GoRouter                   | Navigation and route protection              |
| Backend               | NestJS / TypeScript        | API and business logic                       |
| API documentation     | Swagger / OpenAPI          | API documentation                            |
| Primary database      | PostgreSQL                 | Persistent financial records                 |
| Database hosting      | Supabase                   | Managed PostgreSQL infrastructure            |
| ORM                   | Prisma                     | Database access and migrations               |
| Offline database      | SQLite / Drift             | Local financial records and synchronization  |
| Accounting            | Custom double-entry engine | Financial transaction integrity              |
| Cache                 | Redis                      | Caching and temporary data                   |
| Background processing | BullMQ                     | Asynchronous jobs                            |
| AI gateway            | OpenRouter                 | Access to hosted language models             |
| Authentication        | Supabase Auth              | User authentication                          |
| Notifications         | Firebase Cloud Messaging   | Push notifications                           |
| File storage          | Supabase Storage           | Optional financial documents and attachments |
| Testing               | Flutter Test, Jest         | Unit, integration, and application testing   |
| Deployment            | Docker                     | Backend containerization                     |

## 1.3 High-level system architecture

The system is organized into six major layers.

**1. Presentation Layer**

Flutter · Dart · Riverpod · GoRouter

Dashboard · Transactions · Forecasts · Time Travel · AI Coach

HTTPS REST API / JSON

**2. Backend API Layer**

NestJS · Authentication · Validation · Authorization

Controllers · DTOs · Guards · Interceptors

**3. Application and Domain Layer**

Financial Services · Accounting Engine · Forecasting Engine

Affordability · Scenario Simulation · Financial Intelligence

**4A. Data Layer**

PostgreSQL

Prisma

Redis

**4B. Offline Layer**

SQLite

Drift

Sync Engine

**5. Asynchronous Processing Layer**

Redis · BullMQ · Background Workers

Notifications · Forecast Refresh · Recurring Transactions · AI Tasks

**6. External Services**

OpenRouter · Supabase Auth · Firebase Cloud Messaging

External AI Models · Authentication · Push Notifications

The frontend communicates with the backend through REST APIs. The backend owns all authoritative financial calculations and persistent records.

The offline layer allows users to record transactions without an internet connection. The synchronization engine reconciles local changes with the backend when connectivity returns.

---

# 2. Architectural Principles

These principles should guide implementation decisions throughout the project.

## 2.1 Financial calculations must be deterministic

The accounting, forecasting, affordability, and simulation engines must be implemented using conventional application code.

For example, when a user asks:

"Can I afford a GH₵800 phone?"

The system must not send the question directly to an AI model and accept its answer as the affordability decision.

Instead:

1. The AI identifies the user's intention and extracts the purchase amount.
2. The backend retrieves the user's financial records.
3. The affordability engine evaluates the purchase.
4. The engine returns a structured assessment.
5. The AI explains the result in natural language.

The AI cannot override the calculated result.

## 2.2 Separate recorded facts from estimates

Every financial value must have an identifiable source.

Examples:

| Information                                  | Classification                                     |
| -------------------------------------------- | -------------------------------------------------- |
| Recorded salary                              | Confirmed                                          |
| Manually entered rent obligation             | Confirmed commitment                               |
| Predicted freelance payment                  | Estimated                                          |
| Expected electricity bill                    | Estimated if not confirmed                         |
| Actual bank balance imported from a provider | Externally verified, subject to provider timestamp |
| Predicted month-end balance                  | Forecast                                           |

This distinction must be reflected in the database, API responses, forecasts, and AI explanations.

## 2.3 Modular monolith architecture

Start with a **modular monolith**, not microservices.

The backend should be one NestJS application containing clearly separated business modules.

Why?

- Easier development and debugging.
- Simpler database transactions.
- Lower infrastructure costs.
- Easier integration between the accounting and forecasting engines.
- Less deployment complexity.
- Individual modules can be extracted into services later if necessary.

Module boundaries should be enforced even though everything initially runs within one application.

## 2.4 Offline-first financial record management

The mobile application should remain usable when internet connectivity is unavailable.

Users should be able to:

- Record income.
- Record expenses.
- Edit eligible locally created transactions.
- View previously synchronized financial records.
- View cached financial summaries.
- Queue financial changes for synchronization.

However, the application must distinguish between locally updated information and server-confirmed information.

## 2.5 Maintain financial auditability

Financial records should not be silently overwritten or deleted.

Use:

- Immutable posted journal entries.
- Reversal transactions for corrections.
- Audit records for sensitive changes.
- Idempotency keys for transaction creation.
- Explicit synchronization status.

This is particularly important because future forecasts depend on the accuracy of historical financial records.

---

# 3. Repository and Project Structure

I recommend using a monorepo for the initial development.

This keeps the Flutter application, backend, shared documentation, and infrastructure configuration in one repository while preserving separate application boundaries.

## 3.1 Root directory

```
spendsense-ai/
│
├── apps/
│   ├── mobile/
│   │
│   └── backend/
│
├── packages/
│   └── contracts/
│
├── infrastructure/
│   ├── docker/
│   ├── scripts/
│   └── deployment/
│
├── docs/
│   ├── architecture/
│   ├── api/
│   ├── database/
│   ├── accounting/
│   ├── forecasting/
│   ├── ai/
│   ├── synchronization/
│   └── development/
│
├── .github/
│   └── workflows/
│
├── .gitignore
├── docker-compose.yml
├── README.md
└── .env.example
```

### Responsibilities

| Directory            | Responsibility                              |
| -------------------- | ------------------------------------------- |
| `apps/mobile`        | Flutter mobile application                  |
| `apps/backend`       | NestJS backend application                  |
| `packages/contracts` | Shared API schemas and contract definitions |
| `infrastructure`     | Docker, deployment, and development scripts |
| `docs`               | Technical documentation                     |
| `.github`            | CI/CD workflows                             |

The shared contracts package should contain API schemas, JSON Schema definitions, and OpenAPI-generated artifacts where appropriate. It should not contain financial business logic or attempt to share executable Dart and TypeScript code.

---

# 4. Flutter Frontend Architecture

The mobile application will use a **feature-first, layered architecture**.

Each feature owns its presentation, state management, and domain-specific interactions. Shared infrastructure is maintained separately.

This makes it easier to introduce new capabilities without creating a tightly coupled frontend.

## 4.1 Mobile folder structure

```
apps/mobile/
│
├── android/
├── ios/
├── assets/
│   ├── images/
│   ├── icons/
│   ├── illustrations/
│   └── fonts/
│
├── lib/
│   │
│   ├── main.dart
│   ├── bootstrap.dart
│   │
│   ├── app/
│   │   ├── app.dart
│   │   ├── router/
│   │   │   ├── app_router.dart
│   │   │   ├── route_names.dart
│   │   │   └── auth_redirect.dart
│   │   │
│   │   ├── theme/
│   │   │   ├── app_theme.dart
│   │   │   ├── app_colors.dart
│   │   │   ├── app_typography.dart
│   │   │   └── app_spacing.dart
│   │   │
│   │   └── providers/
│   │       └── app_providers.dart
│   │
│   ├── core/
│   │   ├── constants/
│   │   ├── errors/
│   │   ├── extensions/
│   │   ├── formatting/
│   │   ├── network/
│   │   │   ├── api_client.dart
│   │   │   ├── api_interceptors.dart
│   │   │   ├── api_exceptions.dart
│   │   │   └── connectivity_service.dart
│   │   │
│   │   ├── database/
│   │   │   ├── app_database.dart
│   │   │   ├── database_provider.dart
│   │   │   ├── tables/
│   │   │   └── migrations/
│   │   │
│   │   ├── sync/
│   │   │   ├── sync_manager.dart
│   │   │   ├── sync_queue.dart
│   │   │   ├── sync_worker.dart
│   │   │   ├── conflict_resolver.dart
│   │   │   └── sync_status.dart
│   │   │
│   │   ├── security/
│   │   │   ├── secure_storage.dart
│   │   │   └── session_manager.dart
│   │   │
│   │   └── utils/
│   │
│   ├── shared/
│   │   ├── widgets/
│   │   ├── models/
│   │   ├── enums/
│   │   ├── formatters/
│   │   └── components/
│   │
│   ├── features/
│   │   │
│   │   ├── authentication/
│   │   ├── onboarding/
│   │   ├── dashboard/
│   │   ├── transactions/
│   │   ├── accounts/
│   │   ├── income/
│   │   ├── expenses/
│   │   ├── commitments/
│   │   ├── savings/
│   │   ├── debts/
│   │   ├── calendar/
│   │   ├── cash_flow/
│   │   ├── financial_time_travel/
│   │   ├── affordability/
│   │   ├── resilience/
│   │   ├── ai_coach/
│   │   ├── notifications/
│   │   └── settings/
│   │
│   └── l10n/
│
├── test/
│   ├── unit/
│   ├── widget/
│   ├── integration/
│   └── helpers/
│
├── pubspec.yaml
└── analysis_options.yaml
```

## 4.2 Feature module structure

Each major feature should follow a consistent internal structure.

For example:

```
features/
└── transactions/
    │
    ├── data/
    │   ├── datasources/
    │   │   ├── transaction_local_datasource.dart
    │   │   └── transaction_remote_datasource.dart
    │   │
    │   ├── models/
    │   │   └── transaction_model.dart
    │   │
    │   └── repositories/
    │       └── transaction_repository_impl.dart
    │
    ├── domain/
    │   ├── entities/
    │   │   └── transaction.dart
    │   │
    │   ├── repositories/
    │   │   └── transaction_repository.dart
    │   │
    │   └── usecases/
    │       ├── create_transaction.dart
    │       ├── update_transaction.dart
    │       ├── get_transactions.dart
    │       └── reverse_transaction.dart
    │
    ├── presentation/
    │   ├── providers/
    │   │   └── transaction_providers.dart
    │   │
    │   ├── pages/
    │   │   ├── transactions_page.dart
    │   │   └── transaction_details_page.dart
    │   │
    │   ├── widgets/
    │   │   ├── transaction_list.dart
    │   │   └── transaction_filter.dart
    │   │
    │   └── controllers/
    │       └── transaction_controller.dart
    │
    └── transactions.dart
```

Apply this pattern to features where the complexity justifies it. Small features do not need unnecessary abstractions.

## 4.3 What each frontend feature does

| Feature               | Responsibilities                                      |
| --------------------- | ----------------------------------------------------- |
| Authentication        | Login, registration, session management               |
| Onboarding            | Initial financial setup and preferences               |
| Dashboard             | Financial overview and important alerts               |
| Transactions          | Income and expense records                            |
| Accounts              | Cash, bank, and Mobile Money accounts                 |
| Income                | Salary, freelance, business, and irregular income     |
| Expenses              | Spending categories and expense analysis              |
| Commitments           | Rent, bills, subscriptions, and recurring obligations |
| Savings               | Savings goals and contributions                       |
| Debts                 | Money owed and money to be received                   |
| Calendar              | Upcoming income, bills, and financial events          |
| Cash flow             | Financial forecasts and projected balances            |
| Financial time travel | Scenario creation and comparison                      |
| Affordability         | Purchase assessment                                   |
| Resilience            | Financial preparedness indicators                     |
| AI coach              | Natural-language financial assistant                  |
| Notifications         | Financial reminders and proactive alerts              |
| Settings              | Preferences, currency, privacy, and security          |

---

# 5. Frontend State Management

Use Riverpod as the primary state management solution.

The most important architectural decision is determining which state belongs where.

Not every piece of information should be stored in a global provider.

## 5.1 Four categories of state

### A. Application state

State shared across multiple features.

Examples:

- Authenticated user.
- Current session.
- User preferences.
- Selected currency.
- Connectivity status.
- Synchronization status.

Location:

```
app/providers/
core/security/
core/sync/
```

### B. Feature state

State that belongs to a particular feature.

Examples:

- Transaction filters.
- Selected dashboard period.
- Current scenario.
- Forecast visualization range.
- AI conversation messages.

Location:

```
features/<feature>/presentation/providers/
```

### C. Persistent local state

Information that must survive application restarts.

Examples:

- Locally cached transactions.
- Pending synchronization operations.
- User preferences.
- Cached financial summaries.
- Cached forecasts with their calculation timestamps.

Location:

```
core/database/
```

### D. Ephemeral UI state

Temporary state that exists only while a screen or widget is active.

Examples:

- Whether a modal is open.
- Selected tab.
- Form input.
- Expanded transaction card.

Keep this inside local widget state unless multiple components need to share it.

## 5.2 State ownership table

| State                  | Owner                  | Persistence                                   |
| ---------------------- | ---------------------- | --------------------------------------------- |
| Authentication session | Session provider       | Secure storage / Supabase Auth                |
| User profile           | User repository        | PostgreSQL + local cache                      |
| Transactions           | Transaction repository | PostgreSQL + SQLite                           |
| Accounts               | Account repository     | PostgreSQL + SQLite                           |
| Financial commitments  | Commitment repository  | PostgreSQL + SQLite                           |
| Forecast results       | Forecast repository    | PostgreSQL/cache + SQLite                     |
| Scenario inputs        | Scenario feature       | Local state; persist saved scenarios remotely |
| AI conversations       | AI coach repository    | PostgreSQL + local cache                      |
| Connectivity           | Connectivity provider  | In-memory                                     |
| Sync queue             | Sync manager           | SQLite                                        |
| Theme preference       | Settings provider      | Local persistence                             |

## 5.3 Riverpod provider organization

Example:

```
// features/transactions/presentation/providers/transaction_providers.dart

final transactionRepositoryProvider =
    Provider<TransactionRepository>((ref) {
  return ref.watch(transactionRepositoryImplProvider);
});

final transactionsProvider =
    FutureProvider<List<Transaction>>((ref) async {
  final repository = ref.watch(transactionRepositoryProvider);

  return repository.getTransactions();
});

final transactionControllerProvider =
    AsyncNotifierProvider<TransactionController, void>(
  TransactionController.new,
);
```

The UI should interact with feature controllers and providers rather than directly calling API clients or database queries.

## 5.4 Important state management rule

Do not duplicate financial calculations across Flutter and NestJS.

The backend is authoritative for:

- Account balances.
- Available funds.
- Forecast projections.
- Affordability assessments.
- Scenario calculations.
- Resilience indicators.

The frontend can calculate simple presentation values, such as chart formatting and display percentages, but it should not independently establish financial truth.

For offline operation, the frontend may use previously synchronized server calculations and display a clearly marked provisional estimate when new local changes have not yet been evaluated by the backend.

---

# 6. Backend Architecture — NestJS

The backend is the central authority for the application's business rules and financial computations.

I recommend a modular NestJS structure with clear separation between:

1. API controllers.
2. Application services.
3. Domain logic.
4. Infrastructure and persistence.

## 6.1 Backend folder structure

```
apps/backend/
│
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
│
├── src/
│   │
│   ├── main.ts
│   ├── app.module.ts
│   │
│   ├── config/
│   │   ├── configuration.ts
│   │   ├── database.config.ts
│   │   ├── redis.config.ts
│   │   ├── ai.config.ts
│   │   └── validation.schema.ts
│   │
│   ├── common/
│   │   ├── decorators/
│   │   ├── guards/
│   │   ├── interceptors/
│   │   ├── filters/
│   │   ├── pipes/
│   │   ├── middleware/
│   │   ├── dto/
│   │   ├── exceptions/
│   │   ├── constants/
│   │   └── utils/
│   │
│   ├── infrastructure/
│   │   ├── database/
│   │   │   ├── prisma.service.ts
│   │   │   └── prisma.module.ts
│   │   │
│   │   ├── redis/
│   │   │   ├── redis.module.ts
│   │   │   └── redis.service.ts
│   │   │
│   │   ├── queue/
│   │   │   ├── queue.module.ts
│   │   │   └── queue.constants.ts
│   │   │
│   │   ├── ai/
│   │   │   ├── openrouter.client.ts
│   │   │   ├── ai.module.ts
│   │   │   └── model_registry.ts
│   │   │
│   │   ├── notifications/
│   │   ├── storage/
│   │   └── logging/
│   │
│   ├── modules/
│   │   │
│   │   ├── auth/
│   │   ├── users/
│   │   ├── preferences/
│   │   │
│   │   ├── accounts/
│   │   ├── transactions/
│   │   ├── income/
│   │   ├── expenses/
│   │   ├── categories/
│   │   ├── commitments/
│   │   ├── recurring-transactions/
│   │   ├── savings/
│   │   ├── debts/
│   │   │
│   │   ├── accounting/
│   │   │   ├── accounting.module.ts
│   │   │   ├── application/
│   │   │   ├── domain/
│   │   │   ├── infrastructure/
│   │   │   └── presentation/
│   │   │
│   │   ├── financial-overview/
│   │   ├── cash-flow/
│   │   ├── forecasting/
│   │   ├── scenarios/
│   │   ├── affordability/
│   │   ├── resilience/
│   │   │
│   │   ├── ai-coach/
│   │   │   ├── application/
│   │   │   ├── domain/
│   │   │   ├── infrastructure/
│   │   │   └── presentation/
│   │   │
│   │   ├── notifications/
│   │   ├── insights/
│   │   ├── synchronization/
│   │   ├── audit/
│   │   └── health/
│   │
│   ├── jobs/
│   │   ├── recurring/
│   │   ├── forecasting/
│   │   ├── notifications/
│   │   ├── ai/
│   │   └── synchronization/
│   │
│   └── workers/
│       ├── recurring.worker.ts
│       ├── forecast.worker.ts
│       ├── notification.worker.ts
│       └── ai.worker.ts
│
├── test/
│   ├── unit/
│   ├── integration/
│   └── e2e/
│
├── Dockerfile
├── nest-cli.json
├── package.json
└── tsconfig.json
```

## 6.2 Backend module responsibilities

| Module                 | Responsibility                                         |
| ---------------------- | ------------------------------------------------------ |
| Auth                   | Authentication verification and user authorization     |
| Users                  | User profile and account management                    |
| Preferences            | Currency, timezone, financial settings                 |
| Accounts               | Cash, bank, Mobile Money, and other financial accounts |
| Transactions           | Financial transaction management                       |
| Income                 | Income records and expected payments                   |
| Expenses               | Expense records and classifications                    |
| Categories             | Income and expense categories                          |
| Commitments            | Financial obligations and due dates                    |
| Recurring transactions | Recurring financial event definitions                  |
| Savings                | Savings goals and contributions                        |
| Debts                  | Borrowed and lent money management                     |
| Accounting             | Double-entry journal and account balances              |
| Financial overview     | Aggregated financial summaries                         |
| Cash flow              | Cash-flow analysis                                     |
| Forecasting            | Future balance projections                             |
| Scenarios              | Financial time-travel simulations                      |
| Affordability          | Purchase affordability assessments                     |
| Resilience             | Financial resilience indicators                        |
| AI Coach               | Natural-language financial assistance                  |
| Notifications          | Proactive financial alerts                             |
| Insights               | Financial trends and explanatory indicators            |
| Synchronization        | Offline-to-server synchronization                      |
| Audit                  | Audit trails and sensitive financial changes           |
| Health                 | Backend health and readiness checks                    |

---

# 7. Database Architecture

PostgreSQL will be the primary source of truth.

Supabase hosts the PostgreSQL database, while Prisma handles database access and migrations.

I recommend separating the conceptual database into logical domains rather than creating separate databases for each feature.

## 7.1 Database domains

| Domain          | Main tables                                     |
| --------------- | ----------------------------------------------- |
| Identity        | users, user_preferences                         |
| Accounts        | accounts, account_types                         |
| Accounting      | ledger_accounts, journal_entries, journal_lines |
| Transactions    | transactions, transaction_categories            |
| Income          | income_sources, expected_income                 |
| Expenses        | expense_records                                 |
| Commitments     | financial_commitments                           |
| Recurring       | recurring_rules, scheduled_events               |
| Savings         | savings_goals, savings_contributions            |
| Debts           | debts, debt_payments                            |
| Forecasting     | forecasts, forecast_points                      |
| Scenarios       | scenarios, scenario_results                     |
| Affordability   | affordability_assessments                       |
| Resilience      | resilience_snapshots                            |
| AI              | conversations, messages, ai_usage_logs          |
| Notifications   | notifications, notification_preferences         |
| Synchronization | sync_operations, device_sync_states             |
| Audit           | audit_logs                                      |

These are conceptual groupings; some records may be represented by shared tables rather than duplicated tables.

## 7.2 Core financial entities

### Users

Stores the user's application profile.

Important fields:

```
id
email
full_name
created_at
updated_at
```

Authentication credentials should remain with Supabase Auth rather than being stored as passwords in the application database.

### Accounts

Represents where the user's money is held.

Examples:

- Cash wallet.
- Bank account.
- Mobile Money wallet.
- Savings account.

Important fields:

```
id
user_id
name
account_type
currency
is_active
created_at
updated_at
```

### Transactions

Represents a user's financial activity.

Important fields:

```
id
user_id
account_id
category_id
transaction_type
amount
currency
description
transaction_date
status
source
created_at
updated_at
```

Transaction types:

```
INCOME
EXPENSE
TRANSFER
ADJUSTMENT
```

A transaction is the application-facing representation of financial activity. Its corresponding journal entries provide the accounting record.

### Financial commitments

Represents obligations the user expects to pay.

Examples:

- Monthly rent.
- Electricity.
- Internet.
- School fees.
- Family support.
- Insurance.
- Loan repayments.

Important fields:

```
id
user_id
name
amount
currency
frequency
next_due_date
priority
is_mandatory
status
created_at
updated_at
```

### Expected income

Expected income must be separate from confirmed income.

Important fields:

```
id
user_id
income_source_id
expected_amount
currency
expected_date
confidence_level
status
created_at
updated_at
```

Possible statuses:

```
EXPECTED
RECEIVED
DELAYED
CANCELLED
```

The forecasting engine must not treat expected income as money already received.

---

# 8. Custom Double-Entry Accounting Engine

(Critical financial infrastructure)

This is one of the most important components of SpendSense AI.

A simple transaction table containing income and expense records is insufficient for a reliable financial application.

The accounting engine should maintain a balanced record of every posted financial transaction.

## 8.1 Accounting structure

The engine should implement:

- Chart of accounts.
- Journal entries.
- Journal lines.
- Account balance calculations.
- Transaction posting.
- Transaction reversals.
- Account transfers.
- Accounting validation.

The fundamental accounting equation is:

\\[ Assets = Liabilities + Equity \\]

Every journal entry must satisfy:

\\[ \sum Debits = \sum Credits \\]

## 8.2 Account classification

Use the following account categories:

| Account type | Examples                          |
| ------------ | --------------------------------- |
| Assets       | Cash, bank, Mobile Money, savings |
| Liabilities  | Credit card debt, personal loans  |
| Equity       | Opening balance, net worth        |
| Income       | Salary, freelance income, gifts   |
| Expenses     | Rent, transport, food, utilities  |

For personal finance, equity is useful for representing opening balances and accumulated net worth.

## 8.3 Example: Recording salary

A user receives GH₵5,000 into their bank account.

Journal entry:

| Account       | Debit | Credit |
| ------------- | ----- | ------ |
| Bank account  | 5,000 | 0      |
| Salary income | 0     | 5,000  |

## 8.4 Example: Recording rent

The user pays GH₵1,200 in rent.

| Account      | Debit | Credit |
| ------------ | ----- | ------ |
| Rent expense | 1,200 | 0      |
| Bank account | 0     | 1,200  |

## 8.5 Example: Transferring money

A user transfers GH₵500 from Mobile Money to a bank account.

| Account              | Debit | Credit |
| -------------------- | ----- | ------ |
| Bank account         | 500   | 0      |
| Mobile Money account | 0     | 500    |

This must not be recorded as income or expense.

## 8.6 Example: Recording an outstanding loan

A user borrows GH₵2,000 and receives it in cash.

| Account        | Debit | Credit |
| -------------- | ----- | ------ |
| Cash account   | 2,000 | 0      |
| Loan liability | 0     | 2,000  |

This increases available cash but does not count as income.

## 8.7 Journal entry structure

```
journal_entries
    id
    user_id
    transaction_id
    entry_date
    description
    status
    created_at

journal_lines
    id
    journal_entry_id
    ledger_account_id
    debit_amount
    credit_amount
    currency
```

Important rules:

1. Journal entries must balance.
2. Posted journal entries must be immutable.
3. Corrections must use reversal entries.
4. Account transfers must contain both sides of the transaction.
5. All entries must belong to the appropriate user's accounting records.
6. Posting a financial transaction and its journal entry must happen atomically within a database transaction.

## 8.8 Monetary precision

Never use JavaScript floating-point numbers or Dart `double` as the authoritative representation of money.

Use:

- PostgreSQL `BIGINT` for integer minor units, or `NUMERIC` where decimal precision is required.
- Prisma `BigInt` or `Decimal` according to the selected storage representation.
- Dart `int` for minor units.

For example:

```
GH₵150.00 = 15000 pesewas
GH₵25.50  = 2550 pesewas
```

Store currency explicitly on monetary records.

For currencies with different minor-unit conventions, use currency metadata rather than assuming two decimal places everywhere.

## 8.9 Accounting engine folder structure

```
accounting/
│
├── domain/
│   ├── entities/
│   │   ├── ledger-account.entity.ts
│   │   ├── journal-entry.entity.ts
│   │   └── journal-line.entity.ts
│   │
│   ├── value-objects/
│   │   ├── money.vo.ts
│   │   └── currency.vo.ts
│   │
│   ├── services/
│   │   ├── journal-validator.service.ts
│   │   ├── balance-calculator.service.ts
│   │   └── accounting-rules.service.ts
│   │
│   └── repositories/
│
├── application/
│   ├── commands/
│   │   ├── post-transaction.command.ts
│   │   ├── reverse-transaction.command.ts
│   │   └── transfer-funds.command.ts
│   │
│   ├── services/
│   │   └── accounting.service.ts
│   │
│   └── handlers/
│
├── infrastructure/
│   ├── repositories/
│   └── persistence/
│
└── presentation/
    ├── controllers/
    └── dto/
```

The accounting module should expose application-level operations rather than allowing other modules to write directly into journal tables.

---

# 9. Financial Intelligence Layer

This layer aggregates information from the accounting engine and financial record modules.

It provides a consistent interpretation of the user's financial position.

## 9.1 Financial overview service

The financial overview service should calculate:

- Total liquid assets.
- Total savings.
- Total outstanding liabilities.
- Total income received.
- Total expenses incurred.
- Upcoming obligations.
- Available funds.
- Current net worth.

One particularly important distinction is between account balance and available funds.

### Account balance

The total amount currently held across selected financial accounts.

### Available funds

The amount remaining after considering financial obligations and other reserved funds.

A simplified calculation:

\\[ AvailableFunds = LiquidAssets - ReservedFunds \\]

Where:

\\[ ReservedFunds = UpcomingMandatoryObligations + SavingsReservations \\]

Care is required to avoid double-counting money. For example, a bill already paid must no longer be included among upcoming obligations. Similarly, a savings transfer between two of the user's accounts should not be counted as a new expense.

The actual calculation should operate on dated obligations and account balances, not just subtract every future bill from today's balance.

## 9.2 Financial data classification

Every financial event should carry an appropriate classification.

```
CONFIRMED
EXPECTED
ESTIMATED
CANCELLED
OVERDUE
```

This allows the forecasting engine to understand which events are reliable and which are uncertain.

---

# 10. Predictive Cash-Flow Engine

The forecasting engine is the mathematical heart of SpendSense AI.

It estimates the user's future financial position using their financial records and upcoming obligations.

It must not depend on the AI model.

## 10.1 Folder structure

```
forecasting/
│
├── domain/
│   ├── entities/
│   │   ├── forecast.entity.ts
│   │   └── forecast-point.entity.ts
│   │
│   ├── value-objects/
│   │   └── forecast-event.vo.ts
│   │
│   └── services/
│       ├── projection-engine.service.ts
│       ├── income-prediction.service.ts
│       ├── expense-prediction.service.ts
│       ├── uncertainty.service.ts
│       └── allowance-calculator.service.ts
│
├── application/
│   ├── forecast.service.ts
│   ├── forecast-builder.service.ts
│   └── forecast-refresh.service.ts
│
├── infrastructure/
│   ├── forecast.repository.ts
│   └── forecast-cache.service.ts
│
└── presentation/
    ├── forecast.controller.ts
    └── dto/
```

## 10.2 Forecast inputs

The engine should consider:

| Input                    | Purpose                             |
| ------------------------ | ----------------------------------- |
| Current account balances | Establish starting position         |
| Historical income        | Understand income patterns          |
| Expected income          | Estimate future inflows             |
| Historical expenses      | Understand spending patterns        |
| Upcoming bills           | Schedule future outflows            |
| Recurring expenses       | Project predictable spending        |
| Debt repayments          | Account for outstanding obligations |
| Savings commitments      | Account for planned savings         |
| Income reliability       | Estimate potential delays           |
| User spending plans      | Account for planned purchases       |

## 10.3 Basic projection calculation

For each day:

\\[ B_t = B\_{t-1} + I_t - E_t \\]

Where:

- \\(B_t\\) = projected balance on day \\(t\\).
- \\(I_t\\) = expected inflows on day \\(t\\).
- \\(E_t\\) = expected outflows on day \\(t\\).

For example:

**Illustrative cash-flow projection**

Starting balance

# GH₵2,500

Upcoming obligations

# GH₵1,500

---

| Event            | Amount    |
| ---------------- | --------- |
| Starting balance | GH₵2,500  |
| Rent             | -GH₵1,000 |
| Electricity      | -GH₵200   |
| Transport        | -GH₵300   |
| Expected income  | +GH₵1,500 |

---

**Projected balance**

# GH₵2,500

Illustrative figures only. Actual forecasts must use the dates and confidence levels of each event.

## 10.4 Forecasting horizons

Support different forecasting periods:

- Next 7 days.
- Next 14 days.
- Next 30 days.
- Next 60 days.
- Next 90 days.

The user should be able to switch between daily, weekly, and monthly views.

## 10.5 Income prediction

Income can be divided into three categories:

**Fixed income**

Examples: monthly salary, fixed allowance.

Use known dates and amounts.

**Irregular income**

Examples: freelance payments, commissions.

Use historical patterns where sufficient data exists.

**Expected income**

Payments the user anticipates receiving.

Use manually supplied expected dates and confidence indicators.

The engine should not automatically assume irregular income will arrive on a specific date.

For an initial implementation, use rule-based projections. Historical statistical models can be introduced after sufficient data has accumulated.

## 10.6 Suggested spending allowance

The system should calculate an appropriate daily or weekly spending allowance.

A simple approach:

\\[ DailyAllowance = \frac{SafeAvailableFunds}{RemainingDays} \\]

However, this is only valid if upcoming obligations have already been accounted for.

A better approach is to calculate the allowance using the next critical financial deadline.

For example:

```
Current date: 10 December
Next salary: 25 December
Rent due: 20 December
Available funds: GH₵1,500
Rent: GH₵1,000
Safety buffer: GH₵200
```

Then:

\\[ DailyAllowance = \frac{1500-1000-200}{10} \\]\\[ DailyAllowance = GH₵30 \\]

The engine can therefore recommend a spending allowance of GH₵30 per day under the stated assumptions.

It should recalculate when new income, expenses, or obligations are recorded.

---

# 11. Financial Time Travel — Scenario Simulation Engine

(Primary product differentiator)

Financial time travel allows users to simulate financial decisions without changing their actual financial records.

The scenario engine should be an independent domain module.

It consumes a snapshot of the user's financial position and a set of hypothetical changes.

It returns the resulting financial projections.

## 11.1 Folder structure

```
scenarios/
│
├── domain/
│   ├── entities/
│   │   ├── scenario.entity.ts
│   │   └── scenario-event.entity.ts
│   │
│   └── services/
│       ├── scenario-engine.service.ts
│       ├── scenario-validator.service.ts
│       ├── scenario-comparator.service.ts
│       └── scenario-impact.service.ts
│
├── application/
│   ├── create-scenario.service.ts
│   ├── simulate-scenario.service.ts
│   ├── compare-scenarios.service.ts
│   └── save-scenario.service.ts
│
├── infrastructure/
│   └── scenario.repository.ts
│
└── presentation/
    ├── scenario.controller.ts
    └── dto/
```

## 11.2 How time travel works

Suppose the user asks:

"What happens if I spend GH₵800 on a phone today?"

The following happens:

1. The frontend sends the proposed purchase to the backend.
2. The backend retrieves the latest financial snapshot.
3. The scenario engine creates a temporary hypothetical event.
4. The forecasting engine recalculates the user's future balances.
5. The scenario comparator compares the new projection against the original forecast.
6. The backend returns the differences.
7. The AI explains the consequences.

The scenario must not create an actual accounting journal entry.

## 11.3 Scenario calculation example

**Financial time travel**

Hypothetical purchase: GH₵800 phone

Without purchase

# GH₵1,200

Projected balance

With purchase

# GH₵400

Projected balance

---

**Impact of decision**

# -GH₵800

Illustrative scenario, not an actual financial assessment.

The system should additionally report:

- Whether any future bill becomes unaffordable.
- Whether the user breaches their safety buffer.
- Whether the purchase delays a savings goal.
- Whether the user may run out of money before their next expected income.

## 11.4 Scenario types

Initially support:

| Scenario                    | Example                          |
| --------------------------- | -------------------------------- |
| One-time purchase           | Buy a phone for GH₵800           |
| Delayed income              | Salary arrives five days late    |
| Unexpected expense          | Emergency expense of GH₵500      |
| Increased recurring expense | Rent increases by GH₵300         |
| Additional income           | Receive a freelance payment      |
| Savings adjustment          | Save GH₵200 monthly              |
| Reduced spending            | Reduce transport spending by 15% |

## 11.5 Scenario isolation

This is a critical rule.

Hypothetical transactions must never be mixed with confirmed financial records.

Use separate scenario tables and in-memory calculation structures.

A scenario should reference a versioned financial snapshot so that its assumptions remain traceable.

If the user's actual financial records change, the application should indicate that the scenario may need recalculation.

---

# 12. Affordability Assessment Engine

This engine determines whether a purchase is financially manageable.

It should be separate from the AI coach and scenario engine, although both can use its services.

## 12.1 Assessment inputs

- Purchase amount.
- Current liquid balances.
- Upcoming mandatory obligations.
- Expected income.
- Existing debt commitments.
- Savings commitments.
- User-defined safety buffer.
- Relevant forecast horizon.

## 12.2 Affordability evaluation

A basic calculation:

\\[ PostPurchaseFunds = AvailableFunds - PurchaseAmount \\]

Then:

\\[ SafetyMargin = PostPurchaseFunds - SafetyBuffer \\]

The assessment should also evaluate the projected balance throughout the relevant forecast horizon, not just immediately after the purchase.

For example, a purchase may leave the user with sufficient money today but cause a shortage when rent becomes due.

## 12.3 Assessment outcomes

```
COMFORTABLE
POSSIBLE_WITH_CAUTION
NOT_RECOMMENDED
INSUFFICIENT_INFORMATION
```

Each assessment should include:

```
purchase_amount
current_available_funds
projected_post_purchase_balance
safety_buffer
lowest_projected_balance
next_critical_obligation
assessment_status
calculation_timestamp
assumptions
```

The AI explains the outcome and may propose alternatives.

It must never invent an affordability assessment.

---

# 13. Financial Resilience Scorecard

The resilience module measures financial preparedness.

It should not be presented as a credit score or a judgment of someone's financial worth.

## 13.1 Indicators

| Indicator                    | What it measures                                                      |
| ---------------------------- | --------------------------------------------------------------------- |
| Emergency fund coverage      | How long available emergency savings could support essential spending |
| Upcoming obligation coverage | Ability to meet near-term commitments                                 |
| Income reliability           | Exposure to uncertain or delayed income                               |
| Debt pressure                | Impact of debt repayments on available cash                           |
| Cash-flow stability          | Frequency and severity of projected cash shortages                    |

## 13.2 Initial implementation

Start with understandable individual indicators rather than an arbitrary single score.

For example:

```
Emergency fund coverage: 1.5 months
Upcoming obligations: Covered
Income reliability: Moderate
Debt pressure: Low
Cash-flow stability: Needs attention
```

A combined score can be introduced later if it is transparent, explainable, and consistently calculated.

Do not compare users with one another or penalize someone simply because their income is low.

---

# 14. AI Financial Coach Architecture

(AI integration layer)

The AI coach should operate as a controlled interface between natural language and the financial intelligence services.

It should not have unrestricted access to the database or execute arbitrary financial operations.

## 14.1 AI module structure

```
ai-coach/
│
├── domain/
│   ├── entities/
│   │   ├── conversation.entity.ts
│   │   └── message.entity.ts
│   │
│   └── interfaces/
│       └── ai-model.interface.ts
│
├── application/
│   ├── services/
│   │   ├── chat-orchestrator.service.ts
│   │   ├── intent-classifier.service.ts
│   │   ├── context-builder.service.ts
│   │   ├── response-validator.service.ts
│   │   └── explanation.service.ts
│   │
│   ├── tools/
│   │   ├── get-financial-overview.tool.ts
│   │   ├── get-cash-flow.tool.ts
│   │   ├── simulate-scenario.tool.ts
│   │   ├── assess-affordability.tool.ts
│   │   └── get-upcoming-bills.tool.ts
│   │
│   └── prompts/
│       ├── system.prompt.ts
│       ├── financial-explanation.prompt.ts
│       └── scenario-explanation.prompt.ts
│
├── infrastructure/
│   ├── providers/
│   │   └── openrouter.provider.ts
│   │
│   ├── parsers/
│   ├── schemas/
│   └── ai-usage.repository.ts
│
└── presentation/
    ├── ai-coach.controller.ts
    └── dto/
```

## 14.2 Three-layer AI architecture

I recommend three distinct stages.

**Layer 1 — Language understanding**

The model interprets the user's question, identifies intent, and extracts relevant parameters.

Input: "Can I buy a phone for GH₵800 this weekend?"

**Layer 2 — Deterministic financial processing**

NestJS services retrieve financial data and execute calculations.

Output: Affordability assessment, projected balances, and safety-buffer impact.

**Layer 3 — Natural-language explanation**

The model converts validated results into clear explanations and alternative plans.

Output: A personalized explanation based on calculated results.

## 14.3 AI request flow

Example user message:

"Can I afford a GH₵800 phone this month?"

The process:

**Step 1: Receive the request**

The AI coach controller receives the user's message.

**Step 2: Classify intent**

The model returns a structured result.

```
{
  "intent": "AFFORDABILITY_CHECK",
  "entities": {
    "purchase_amount": 800,
    "currency": "GHS",
    "purchase_category": "ELECTRONICS"
  },
  "requires_financial_data": true
}
```

**Step 3: Validate extracted information**

The backend checks:

- Is the amount valid?
- Is the currency supported?
- Is the intent supported?
- Is any necessary information missing?

**Step 4: Execute the relevant financial service**

The affordability engine performs the actual assessment.

**Step 5: Build explanation context**

The backend provides the AI with the calculated result and supporting facts.

**Step 6: Generate the explanation**

The AI produces a structured response.

**Step 7: Validate and return**

The response is checked against the result and the expected response schema before reaching the frontend.

## 14.4 AI tool boundaries

The model should have access to a limited collection of backend tools.

| Tool                          | Function                         |
| ----------------------------- | -------------------------------- |
| `get_financial_overview`      | Retrieve financial summary       |
| `get_cash_flow_forecast`      | Retrieve projected balances      |
| `get_upcoming_bills`          | Retrieve upcoming obligations    |
| `assess_affordability`        | Calculate purchase affordability |
| `simulate_financial_scenario` | Evaluate hypothetical decisions  |
| `get_savings_projection`      | Calculate savings outcomes       |

The tools should be implemented as normal TypeScript application services.

The model can request their execution through a controlled tool-calling interface. The backend must validate and authorize every request.

Never give the AI model direct database credentials.

## 14.5 OpenRouter integration

Use an abstraction layer around OpenRouter.

This makes it possible to change models without changing the rest of the AI architecture.

```
export interface AIModelProvider {
  generateStructuredResponse<T>(
    input: AIRequest,
    schema: object,
  ): Promise<T>;

  generateExplanation(
    input: AIRequest,
  ): Promise<string>;
}
```

The OpenRouter provider implements this interface.

Use structured outputs or supported constrained-format responses where available. Validate all model responses independently using Zod or equivalent runtime schema validation.

Do not assume every model available through OpenRouter supports identical structured-output or tool-calling capabilities.

## 14.6 AI model responsibilities

The model should perform:

- Intent classification.
- Natural-language entity extraction.
- Question interpretation.
- Financial explanation.
- Alternative-plan presentation.
- Follow-up question generation.

The model should not perform:

- Account balance calculations.
- Journal posting.
- Financial forecasting.
- Safety-buffer calculations.
- Affordability decisions.
- Scenario arithmetic.
- Transaction synchronization.

## 14.7 Handling insufficient information

Suppose a user asks:

"Can I afford to move into a new apartment?"

The application may not know:

- The rent amount.
- The deposit.
- Moving costs.
- Expected monthly utilities.

The AI should ask for the missing information rather than fabricate a conclusion.

This is particularly important when the application has incomplete financial records.

---

# 15. Redis and BullMQ Architecture

Redis and BullMQ should handle tasks that do not need to block normal API responses.

Do not introduce background jobs for every operation.

Financial transaction posting, for example, should happen synchronously so that the user receives confirmation only after the accounting transaction has been committed.

## 15.1 Queue structure

```
jobs/
│
├── recurring/
│   ├── recurring.processor.ts
│   └── recurring.scheduler.ts
│
├── forecasting/
│   ├── forecast.processor.ts
│   └── forecast.scheduler.ts
│
├── notifications/
│   ├── notification.processor.ts
│   └── notification.scheduler.ts
│
├── ai/
│   └── ai.processor.ts
│
└── synchronization/
    └── sync.processor.ts
```

## 15.2 Recommended queues

| Queue              | Responsibility                          |
| ------------------ | --------------------------------------- |
| `recurring-events` | Generate due recurring financial events |
| `forecast-refresh` | Recalculate affected forecasts          |
| `notifications`    | Process proactive financial alerts      |
| `ai-tasks`         | Process eligible asynchronous AI tasks  |
| `sync-events`      | Process deferred synchronization work   |
| `maintenance`      | Cleanup and periodic maintenance        |

## 15.3 Example workflow

A user records a new expense.

1. The backend validates the transaction.
2. The accounting engine posts the journal entry.
3. The database transaction commits.
4. A forecast-refresh job is scheduled.
5. A notification evaluation job may be scheduled.
6. The API immediately returns the successful transaction response.
7. Workers process the background jobs.

Use an outbox pattern for reliable job publication: save the business change and an event record in the same PostgreSQL transaction, then publish that event to BullMQ. This avoids losing a background task if the database commit succeeds but Redis is temporarily unavailable.

## 15.4 Job reliability

Every worker should support:

- Retries.
- Exponential backoff.
- Idempotent execution.
- Failure logging.
- Dead-letter or failed-job inspection.
- Appropriate concurrency limits.

Do not let a failed notification job reverse a successfully posted financial transaction.

---

# 16. Offline-First Architecture

Offline support is a major architectural requirement because users must be able to record transactions even when connectivity is unreliable.

SQLite and Drift will provide the local database.

## 16.1 Local database structure

```
core/database/
│
├── app_database.dart
│
├── tables/
│   ├── transactions_table.dart
│   ├── accounts_table.dart
│   ├── categories_table.dart
│   ├── commitments_table.dart
│   ├── expected_income_table.dart
│   ├── forecasts_table.dart
│   ├── scenarios_table.dart
│   ├── pending_operations_table.dart
│   └── sync_metadata_table.dart
│
├── daos/
│   ├── transaction_dao.dart
│   ├── account_dao.dart
│   ├── commitment_dao.dart
│   └── sync_dao.dart
│
└── migrations/
```

## 16.2 Local-first transaction creation

When a user records an expense:

1. Validate the input locally.
2. Generate a unique transaction ID.
3. Save the transaction in SQLite.
4. Mark it as pending synchronization.
5. Update the local transaction list.
6. Queue the operation.
7. Synchronize when internet connectivity is available.
8. Receive server confirmation.
9. Update the local record's synchronization status.

Possible synchronization states:

```
PENDING
SYNCING
SYNCED
FAILED
CONFLICT
```

## 16.3 Synchronization architecture

```
Flutter UI
    |
    v
Transaction Controller
    |
    v
Transaction Repository
    |
    +----------------------+
    |                      |
    v                      v
Local Data Source     Remote Data Source
    |                      |
    v                      v
SQLite / Drift        NestJS REST API
    |                      |
    +----------+-----------+
               |
               v
        Sync Manager
               |
               v
       Pending Operations
```

The repository provides a unified interface to the UI while coordinating local persistence and remote synchronization.

## 16.4 Conflict resolution

Not all financial records should follow the same conflict-resolution strategy.

Recommended rules:

| Situation                                             | Resolution                                                            |
| ----------------------------------------------------- | --------------------------------------------------------------------- |
| New local transaction                                 | Upload using its stable ID                                            |
| Duplicate upload                                      | Return existing transaction through idempotency                       |
| Local edit to a locally created, unsynced transaction | Update local record                                                   |
| Edit to an already posted server transaction          | Submit a correction or reversal workflow                              |
| Server-side update to a recurring commitment          | Refresh local copy and surface relevant changes                       |
| Simultaneous conflicting edits                        | Flag for resolution or apply an explicitly defined server-side policy |

Avoid blindly using last-write-wins for financial records.

## 16.5 Offline financial calculations

The mobile application may calculate provisional summaries from its local records.

However, it must distinguish between:

- Server-confirmed financial position.
- Locally updated financial position.
- Last synchronized forecast.
- Provisional offline forecast.

A locally calculated forecast should never be presented as a freshly server-validated prediction.

---

# 17. API Architecture

Use REST APIs with versioning.

Base URL:

```
/api/v1
```

Use standard HTTP methods and consistent response structures.

## 17.1 Main API modules

| Resource       | Endpoint                  | Purpose                     |
| -------------- | ------------------------- | --------------------------- |
| Authentication | `/auth/me`                | Retrieve current user       |
| Profile        | `/users/me`               | Profile management          |
| Accounts       | `/accounts`               | Account management          |
| Transactions   | `/transactions`           | Financial transactions      |
| Income         | `/income`                 | Income records              |
| Expenses       | `/expenses`               | Expense records             |
| Commitments    | `/commitments`            | Financial obligations       |
| Recurring      | `/recurring-transactions` | Recurring event management  |
| Savings        | `/savings-goals`          | Savings goals               |
| Debts          | `/debts`                  | Debt management             |
| Overview       | `/financial-overview`     | Financial summary           |
| Forecast       | `/cash-flow/forecast`     | Future cash-flow projection |
| Scenarios      | `/scenarios`              | Time-travel scenarios       |
| Affordability  | `/affordability/assess`   | Purchase assessment         |
| Resilience     | `/resilience`             | Resilience indicators       |
| AI Coach       | `/ai-coach/chat`          | Natural-language assistant  |
| Notifications  | `/notifications`          | Financial alerts            |
| Sync           | `/sync`                   | Offline synchronization     |

## 17.2 Example: Transaction creation

```
POST /api/v1/transactions
Authorization: Bearer <access_token>
Idempotency-Key: <unique-operation-id>
Content-Type: application/json
```

Request:

```
{
  "accountId": "account-uuid",
  "type": "EXPENSE",
  "amount": 15000,
  "currency": "GHS",
  "categoryId": "category-uuid",
  "description": "Transport",
  "transactionDate": "2026-12-19T10:30:00Z"
}
```

Response:

```
{
  "success": true,
  "data": {
    "id": "transaction-uuid",
    "type": "EXPENSE",
    "amount": 15000,
    "currency": "GHS",
    "status": "POSTED",
    "createdAt": "2026-12-19T10:30:00Z"
  }
}
```

The actual API should distinguish between transaction amount and its currency's minor-unit representation clearly in its documentation.

## 17.3 Example: Forecast endpoint

```
GET /api/v1/cash-flow/forecast?days=30
```

Response:

```
{
  "success": true,
  "data": {
    "currency": "GHS",
    "startingBalance": 250000,
    "lowestProjectedBalance": 45000,
    "shortfallRisk": true,
    "forecastHorizon": 30,
    "points": [
      {
        "date": "2026-12-20",
        "projectedBalance": 220000
      },
      {
        "date": "2026-12-21",
        "projectedBalance": 180000
      }
    ],
    "calculatedAt": "2026-12-19T12:00:00Z"
  }
}
```

## 17.4 Example: Scenario endpoint

```
POST /api/v1/scenarios/simulate
```

Request:

```
{
  "name": "Buy a new phone",
  "events": [
    {
      "type": "ONE_TIME_EXPENSE",
      "amount": 80000,
      "currency": "GHS",
      "date": "2026-12-20"
    }
  ]
}
```

Response:

```
{
  "success": true,
  "data": {
    "scenarioId": "scenario-uuid",
    "baselineMinimumBalance": 120000,
    "scenarioMinimumBalance": 40000,
    "difference": -80000,
    "safetyBufferBreached": true,
    "affectedCommitments": [],
    "assumptions": []
  }
}
```

All amounts in these examples are represented in minor units.

---

# 18. Service Connection Architecture

This section defines how the individual services communicate.

## 18.1 Frontend to backend

Flutter communicates with NestJS through a centralized API client.

Responsibilities:

- Attach authentication tokens.
- Handle token refresh.
- Serialize and deserialize JSON.
- Handle API errors.
- Support request cancellation where appropriate.
- Apply request timeouts.
- Handle idempotency keys.

Recommended packages:

```
dependencies:
  flutter_riverpod:
  riverpod_annotation:
  go_router:
  dio:
  drift:
  sqlite3_flutter_libs:
  supabase_flutter:
  flutter_secure_storage:
  connectivity_plus:
  freezed_annotation:
  json_annotation:
```

Use `build_runner`, `freezed`, and `json_serializable` where useful.

## 18.2 Backend to PostgreSQL

NestJS communicates with PostgreSQL through Prisma.

```
Controller
   |
   v
Application Service
   |
   v
Domain Service
   |
   v
Repository
   |
   v
Prisma Service
   |
   v
PostgreSQL
```

For financial posting, use a single database transaction to persist the business transaction and its corresponding journal entries.

For complex accounting operations, enforce additional integrity constraints at the database level where practical.

## 18.3 Backend to Redis

Redis supports:

- BullMQ queues.
- Caching.
- Distributed coordination where needed.
- Temporary processing state.

Do not use Redis as the permanent storage for financial records.

## 18.4 Backend to OpenRouter

The AI module communicates with OpenRouter through an internal provider abstraction.

The API key must be stored in backend environment variables or a managed secrets system.

Never expose the key in the Flutter application.

## 18.5 Backend to Firebase

Firebase Cloud Messaging delivers notifications to the mobile application.

The notification service determines what should be sent. Firebase handles delivery.

The backend should store notification records independently of the delivery provider.

## 18.6 Authentication connection

Recommended flow:

1. Flutter authenticates through Supabase Auth.
2. Supabase returns an access token.
3. Flutter sends that token to NestJS.
4. NestJS verifies the token.
5. The backend derives the authenticated user ID from the verified identity.
6. All financial operations are scoped to that user.

Do not trust a `userId` supplied in a request body as proof of ownership.

For server-side Supabase access, use the appropriate service credentials securely. Do not expose service-role credentials to the client.

---

# 19. Complete Data Flow Examples

Understanding how the system works end-to-end is more important than understanding each module individually.

## 19.1 User records an expense

```
Flutter UI
    |
    v
Transaction Form
    |
    v
Transaction Controller
    |
    v
Transaction Repository
    |
    v
SQLite (local save)
    |
    v
Sync Manager
    |
    v
NestJS Transactions API
    |
    v
Transaction Service
    |
    v
Accounting Engine
    |
    v
PostgreSQL
    |
    +------------------------+
    |                        |
    v                        v
Forecast Refresh         Audit Record
    |
    v
Redis / BullMQ
    |
    v
Forecast Worker
    |
    v
Updated Forecast
    |
    v
Flutter Refresh
```

The transaction is locally visible immediately. The server confirms its authoritative posting after synchronization.

## 19.2 User asks an AI question

```
Flutter AI Chat
      |
      v
AI Coach API
      |
      v
Chat Orchestrator
      |
      v
OpenRouter
      |
      v
Intent + Parameters
      |
      v
Validation
      |
      v
Financial Service
      |
      +-----------------------+
      |                       |
      v                       v
Forecasting Engine       Affordability Engine
      |                       |
      +-----------+-----------+
                  |
                  v
          Structured Results
                  |
                  v
          Context Builder
                  |
                  v
              OpenRouter
                  |
                  v
          Response Validation
                  |
                  v
              Flutter UI
```

For a straightforward question, the system can avoid a second model call if the initial request already contains sufficient structured information. The orchestration layer should use the least expensive reliable flow.

## 19.3 User performs financial time travel

```
Flutter Scenario Screen
          |
          v
Scenario Controller
          |
          v
Scenario API
          |
          v
Scenario Validation
          |
          v
Financial Snapshot
          |
          v
Scenario Engine
          |
          v
Forecasting Engine
          |
          v
Scenario Comparator
          |
          v
Structured Results
          |
          v
Flutter Visualization
          |
          v
Optional AI Explanation
```

Notice that the scenario engine and forecasting engine perform the calculations independently of the AI.

---

# 20. Notification and Proactive Coaching Architecture

SpendSense AI should proactively notify users about important financial situations.

However, notifications should be triggered by deterministic rules rather than by asking an AI model to continuously monitor the user's finances.

## 20.1 Notification triggers

Examples:

- Upcoming bill.
- Projected cash shortage.
- Expected income delay.
- Safety-buffer breach.
- Savings milestone.
- Unusually high spending.
- Recurring commitment approaching.

## 20.2 Notification workflow

```
Financial Records
      |
      v
Forecasting Engine
      |
      v
Notification Rules Engine
      |
      v
Notification Event
      |
      v
BullMQ Queue
      |
      v
Notification Worker
      |
      v
Notification Service
      |
      v
Firebase Cloud Messaging
      |
      v
Flutter Application
```

## 20.3 Example notification

"Your rent is due in four days. Based on your recorded expenses and planned spending, you may have a GH₵250 shortfall. Consider reducing discretionary spending this week."

The notification should link to the relevant forecast and explain which financial records contributed to it.

Users should be able to configure notification categories, frequency, quiet hours, and thresholds.

---

# 21. Security and Data Privacy

Financial applications require strong security from the beginning.

## 21.1 Authentication and authorization

- Supabase Auth for identity.
- JWT verification in NestJS.
- User-scoped data access.
- Role-based permissions for administrative operations.
- Secure token storage on mobile.
- Session expiration and refresh handling.

## 21.2 Database security

- Enable PostgreSQL Row Level Security where appropriate.
- Restrict access to user-owned records.
- Use parameterized database access through Prisma.
- Prevent cross-user data access.
- Maintain database backups.
- Separate development, staging, and production databases.

If using Prisma through a privileged server connection, application-level ownership checks must be enforced on every relevant operation. RLS should be treated as an additional protection layer, not assumed to apply automatically to privileged database connections.

## 21.3 AI privacy

The AI layer should only receive the information necessary to answer a particular question.

For example, a question about upcoming rent does not require sending the user's entire transaction history to the model.

Implement:

- Context minimization.
- Sensitive data redaction.
- Request and response validation.
- AI usage logging.
- Model timeout handling.
- Rate limiting.
- Conversation ownership checks.

Avoid sending unnecessary personally identifying information to external AI providers.

## 21.4 Audit logging

Record sensitive operations:

- Transaction posting.
- Transaction reversal.
- Account creation.
- Financial commitment changes.
- Savings adjustments.
- Authentication events.
- Changes to important financial settings.

Never log authentication tokens, passwords, or unnecessary raw financial conversation content.

---

# 22. Testing Architecture

Testing is particularly important because errors in financial calculations can undermine the entire application.

Use different testing levels.

## 22.1 Backend tests

| Test type         | What to test                            |
| ----------------- | --------------------------------------- |
| Unit tests        | Financial calculations and domain rules |
| Integration tests | Services interacting with PostgreSQL    |
| API tests         | Endpoint behavior and validation        |
| Accounting tests  | Journal balancing and reversals         |
| Forecast tests    | Projection accuracy                     |
| Scenario tests    | Baseline versus hypothetical results    |
| AI tests          | Intent extraction and output validation |
| Worker tests      | Queue retries and idempotency           |

## 22.2 Critical accounting tests

Examples:

- A posted journal entry always balances.
- A transfer does not increase income.
- A loan does not count as earned income.
- Reversing a transaction restores the previous balance.
- Duplicate requests do not create duplicate journal entries.
- Concurrent operations cannot corrupt account balances.

## 22.3 Forecasting tests

Test:

- Fixed monthly income.
- Irregular income.
- Delayed salary.
- Multiple upcoming bills.
- Unexpected expenses.
- Insufficient available funds.
- Overlapping commitments.
- Missing or unreliable income estimates.

## 22.4 Scenario tests

For a scenario that introduces a GH₵800 purchase:

- The baseline forecast remains unchanged.
- The hypothetical balance reflects the GH₵800 reduction.
- Upcoming bills remain in the correct order.
- The safety buffer is recalculated.
- No real journal entries are created.
- Repeated simulations with identical inputs produce identical results.

## 22.5 Flutter tests

- Widget tests for transaction forms.
- Provider tests for feature state.
- Repository tests for local and remote data sources.
- Offline transaction creation.
- Synchronization and retry behavior.
- Forecast chart rendering.
- Scenario visualization.
- AI chat interactions.

---

# 23. Deployment and Infrastructure

For the initial release, avoid unnecessarily complicated infrastructure.

## 23.1 Deployment architecture

| Component           | Hosting recommendation              |
| ------------------- | ----------------------------------- |
| Flutter application | Google Play Store / Apple App Store |
| NestJS API          | Docker-compatible cloud hosting     |
| PostgreSQL          | Supabase                            |
| Redis               | Managed Redis                       |
| BullMQ workers      | Separate worker process/container   |
| AI                  | OpenRouter                          |
| Notifications       | Firebase                            |
| File storage        | Supabase Storage                    |

## 23.2 Backend deployment structure

Run the API and worker processes separately from the same backend codebase.

```
backend/
    |
    +-- API Process
    |      |
    |      +-- REST Controllers
    |      +-- Application Services
    |      +-- Database Access
    |
    +-- Worker Process
           |
           +-- Recurring Jobs
           +-- Forecast Jobs
           +-- Notification Jobs
           +-- AI Jobs
```

This allows you to scale API traffic independently of background processing.

## 23.3 Environment configuration

Example:

```
NODE_ENV=development
PORT=3000
API_PREFIX=api/v1

DATABASE_URL=
DIRECT_URL=

SUPABASE_URL=
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

REDIS_URL=

OPENROUTER_API_KEY=
OPENROUTER_MODEL=

FIREBASE_PROJECT_ID=
FIREBASE_CLIENT_EMAIL=
FIREBASE_PRIVATE_KEY=

JWT_ISSUER=
```

Keep actual secrets outside version control.

For production, use managed secrets rather than relying exclusively on `.env` files.

---

# 24. Important Architectural Decisions

The following decisions should be treated as foundational.

| Area            | Decision                             | Reason                                 |
| --------------- | ------------------------------------ | -------------------------------------- |
| Architecture    | Modular monolith                     | Simplicity and maintainability         |
| Frontend        | Feature-first architecture           | Clear feature boundaries               |
| State           | Riverpod                             | Reactive and testable state management |
| Backend         | NestJS                               | Modular TypeScript application         |
| Database        | PostgreSQL                           | Relational integrity                   |
| ORM             | Prisma                               | Type-safe database access              |
| Accounting      | Custom double-entry engine           | Accurate financial records             |
| Offline storage | SQLite + Drift                       | Local-first operation                  |
| Synchronization | Repository + sync manager            | Reliable offline workflows             |
| Queues          | BullMQ                               | Background processing                  |
| Cache           | Redis                                | Performance and job infrastructure     |
| AI              | OpenRouter abstraction               | Model flexibility                      |
| Forecasting     | Deterministic rules and calculations | Explainability                         |
| Scenarios       | Isolated simulation engine           | Safe financial time travel             |
| Authentication  | Supabase Auth                        | Managed identity                       |
| Notifications   | FCM                                  | Push notification delivery             |
| API             | REST + OpenAPI                       | Consistent client integration          |

---

# 25. Suggested Development Phases

I would not implement all these modules simultaneously.

SpendSense AI has several interconnected financial components, and the accounting foundation must be reliable before building sophisticated forecasting and AI features.

I recommend the following sequence.

1. **Phase 1 — Project foundation**
   - Set up monorepo.
   - Initialize Flutter application.
   - Initialize NestJS backend.
   - Configure Supabase PostgreSQL.
   - Configure Prisma.
   - Implement authentication.
   - Establish API conventions.
   - Configure testing and CI.

   (Foundation)
2. **Phase 2 — Financial records and accounting**
   - User profiles and preferences.
   - Account management.
   - Transaction categories.
   - Income and expenses.
   - Custom double-entry accounting.
   - Journal validation.
   - Transaction reversals.
   - Financial overview.

   (Core financial infrastructure)
3. **Phase 3 — Financial commitments**
   - Recurring commitments.
   - Expected income.
   - Savings goals.
   - Debt management.
   - Financial calendar.
   - Recurring event generation.

   (Financial planning)
4. **Phase 4 — Cash-flow forecasting**
   - Projection engine.
   - Income estimation.
   - Expense estimation.
   - Upcoming obligations.
   - Cash shortage detection.
   - Daily and weekly allowances.
   - Forecast visualization.

   (Predictive intelligence)
5. **Phase 5 — Financial time travel and affordability**
   - Scenario engine.
   - Scenario comparison.
   - Purchase affordability.
   - Safety-buffer calculations.
   - Savings projections.
   - Resilience indicators.

   (Core differentiation)
6. **Phase 6 — AI financial coach**
   - OpenRouter integration.
   - Intent classification.
   - Structured extraction.
   - Financial context builder.
   - Backend tool calling.
   - Natural-language explanations.
   - AI response validation.
   - Conversation management.

   (AI capabilities)
7. **Phase 7 — Offline support and synchronization**
   - SQLite schema.
   - Drift repositories.
   - Local-first transaction creation.
   - Pending operation queue.
   - Synchronization API.
   - Conflict resolution.
   - Offline financial summaries.

   (Reliability)
8. **Phase 8 — Proactive coaching and notifications**
   - Notification rules.
   - Financial event triggers.
   - BullMQ workers.
   - Firebase integration.
   - User notification preferences.
9. **Phase 9 — Hardening and deployment**
   - Security review.
   - Accounting integrity tests.
   - Forecast validation.
   - Performance testing.
   - Monitoring.
   - Production deployment.
   - Mobile release.

One important implementation detail: offline support should not be left entirely until Phase 7. Establish transaction IDs, idempotency, synchronization metadata, and repository boundaries in Phase 2. Phase 7 completes the offline functionality rather than retrofitting it into an already tightly coupled application.

---

# 26. Recommended Initial MVP Scope

Although the architecture supports a sophisticated financial assistant, the first release should be deliberately smaller.

I recommend launching with these capabilities:

| Feature               | MVP scope                                            |
| --------------------- | ---------------------------------------------------- |
| Authentication        | Registration, login, session management              |
| Accounts              | Cash, bank, and Mobile Money                         |
| Transactions          | Record income and expenses                           |
| Accounting            | Double-entry posting and balances                    |
| Commitments           | Upcoming bills and recurring obligations             |
| Dashboard             | Current balance, available funds, financial overview |
| Forecasting           | 30-day cash-flow projection                          |
| Affordability         | Purchase affordability assessment                    |
| Financial time travel | One-time purchase and delayed-income scenarios       |
| AI Coach              | Natural-language questions and explanations          |
| Offline support       | Local transaction creation and synchronization       |

Defer advanced statistical forecasting, a combined resilience score, sophisticated anomaly detection, and complex multi-scenario comparisons until the fundamental financial engine has been validated.

## 26.1 What the first MVP should demonstrate

A user should be able to:

1. Register and create their financial profile.
2. Add their cash, bank, or Mobile Money accounts.
3. Record their income.
4. Record expenses.
5. Add rent, bills, and other commitments.
6. See their available funds.
7. View a 30-day cash-flow forecast.
8. Identify when they may run short of money.
9. Simulate purchasing an item.
10. Ask the AI coach whether they can afford it.

That is already a compelling product demonstration.

---

# 27. Additional Architectural Recommendations

There are a few decisions I would make now to prevent substantial architectural changes later.

## 27.1 Introduce financial snapshots

Forecasting and scenario simulation should operate on consistent financial snapshots.

A snapshot represents the financial state used for a particular calculation.

It can contain:

- Account balances.
- Confirmed income.
- Expected income.
- Upcoming commitments.
- Savings reservations.
- Outstanding debts.
- Calculation timestamp.
- Source record versions.

This makes financial calculations reproducible.

It also allows the AI to explain exactly which financial information informed a response.

## 27.2 Introduce forecast versions

A forecast should not be treated as permanently accurate.

When a user records a new expense, changes a bill, or receives income, the existing forecast may become outdated.

Store:

```
forecast_id
user_id
version
snapshot_id
forecast_horizon
calculated_at
calculation_status
```

The frontend should be able to identify whether a forecast is current or requires recalculation.

## 27.3 Make recurring transactions separate from actual transactions

A recurring commitment is not itself a completed financial transaction.

For example:

- Rent due every month is a recurring commitment.
- Paying rent on 1 December is an actual transaction.

The recurring scheduler can generate expected financial events, but it should not automatically record an expense as paid.

This distinction is essential for accurate forecasts.

## 27.4 Introduce a financial event model

I recommend introducing a unified financial event abstraction.

A financial event represents something that affects or may affect the user's future cash position.

Examples:

```
CONFIRMED_INCOME
EXPECTED_INCOME
CONFIRMED_EXPENSE
EXPECTED_EXPENSE
RECURRING_COMMITMENT
DEBT_REPAYMENT
SAVINGS_CONTRIBUTION
HYPOTHETICAL_PURCHASE
```

The forecasting engine can consume these events through a consistent interface.

This avoids writing separate forecasting algorithms for every financial feature.

## 27.5 Design for explainable forecasts

Every important forecast result should have supporting information.

For example:

```
{
  "risk": "POTENTIAL_SHORTFALL",
  "shortfallAmount": 25000,
  "currency": "GHS",
  "riskDate": "2026-12-24",
  "contributingEvents": [
    {
      "type": "UPCOMING_RENT",
      "amount": 100000
    },
    {
      "type": "EXPECTED_INCOME_DELAY",
      "days": 5
    }
  ]
}
```

The AI can explain these factors without inventing additional reasons.

---

# 28. Final Architectural Position

The most important architectural decision for SpendSense AI is how its financial intelligence is separated from its conversational AI.

I would organize the entire product around the following five engines:

**1. Accounting Engine**

Knows what actually happened. Maintains accurate financial records and balances.

---

**2. Forecasting Engine**

Estimates what is likely to happen based on financial history and future commitments.

---

**3. Scenario Engine**

Explores what could happen if the user makes different financial decisions.

---

**4. Financial Decision Engine**

Evaluates affordability, safety buffers, upcoming obligations, and financial resilience.

---

**5. AI Coaching Engine**

Understands questions, connects users to the correct financial services, and explains results.

These five engines work together but should remain independently testable.

The accounting engine establishes the truth. The forecasting engine estimates the future. The scenario engine explores alternatives. The decision engine evaluates trade-offs. The AI coach makes the results understandable and actionable.

**My strongest recommendation:** Build the accounting engine, financial event model, and forecasting engine before investing heavily in AI integration. Those three components will determine whether SpendSense AI is genuinely useful or simply another chatbot attached to a budgeting application.

If these foundations are implemented correctly, Financial Time Travel can become the product's defining experience rather than just another feature.

---