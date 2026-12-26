# SpendSense AI

SpendSense AI is a personal cash-flow management app that helps people understand their financial position, anticipate cash shortages and make better spending decisions.

It is **a financial calculation engine first and an AI coach second**:

1. **Reliable financial record** — income, expenses, transfers, commitments, savings and debts, backed by a custom double-entry accounting ledger.
2. **Deterministic cash-flow forecasting** — projected balances, shortfall detection and spending allowances calculated from verified records and scheduled events.
3. **Financial time travel** — simulate decisions ("What if I buy a GH₵800 phone?") without touching real records.
4. **AI financial coach** — explains verified results in plain language. The AI never calculates balances, forecasts or affordability.

## Repository structure

```text
.
├── apps/
│   ├── backend/          NestJS API — owns financial data and business rules
│   └── mobile/           Flutter app — feature-first, Riverpod, offline-capable
├── packages/
│   └── contracts/        Shared API schemas / OpenAPI artifacts (no business logic)
├── docs/                 Technical documentation
├── architecture.md       System architecture
├── api-specification.md  REST API contract (/api/v1)
├── database-schema.md    PostgreSQL / Prisma schema
└── tasks.md              Incremental implementation plan
```

## Technology stack

| Layer | Technology |
|---|---|
| Mobile | Flutter / Dart, Riverpod, GoRouter, Drift (SQLite) |
| Backend | NestJS / TypeScript, Swagger / OpenAPI |
| Database | PostgreSQL on Supabase, Prisma ORM |
| Auth | Supabase Auth (JWT) |
| Cache / jobs | Redis, BullMQ |
| AI | OpenRouter |
| Notifications | Firebase Cloud Messaging |
| Testing | Jest, Flutter Test |
| Deployment | Docker |

Money is always stored and calculated as integer minor units (e.g. GH₵25.50 = `2550` pesewas) and serialized as strings in API responses.

## Development setup

### Prerequisites

- Node.js 22+ and npm
- Flutter SDK (stable) with an Android emulator or device
- A Supabase project (PostgreSQL + Auth)
- Redis (optional for early development; required for background jobs)

### Backend

```bash
cd apps/backend
cp .env.example .env      # fill in Supabase, database, Redis and OpenRouter values
npm install
npm run prisma:migrate:dev  # create/apply migrations in development
npm run start:dev           # http://localhost:3000/api/v1
```

Health checks: `GET /api/v1/health` (liveness) and `GET /api/v1/health/ready` (database/Redis).

Migrations live in `apps/backend/prisma/migrations` and run over `DIRECT_URL` (Supabase session connection, port 5432). Use `npm run prisma:migrate:deploy` for staging/production and `npm run prisma:migrate:status` to check what has been applied. Never edit a migration that has already been applied.

### Mobile

```bash
cd apps/mobile
flutter pub get
flutter run
```

### Tests

```bash
cd apps/backend && npm test
cd apps/mobile && flutter test
```

## Documentation

See [`architecture.md`](architecture.md), [`api-specification.md`](api-specification.md), [`database-schema.md`](database-schema.md) and [`tasks.md`](tasks.md).
