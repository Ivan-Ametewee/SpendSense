# SpendSense AI — API Specification

**Document:** `api-specification.md`  
**Version:** 1.0  
**Status:** Initial implementation specification  
**Backend:** NestJS + TypeScript  
**API Style:** REST  
**Base Path:** `/api/v1`  
**Authentication:** Supabase Auth (JWT)  
**Database:** PostgreSQL + Prisma

---

# 1. Purpose

This document defines the REST API contract for SpendSense AI.

It establishes how the Flutter application communicates with the NestJS backend and how financial services expose their functionality.

The API supports:

- User profiles and preferences.
- Financial accounts.
- Transactions.
- Income and expenses.
- Financial commitments.
- Recurring financial events.
- Savings goals.
- Debts.
- Financial overview.
- Cash-flow forecasting.
- Financial time travel.
- Affordability assessments.
- Financial resilience.
- AI financial coaching.
- Notifications.
- Offline synchronization.

The API must preserve the distinction between actual financial records, expected financial events, calculated projections, and hypothetical scenarios.

# 2. General API Conventions

## 2.1 Base URL

Development:

```text
http://localhost:3000/api/v1
```

Production:

```text
https://api.spendsense.ai/api/v1
```

The production hostname is a proposed convention and must be replaced with the actual deployment domain.

### Interactive documentation

The running server serves OpenAPI docs at `/docs` (JSON at `/docs-json`), outside the API prefix. Set `API_DOCS=false` to turn them off. The docs list every route with its tag, auth requirement, request body and query parameters (from the DTOs), the success, paginated or error envelope, and common errors. The exact `data` shape of each route is the one in this document.

## 2.2 HTTP methods

| Method | Purpose |
|---|---|
| GET | Retrieve resources |
| POST | Create resources or execute operations |
| PATCH | Partially update resources |
| PUT | Replace a resource where explicitly supported |
| DELETE | Delete eligible resources |

For posted financial records, `DELETE` must not physically remove accounting history.

Use reversal operations instead.

## 2.3 Authentication

Protected endpoints require:

```http
Authorization: Bearer <supabase_access_token>
```

NestJS must:

1. Extract the bearer token.
2. Verify its signature and claims using the configured Supabase JWT verification strategy.
3. Validate its issuer, audience, and expiration.
4. Extract the authenticated user UUID.
5. Attach the authenticated identity to the request.
6. Apply ownership checks before accessing financial records.

Never trust a user ID provided in the request body.

## 2.4 Request headers

Standard headers:

```http
Content-Type: application/json
Accept: application/json
Authorization: Bearer <access_token>
```

For financial creation and synchronization operations:

```http
Idempotency-Key: <unique-operation-uuid>
```

For optimistic concurrency where supported:

```http
If-Match: <resource-version>
```

The backend must reject duplicate idempotency keys with a different payload rather than silently treating them as the same operation.

## 2.5 Money representation

All monetary values are represented as decimal strings containing integer minor units.

Example:

```json
{
  "amount": "15000",
  "currency": "GHS"
}
```

This represents GH₵150.00.

Reasons:

- PostgreSQL uses `BIGINT`.
- TypeScript uses `bigint`.
- JavaScript JSON cannot serialize native `bigint`.
- Dart can safely parse the string into `int`.

Never return authoritative monetary amounts as floating-point numbers.

## 2.6 Date conventions

Use ISO 8601.

Timestamp example:

```text
2026-12-19T10:30:00.000Z
```

Date-only example:

```text
2026-12-25
```

Use date-only values for events whose meaning is based on a calendar date, such as rent due dates.

Use timestamps for actual transactions where the time of occurrence matters.

## 2.7 Pagination

Use cursor-based pagination for collection endpoints.

Query parameters:

```text
limit=20
cursor=<opaque-cursor>
```

Maximum page size: 100.

Example:

```http
GET /api/v1/transactions?limit=20&cursor=eyJzIjoiLi4uIn0
```

Response:

```json
{
  "success": true,
  "data": [],
  "pagination": {
    "limit": 20,
    "hasMore": true,
    "nextCursor": "opaque-cursor"
  }
}
```

The cursor must be opaque to clients.

Use deterministic sorting, with a unique tie-breaker such as record ID, to avoid missing or duplicated records across pages.

## 2.8 Standard response format

Successful response:

```json
{
  "success": true,
  "data": {}
}
```

Collection response:

```json
{
  "success": true,
  "data": [],
  "pagination": {
    "limit": 20,
    "hasMore": false,
    "nextCursor": null
  }
}
```

Error response:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The supplied information is invalid.",
    "details": [
      {
        "field": "amount",
        "message": "Amount must be greater than zero."
      }
    ],
    "requestId": "request-uuid"
  }
}
```

The API should return consistent error structures across all modules.

# 3. HTTP Status Codes

| Code | Meaning | Usage |
|---|---|---|
| 200 | OK | Successful retrieval or update |
| 201 | Created | Resource created |
| 202 | Accepted | Asynchronous processing accepted |
| 204 | No Content | Successful operation without response body |
| 400 | Bad Request | Invalid request |
| 401 | Unauthorized | Missing or invalid authentication |
| 403 | Forbidden | Insufficient permissions |
| 404 | Not Found | Resource unavailable or not owned |
| 409 | Conflict | Duplicate or conflicting operation |
| 412 | Precondition Failed | Version mismatch |
| 422 | Unprocessable Entity | Valid syntax but invalid business operation |
| 429 | Too Many Requests | Rate limit exceeded |
| 500 | Internal Server Error | Unexpected server error |
| 503 | Service Unavailable | Temporary service outage |

For privacy, resources belonging to another user should generally return 404 rather than revealing their existence.

# 4. API Module Overview

| Module | Base endpoint | Responsibility |
|---|---|---|
| Authentication | `/auth` | Authenticated identity |
| Users | `/users` | Profile management |
| Preferences | `/preferences` | Financial settings |
| Accounts | `/accounts` | Financial accounts |
| Categories | `/categories` | Transaction classification |
| Transactions | `/transactions` | Financial records |
| Income | `/income` | Income sources |
| Expected income | `/expected-income` | Future income |
| Commitments | `/commitments` | Financial obligations |
| Scheduled events | `/scheduled-events` | Individual upcoming events |
| Savings | `/savings-goals` | Savings planning |
| Debts | `/debts` | Borrowed and lent money |
| Overview | `/financial-overview` | Financial position |
| Forecasting | `/cash-flow` | Cash-flow projections |
| Scenarios | `/scenarios` | Financial time travel |
| Affordability | `/affordability` | Purchase assessment |
| Resilience | `/resilience` | Financial preparedness |
| AI Coach | `/ai-coach` | Conversational financial assistance |
| Notifications | `/notifications` | Alerts |
| Synchronization | `/sync` | Offline synchronization |

# 5. Authentication and User Profile

Authentication is handled by Supabase Auth.

NestJS does not implement password authentication itself.

## 5.1 Get current user

```http
GET /api/v1/auth/me
```

Authentication: Required.

Response:

```json
{
  "success": true,
  "data": {
    "id": "user-uuid",
    "email": "user@example.com",
    "fullName": "Example User"
  }
}
```

## 5.2 Get user profile

```http
GET /api/v1/users/me
```

Response:

```json
{
  "success": true,
  "data": {
    "id": "user-uuid",
    "email": "user@example.com",
    "fullName": "Example User",
    "avatarUrl": null,
    "createdAt": "2026-12-19T10:00:00Z"
  }
}
```

## 5.3 Update profile

```http
PATCH /api/v1/users/me
```

Request:

```json
{
  "fullName": "Ivan Ametewee",
  "avatarUrl": null
}
```

Editable fields should be explicitly allowlisted.

## 5.4 Get preferences

```http
GET /api/v1/preferences
```

Response:

```json
{
  "success": true,
  "data": {
    "defaultCurrency": "GHS",
    "timezone": "Africa/Accra",
    "safetyBuffer": "50000",
    "weekStartsOn": 1
  }
}
```

## 5.5 Update preferences

```http
PATCH /api/v1/preferences
```

Request:

```json
{
  "defaultCurrency": "GHS",
  "timezone": "Africa/Accra",
  "safetyBuffer": "50000",
  "weekStartsOn": 1
}
```

Validation:

- Currency must be supported.
- Timezone must be a valid IANA timezone.
- Safety buffer must be non-negative.
- Week start must be valid.

# 6. Financial Accounts

Base path:

```text
/api/v1/accounts
```

## 6.1 Create account

```http
POST /api/v1/accounts
```

Request:

```json
{
  "name": "MTN Mobile Money",
  "accountType": "MOBILE_MONEY",
  "currency": "GHS",
  "openingBalance": "250000"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "id": "account-uuid",
    "name": "MTN Mobile Money",
    "accountType": "MOBILE_MONEY",
    "currency": "GHS",
    "openingBalance": "250000",
    "isActive": true
  }
}
```

Opening balances must be initialized through a balanced accounting operation, not by inserting an arbitrary balance into the account table.

## 6.2 List accounts

```http
GET /api/v1/accounts
```

Optional query parameters:

```text
active=true
accountType=BANK
currency=GHS
```

Response:

```json
{
  "success": true,
  "data": [
    {
      "id": "account-uuid",
      "name": "MTN Mobile Money",
      "accountType": "MOBILE_MONEY",
      "currency": "GHS",
      "balance": "250000",
      "isActive": true
    }
  ]
}
```

Balances must be derived from the accounting engine.

## 6.3 Get account details

```http
GET /api/v1/accounts/:accountId
```

Returns account details and current calculated balance.

## 6.4 Update account

```http
PATCH /api/v1/accounts/:accountId
```

Request:

```json
{
  "name": "Main Mobile Money",
  "isActive": true
}
```

Account currency should not be changed after financial activity exists.

## 6.5 Archive account

```http
DELETE /api/v1/accounts/:accountId
```

Only accounts without prohibited outstanding activity can be archived.

The endpoint must never delete historical journal records.

# 7. Transaction Categories

Base path:

```text
/api/v1/categories
```

## 7.1 List categories

```http
GET /api/v1/categories?type=EXPENSE
```

Response:

```json
{
  "success": true,
  "data": [
    {
      "id": "category-uuid",
      "name": "Transport",
      "type": "EXPENSE",
      "icon": "car",
      "isDefault": true
    },
    {
      "id": "category-uuid-2",
      "name": "Food",
      "type": "EXPENSE",
      "icon": "utensils",
      "isDefault": true
    }
  ]
}
```

## 7.2 Create category

```http
POST /api/v1/categories
```

Request:

```json
{
  "name": "Entertainment",
  "type": "EXPENSE",
  "icon": "ticket"
}
```

## 7.3 Update category

```http
PATCH /api/v1/categories/:categoryId
```

## 7.4 Archive category

```http
DELETE /api/v1/categories/:categoryId
```

Categories already referenced by transactions should be archived rather than deleted.

# 8. Transactions

Base path:

```text
/api/v1/transactions
```

Transactions are the application-facing representation of actual financial activity.

The accounting engine is responsible for posting their corresponding journal entries.

## 8.1 Create transaction

```http
POST /api/v1/transactions
Idempotency-Key: <uuid>
```

Request:

```json
{
  "accountId": "account-uuid",
  "categoryId": "category-uuid",
  "type": "EXPENSE",
  "amount": "15000",
  "currency": "GHS",
  "description": "Transport",
  "transactionDate": "2026-12-19T10:30:00Z",
  "source": "MANUAL"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "id": "transaction-uuid",
    "accountId": "account-uuid",
    "type": "EXPENSE",
    "amount": "15000",
    "currency": "GHS",
    "description": "Transport",
    "status": "POSTED",
    "transactionDate": "2026-12-19T10:30:00Z",
    "createdAt": "2026-12-19T10:31:00Z"
  }
}
```

Business rules:

1. Amount must be positive.
2. Account must belong to the authenticated user.
3. Account must be active.
4. Currency must match the account currency.
5. Category must belong to the user and be compatible with the transaction type.
6. Journal entry must balance.
7. Transaction and journal entry must be committed atomically.
8. Duplicate idempotency keys must not create additional transactions.

## 8.2 List transactions

```http
GET /api/v1/transactions
```

Query parameters:

```text
limit=20
cursor=<cursor>
type=EXPENSE
accountId=<uuid>
categoryId=<uuid>
startDate=2026-12-01
endDate=2026-12-31
```

Response:

```json
{
  "success": true,
  "data": [
    {
      "id": "transaction-uuid",
      "type": "EXPENSE",
      "amount": "15000",
      "currency": "GHS",
      "description": "Transport",
      "transactionDate": "2026-12-19T10:30:00Z"
    }
  ],
  "pagination": {
    "limit": 20,
    "hasMore": false,
    "nextCursor": null
  }
}
```

## 8.3 Get transaction details

```http
GET /api/v1/transactions/:transactionId
```

Returns the transaction and its accounting status.

## 8.4 Update draft transaction

```http
PATCH /api/v1/transactions/:transactionId
```

Only draft or otherwise explicitly editable records may be updated.

Posted transactions must use a correction or reversal workflow.

## 8.5 Reverse transaction

```http
POST /api/v1/transactions/:transactionId/reverse
```

Request:

```json
{
  "reason": "Incorrect amount recorded"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "originalTransactionId": "transaction-uuid",
    "reversalTransactionId": "reversal-uuid",
    "status": "REVERSED"
  }
}
```

The reversal must generate a new balanced journal entry that reverses the original posting.

## 8.6 Transfer funds

```http
POST /api/v1/transactions/transfers
Idempotency-Key: <uuid>
```

Request:

```json
{
  "sourceAccountId": "source-account-uuid",
  "destinationAccountId": "destination-account-uuid",
  "amount": "50000",
  "currency": "GHS",
  "description": "Transfer to bank",
  "transactionDate": "2026-12-19T10:30:00Z"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "transferGroupId": "transfer-uuid",
    "amount": "50000",
    "currency": "GHS",
    "status": "POSTED"
  }
}
```

For the initial MVP:

- Both accounts must belong to the user.
- Both accounts must have the same currency.
- Both sides must be posted atomically.
- A transfer must not be classified as income or expense.

# 9. Income Management

Base path:

```text
/api/v1/income
```

## 9.1 Create income source

```http
POST /api/v1/income
```

Request:

```json
{
  "name": "Full-time Employment",
  "frequency": "MONTHLY",
  "expectedAmount": "500000",
  "currency": "GHS"
}
```

## 9.2 List income sources

```http
GET /api/v1/income
```

## 9.3 Get income source

```http
GET /api/v1/income/:incomeSourceId
```

## 9.4 Update income source

```http
PATCH /api/v1/income/:incomeSourceId
```

## 9.5 Archive income source

```http
DELETE /api/v1/income/:incomeSourceId
```

Archiving an income source must not delete historical transactions.

# 10. Expected Income

Base path:

```text
/api/v1/expected-income
```

Expected income represents anticipated payments that have not yet been received.

## 10.1 Create expected income

```http
POST /api/v1/expected-income
```

Request:

```json
{
  "incomeSourceId": "income-source-uuid",
  "amount": "500000",
  "currency": "GHS",
  "expectedDate": "2027-01-25",
  "confidence": "HIGH",
  "notes": "Expected monthly salary"
}
```

## 10.2 List expected income

```http
GET /api/v1/expected-income
```

Query parameters:

```text
status=EXPECTED
open=true        # only EXPECTED, CONFIRMED or DELAYED
startDate=2026-12-01
endDate=2027-01-31
```

## 10.3 Update expected income

```http
PATCH /api/v1/expected-income/:expectedIncomeId
```

## 10.4 Mark income as received

```http
POST /api/v1/expected-income/:expectedIncomeId/receive
Idempotency-Key: <uuid>
```

Request:

```json
{
  "accountId": "account-uuid",
  "receivedAmount": "500000",
  "receivedDate": "2027-01-25T09:00:00Z"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "expectedIncomeId": "expected-income-uuid",
    "transactionId": "transaction-uuid",
    "status": "RECEIVED",
    "receivedAmount": "500000"
  }
}
```

This operation must create the actual income transaction and its journal entry.

If the amount received differs from the expected amount, preserve both values.

# 11. Financial Commitments

Base path:

```text
/api/v1/commitments
```

## 11.1 Create commitment

```http
POST /api/v1/commitments
```

Request:

```json
{
  "name": "Monthly Rent",
  "description": "Apartment rent",
  "amount": "120000",
  "currency": "GHS",
  "frequency": "MONTHLY",
  "priority": "CRITICAL",
  "isMandatory": true,
  "nextDueDate": "2027-01-01"
}
```

## 11.2 List commitments

```http
GET /api/v1/commitments
```

Query parameters:

```text
status=ACTIVE
priority=CRITICAL
startDate=2026-12-01
endDate=2027-03-31
```

## 11.3 Get commitment details

```http
GET /api/v1/commitments/:commitmentId
```

## 11.4 Update commitment

```http
PATCH /api/v1/commitments/:commitmentId
```

## 11.5 Pause commitment

```http
POST /api/v1/commitments/:commitmentId/pause
```

## 11.6 Resume commitment

```http
POST /api/v1/commitments/:commitmentId/resume
```

## 11.7 Complete or cancel commitment

```http
POST /api/v1/commitments/:commitmentId/complete
```

```http
POST /api/v1/commitments/:commitmentId/cancel
```

Changing a commitment must not silently change previously generated or paid occurrences.

# 12. Scheduled Financial Events

Base path:

```text
/api/v1/scheduled-events
```

These represent individual occurrences of upcoming financial obligations.

## 12.1 List scheduled events

```http
GET /api/v1/scheduled-events
```

Query parameters:

```text
startDate=2026-12-01
endDate=2027-01-31
status=EXPECTED
open=true        # only EXPECTED, CONFIRMED, DELAYED or OVERDUE
```

## 12.2 Get event details

```http
GET /api/v1/scheduled-events/:eventId
```

## 12.3 Mark event as paid

```http
POST /api/v1/scheduled-events/:eventId/pay
Idempotency-Key: <uuid>
```

Request:

```json
{
  "accountId": "account-uuid",
  "amount": "120000",
  "paidAt": "2027-01-01T09:00:00Z"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "eventId": "event-uuid",
    "transactionId": "transaction-uuid",
    "status": "PAID"
  }
}
```

The operation must create the actual expense transaction and reconcile the scheduled event.

# 13. Savings Goals

Base path:

```text
/api/v1/savings-goals
```

## 13.1 Create savings goal

```http
POST /api/v1/savings-goals
```

Request:

```json
{
  "name": "Emergency Fund",
  "targetAmount": "2000000",
  "currency": "GHS",
  "targetDate": "2027-12-31"
}
```

## 13.2 List savings goals

```http
GET /api/v1/savings-goals
```

## 13.3 Get savings goal

```http
GET /api/v1/savings-goals/:goalId
```

## 13.4 Update savings goal

```http
PATCH /api/v1/savings-goals/:goalId
```

## 13.5 Record savings contribution

```http
POST /api/v1/savings-goals/:goalId/contributions
Idempotency-Key: <uuid>
```

Request:

```json
{
  "amount": "20000",
  "currency": "GHS",
  "sourceAccountId": "account-uuid",
  "destinationAccountId": "savings-account-uuid",
  "contributedAt": "2026-12-19T10:00:00Z"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "contributionId": "contribution-uuid",
    "amount": "20000",
    "currency": "GHS",
    "status": "RECORDED"
  }
}
```

When savings are transferred between the user's accounts, record a transfer rather than an expense.

# 14. Debt Management

Base path:

```text
/api/v1/debts
```

## 14.1 Create debt

```http
POST /api/v1/debts
```

Request:

```json
{
  "name": "Personal Loan",
  "type": "MONEY_OWED",
  "principalAmount": "200000",
  "currency": "GHS",
  "dueDate": "2027-06-30"
}
```

## 14.2 List debts

```http
GET /api/v1/debts
```

Optional:

```text
type=MONEY_OWED
status=ACTIVE
```

## 14.3 Get debt details

```http
GET /api/v1/debts/:debtId
```

## 14.4 Update debt

```http
PATCH /api/v1/debts/:debtId
```

## 14.5 Record debt payment

```http
POST /api/v1/debts/:debtId/payments
Idempotency-Key: <uuid>
```

Request:

```json
{
  "amount": "50000",
  "currency": "GHS",
  "accountId": "account-uuid",
  "paymentDate": "2027-01-15T10:00:00Z"
}
```

The accounting treatment must depend on debt type.

Paying a loan liability is not equivalent to recording an ordinary expense for the entire principal repayment. Interest, fees, and principal must be treated separately when applicable.

For money lent to someone, repayment represents recovery of an asset rather than new income for the principal portion.

# 15. Financial Overview

Base path:

```text
/api/v1/financial-overview
```

## 15.1 Get complete financial overview

```http
GET /api/v1/financial-overview
```

Response:

```json
{
  "success": true,
  "data": {
    "currency": "GHS",
    "totalLiquidAssets": "250000",
    "totalSavings": "50000",
    "totalLiabilities": "100000",
    "netWorth": "150000",
    "upcomingObligations": "80000",
    "availableFunds": "120000",
    "safetyBuffer": "30000",
    "incomeThisMonth": "500000",
    "expensesThisMonth": "350000",
    "asOf": "2026-12-19T12:00:00Z",
    "dataFreshness": "CURRENT"
  }
}
```

The response should clearly distinguish actual balances, planned commitments, and estimates.

The meaning of `availableFunds` must be defined by the financial overview domain service. It should account for dated obligations and avoid double-counting savings or liabilities.

## 15.2 Get financial summary

```http
GET /api/v1/financial-overview/summary
```

Query:

```text
period=MONTH
```

Supported periods:

```text
WEEK
MONTH
QUARTER
YEAR
```

## 15.3 Get income and expense breakdown

```http
GET /api/v1/financial-overview/breakdown
```

Query:

```text
startDate=2026-12-01
endDate=2026-12-31
type=EXPENSE
```

Response:

```json
{
  "success": true,
  "data": {
    "currency": "GHS",
    "total": "350000",
    "categories": [
      {
        "categoryId": "category-uuid",
        "name": "Transport",
        "amount": "50000",
        "percentage": 14.29
      },
      {
        "categoryId": "category-uuid-2",
        "name": "Food",
        "amount": "100000",
        "percentage": 28.57
      }
    ]
  }
}
```

Percentages are presentation values. Monetary calculations must remain exact.

# 16. Cash-Flow Forecasting

Base path:

```text
/api/v1/cash-flow
```

## 16.1 Generate forecast

```http
POST /api/v1/cash-flow/forecast
```

Request:

```json
{
  "horizonDays": 30,
  "currency": "GHS",
  "granularity": "DAILY",
  "includeExpectedIncome": true,
  "includePlannedExpenses": true
}
```

Response:

```json
{
  "success": true,
  "data": {
    "forecastId": "forecast-uuid",
    "snapshotId": "snapshot-uuid",
    "status": "COMPLETED",
    "currency": "GHS",
    "horizonDays": 30,
    "startingBalance": "250000",
    "lowestProjectedBalance": "45000",
    "shortfallRisk": true,
    "riskDate": "2027-01-05",
    "points": [
      {
        "date": "2026-12-20",
        "projectedBalance": "220000",
        "projectedInflow": "0",
        "projectedOutflow": "30000"
      },
      {
        "date": "2026-12-21",
        "projectedBalance": "200000",
        "projectedInflow": "0",
        "projectedOutflow": "20000"
      }
    ],
    "calculatedAt": "2026-12-19T12:00:00Z"
  }
}
```

`riskDate` must only be populated when the defined shortfall condition occurs.

The calculation must distinguish actual cash balances from expected future cash flows.

## 16.2 Get latest forecast

```http
GET /api/v1/cash-flow/forecast/latest
```

Optional:

```text
horizonDays=30
```

## 16.3 Get forecast by ID

```http
GET /api/v1/cash-flow/forecast/:forecastId
```

## 16.4 Get forecast history

```http
GET /api/v1/cash-flow/forecast/history?limit=20
```

## 16.5 Get spending allowance

```http
GET /api/v1/cash-flow/allowance
```

Query:

```text
period=DAILY
```

Supported:

```text
DAILY
WEEKLY
```

Response:

```json
{
  "success": true,
  "data": {
    "currency": "GHS",
    "recommendedAmount": "3000",
    "period": "DAILY",
    "validUntil": "2027-01-01",
    "nextCriticalDate": "2027-01-01",
    "safetyBuffer": "20000",
    "calculationStatus": "VALID"
  }
}
```

The allowance is a calculated planning guideline, not a guarantee that the user can spend that amount without consequence.

# 17. Financial Time Travel — Scenarios

Base path:

```text
/api/v1/scenarios
```

## 17.1 Simulate a scenario

```http
POST /api/v1/scenarios/simulate
```

Request:

```json
{
  "name": "Buy a new phone",
  "events": [
    {
      "type": "ONE_TIME_EXPENSE",
      "amount": "80000",
      "currency": "GHS",
      "eventDate": "2026-12-20"
    }
  ],
  "horizonDays": 30
}
```

Response:

```json
{
  "success": true,
  "data": {
    "scenarioId": "scenario-uuid",
    "snapshotId": "snapshot-uuid",
    "currency": "GHS",
    "baselineMinimumBalance": "120000",
    "scenarioMinimumBalance": "40000",
    "difference": "-80000",
    "safetyBufferBreached": true,
    "baselineRiskDate": null,
    "scenarioRiskDate": "2027-01-05",
    "affectedCommitments": [],
    "assumptions": [
      "The purchase is paid immediately.",
      "Existing expected income remains unchanged."
    ],
    "calculatedAt": "2026-12-19T12:00:00Z"
  }
}
```

This is a hypothetical operation.

It must not modify actual accounts, transactions, or journal entries.

## 17.2 Supported scenario events

### One-time purchase

```json
{
  "type": "ONE_TIME_EXPENSE",
  "amount": "80000",
  "currency": "GHS",
  "eventDate": "2026-12-20"
}
```

### Delayed income

```json
{
  "type": "INCOME_DELAY",
  "eventDate": "2026-12-25",
  "delayDays": 5
}
```

The event must identify the expected income record being delayed. Do not apply a delay to an arbitrary payment without an identifiable source.

### Additional income

```json
{
  "type": "ONE_TIME_INCOME",
  "amount": "100000",
  "currency": "GHS",
  "eventDate": "2026-12-28"
}
```

### Recurring expense adjustment

```json
{
  "type": "RECURRING_EXPENSE_CHANGE",
  "parameters": {
    "commitmentId": "commitment-uuid",
    "newAmount": "150000",
    "effectiveDate": "2027-01-01"
  }
}
```

### Savings adjustment

```json
{
  "type": "SAVINGS_ADJUSTMENT",
  "amount": "20000",
  "currency": "GHS",
  "parameters": {
    "frequency": "MONTHLY"
  }
}
```

## 17.3 Save scenario

```http
POST /api/v1/scenarios
```

Request:

```json
{
  "name": "Phone purchase in January",
  "snapshotId": "snapshot-uuid",
  "events": [
    {
      "type": "ONE_TIME_EXPENSE",
      "amount": "80000",
      "currency": "GHS",
      "eventDate": "2027-01-05"
    }
  ]
}
```

## 17.4 List saved scenarios

```http
GET /api/v1/scenarios
```

## 17.5 Get scenario

```http
GET /api/v1/scenarios/:scenarioId
```

## 17.6 Recalculate scenario

```http
POST /api/v1/scenarios/:scenarioId/recalculate
```

Recalculation should use a newly generated snapshot when requested.

The previous result must remain traceable.

## 17.7 Compare scenarios

```http
POST /api/v1/scenarios/compare
```

Request:

```json
{
  "scenarioIds": [
    "scenario-uuid-1",
    "scenario-uuid-2"
  ]
}
```

Response:

```json
{
  "success": true,
  "data": {
    "currency": "GHS",
    "comparisons": [
      {
        "scenarioId": "scenario-uuid-1",
        "minimumBalance": "40000",
        "safetyBufferBreached": true
      },
      {
        "scenarioId": "scenario-uuid-2",
        "minimumBalance": "90000",
        "safetyBufferBreached": false
      }
    ]
  }
}
```

Only compare scenarios using compatible baseline snapshots and forecast horizons. Otherwise, return a validation error or explicitly identify the differing assumptions.

## 17.8 Delete saved scenario

```http
DELETE /api/v1/scenarios/:scenarioId
```

Deleting a saved scenario must not affect actual financial records.

# 18. Affordability Assessment

Base path:

```text
/api/v1/affordability
```

## 18.1 Assess purchase

```http
POST /api/v1/affordability/assess
```

Request:

```json
{
  "purchaseAmount": "80000",
  "currency": "GHS",
  "purchaseDate": "2026-12-20",
  "description": "New smartphone",
  "horizonDays": 30
}
```

Response:

```json
{
  "success": true,
  "data": {
    "assessmentId": "assessment-uuid",
    "status": "POSSIBLE_WITH_CAUTION",
    "currency": "GHS",
    "purchaseAmount": "80000",
    "projectedPostPurchaseBalance": "170000",
    "lowestProjectedBalance": "45000",
    "safetyBuffer": "30000",
    "safetyBufferBreached": false,
    "nextCriticalObligation": {
      "name": "Monthly Rent",
      "amount": "100000",
      "dueDate": "2027-01-01"
    },
    "explanations": [
      "The purchase leaves less money available before your next expected income."
    ],
    "calculatedAt": "2026-12-19T12:00:00Z"
  }
}
```

The status must come from deterministic business rules.

## 18.2 Get assessment history

```http
GET /api/v1/affordability/history
```

## 18.3 Get assessment details

```http
GET /api/v1/affordability/:assessmentId
```

## 18.4 Affordability statuses

| Status | Meaning |
|---|---|
| `COMFORTABLE` | Purchase preserves required obligations and safety buffer |
| `POSSIBLE_WITH_CAUTION` | Purchase may be manageable but reduces financial flexibility |
| `NOT_RECOMMENDED` | Purchase creates an unacceptable projected financial risk |
| `INSUFFICIENT_INFORMATION` | Available data is insufficient for a reliable assessment |

The engine must define and test the thresholds behind each status.

The AI model must not independently assign these statuses.

# 19. Financial Resilience

Base path:

```text
/api/v1/resilience
```

## 19.1 Get resilience assessment

```http
GET /api/v1/resilience
```

Response:

```json
{
  "success": true,
  "data": {
    "currency": "GHS",
    "indicators": {
      "emergencyFundCoverageMonths": 1.5,
      "upcomingObligationCoverage": "COVERED",
      "incomeReliability": "MODERATE",
      "debtPressure": "LOW",
      "cashFlowStability": "NEEDS_ATTENTION"
    },
    "recommendations": [
      {
        "indicator": "emergencyFundCoverageMonths",
        "message": "Building additional emergency savings could improve your financial preparedness."
      }
    ],
    "calculatedAt": "2026-12-19T12:00:00Z"
  }
}
```

Indicators must be calculated from actual records and clearly documented metrics.

## 19.2 Get resilience history

```http
GET /api/v1/resilience/history
```

# 20. AI Financial Coach

Base path:

```text
/api/v1/ai-coach
```

The AI coach provides natural-language access to the application's financial intelligence services.

The AI must not perform authoritative financial calculations.

## 20.1 Send message

```http
POST /api/v1/ai-coach/chat
```

Request:

```json
{
  "conversationId": null,
  "message": "Can I afford to buy a phone for GH₵800 this month?"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "conversationId": "conversation-uuid",
    "messageId": "message-uuid",
    "intent": "AFFORDABILITY_CHECK",
    "response": {
      "text": "Based on your recorded commitments, the phone purchase is possible with caution. It reduces your available financial buffer before your next expected income.",
      "type": "FINANCIAL_EXPLANATION"
    },
    "financialResult": {
      "assessmentId": "assessment-uuid",
      "status": "POSSIBLE_WITH_CAUTION",
      "purchaseAmount": "80000",
      "currency": "GHS"
    },
    "requiresMoreInformation": false,
    "createdAt": "2026-12-19T12:00:00Z"
  }
}
```

The `financialResult` must originate from the affordability engine, not from the model's generated text.

## 20.2 Supported intents

Initial intents:

```text
GENERAL_FINANCIAL_QUESTION
FINANCIAL_OVERVIEW
EXPENSE_ANALYSIS
INCOME_ANALYSIS
CASH_FLOW_QUESTION
AFFORDABILITY_CHECK
SCENARIO_SIMULATION
SAVINGS_PROJECTION
UPCOMING_BILLS
DEBT_ANALYSIS
UNKNOWN
```

## 20.3 AI clarification response

If required information is missing:

```json
{
  "success": true,
  "data": {
    "conversationId": "conversation-uuid",
    "intent": "AFFORDABILITY_CHECK",
    "response": {
      "text": "What is the expected price of the apartment?",
      "type": "CLARIFICATION"
    },
    "requiresMoreInformation": true,
    "missingInformation": [
      "purchaseAmount"
    ]
  }
}
```

## 20.4 List conversations

```http
GET /api/v1/ai-coach/conversations
```

## 20.5 Get conversation messages

```http
GET /api/v1/ai-coach/conversations/:conversationId/messages
```

## 20.6 Delete conversation

```http
DELETE /api/v1/ai-coach/conversations/:conversationId
```

Conversation deletion must follow the application's retention and privacy policies.

## 20.7 AI processing rules

The backend AI orchestrator must:

1. Validate the user's message.
2. Classify the intent.
3. Extract structured parameters.
4. Validate extracted values.
5. Identify the required financial service.
6. Retrieve the minimum necessary financial context.
7. Execute deterministic calculations.
8. Pass structured results to the AI model.
9. Validate the model's response.
10. Return the explanation and supporting result.

AI output must never be treated as an accounting instruction.

## 20.8 AI response validation

Every AI response must be checked for:

- Valid structure.
- Supported intent.
- Valid monetary values.
- Consistency with deterministic results.
- Unsupported financial claims.
- Unnecessary disclosure of sensitive data.

The system must not present an unverified model-generated number as a calculated financial result.

# 21. Notifications

Base path:

```text
/api/v1/notifications
```

## 21.1 List notifications

```http
GET /api/v1/notifications
```

Query:

```text
status=PENDING
limit=20
cursor=<cursor>
```

## 21.2 Get notification

```http
GET /api/v1/notifications/:notificationId
```

## 21.3 Mark as read

```http
POST /api/v1/notifications/:notificationId/read
```

## 21.4 Dismiss notification

```http
POST /api/v1/notifications/:notificationId/dismiss
```

## 21.5 Get notification preferences

```http
GET /api/v1/notifications/preferences
```

## 21.6 Update notification preferences

```http
PATCH /api/v1/notifications/preferences
```

Request:

```json
{
  "billsEnabled": true,
  "shortfallEnabled": true,
  "incomeEnabled": true,
  "savingsEnabled": false,
  "quietHoursEnabled": true,
  "quietHoursStart": "22:00",
  "quietHoursEnd": "07:00"
}
```

All quiet-hour calculations must use the user's configured timezone.

## 21.7 Register notification device

```http
POST /api/v1/notifications/devices
```

Request:

```json
{
  "deviceToken": "fcm-device-token",
  "platform": "ANDROID"
}
```

The device token must be stored securely and associated with the authenticated user.

# 22. Offline Synchronization

Base path:

```text
/api/v1/sync
```

The synchronization API is responsible for reconciling local changes with server records.

The client should maintain a durable operation queue in SQLite.

## 22.1 Upload pending operations

```http
POST /api/v1/sync/push
```

Request:

```json
{
  "deviceId": "device-uuid",
  "operations": [
    {
      "operationId": "operation-uuid",
      "type": "CREATE_TRANSACTION",
      "entityId": "transaction-uuid",
      "idempotencyKey": "operation-uuid",
      "payload": {
        "accountId": "account-uuid",
        "type": "EXPENSE",
        "amount": "15000",
        "currency": "GHS",
        "description": "Transport",
        "transactionDate": "2026-12-19T10:30:00Z"
      }
    }
  ]
}
```

Response:

```json
{
  "success": true,
  "data": {
    "results": [
      {
        "operationId": "operation-uuid",
        "status": "SYNCED",
        "serverEntityId": "transaction-uuid",
        "serverVersion": 1
      }
    ],
    "summary": {
      "received": 1,
      "synced": 1,
      "failed": 0,
      "conflicts": 0
    }
  }
}
```

The server must process operations independently so one invalid operation does not necessarily prevent valid operations from synchronizing.

The response must identify every operation's outcome.

Supported operation types: `CREATE_TRANSACTION` (payload as in §8.1). `idempotencyKey` defaults to `operationId`, so retrying a push applies each operation once and returns the same `serverEntityId`. At most 100 operations per push; the response is always 200 when the request itself is valid.

Each result's `status` is one of:

| Status | Meaning | Client action |
|---|---|---|
| `SYNCED` | Applied (or already applied) | Remove from the queue |
| `CONFLICT` | The server's records no longer match what the device knew (account archived or missing, category missing, operation id reused with different details); `error` says which | Ask the user |
| `FAILED` | The operation itself is invalid; `error.details` lists fields | Ask the user; retrying won't help |
| `RETRY` | Couldn't be processed now | Keep and send again later |

`summary` also counts `retry`.

## 22.2 Download server changes

```http
GET /api/v1/sync/pull
```

Query:

```text
deviceId=<device-uuid>
cursor=<opaque-cursor>
limit=100
```

Response:

```json
{
  "success": true,
  "data": {
    "changes": [
      {
        "entityType": "TRANSACTION",
        "entityId": "transaction-uuid",
        "version": 2,
        "operation": "UPSERT",
        "data": {}
      }
    ],
    "nextCursor": "opaque-cursor",
    "hasMore": false
  }
}
```

The server must provide a stable change cursor and deterministic ordering.

## 22.3 Get synchronization status

```http
GET /api/v1/sync/status?deviceId=<device-uuid>
```

Response:

```json
{
  "success": true,
  "data": {
    "lastSyncAt": "2026-12-19T12:00:00Z",
    "pendingOperations": 2,
    "failedOperations": 0,
    "conflicts": 0
  }
}
```

## 22.4 Synchronization rules

- Every operation must have a stable unique ID.
- The server must support idempotent retries.
- The server must validate user ownership.
- Conflicts must be reported explicitly.
- Posted financial records must not be overwritten.
- The client must not assume success before server acknowledgement.
- Sync cursors must not be generated from client timestamps alone.

For posted transactions, corrections should use the reversal workflow rather than editing historical financial facts.

# 23. Dashboard API

The dashboard should not require the Flutter application to make numerous independent requests for every screen component.

Provide a dashboard aggregation endpoint.

```http
GET /api/v1/dashboard
```

Response:

```json
{
  "success": true,
  "data": {
    "financialOverview": {
      "currency": "GHS",
      "availableFunds": "120000",
      "totalLiquidAssets": "250000",
      "monthlyIncome": "500000",
      "monthlyExpenses": "350000"
    },
    "forecastSummary": {
      "lowestProjectedBalance": "45000",
      "shortfallRisk": true,
      "riskDate": "2027-01-05"
    },
    "upcomingCommitments": [
      {
        "id": "commitment-uuid",
        "name": "Monthly Rent",
        "amount": "100000",
        "currency": "GHS",
        "dueDate": "2027-01-01"
      }
    ],
    "recentTransactions": [],
    "alerts": []
  }
}
```

This endpoint should aggregate existing domain services rather than implement separate financial calculations.

The dashboard should also expose data freshness so the frontend can distinguish current server data from cached results.

# 24. Health and Readiness

## 24.1 Liveness

```http
GET /health
```

Authentication: Public.

Response:

```json
{
  "status": "ok",
  "service": "spendsense-backend"
}
```

This endpoint checks whether the application process is running.

It must not depend on database connectivity.

## 24.2 Readiness

```http
GET /health/ready
```

Authentication: Public.

Response:

```json
{
  "status": "ok",
  "checks": {
    "database": "up",
    "redis": "up"
  }
}
```

Return HTTP 503 when a required dependency is unavailable.

Do not expose credentials, connection strings, or sensitive internal error information.

# 25. Error Codes

Use standardized error codes.

| Code | Meaning |
|---|---|
| `VALIDATION_ERROR` | Request validation failed |
| `UNAUTHORIZED` | Authentication required |
| `FORBIDDEN` | Insufficient permissions |
| `RESOURCE_NOT_FOUND` | Resource does not exist or is inaccessible |
| `DUPLICATE_OPERATION` | Duplicate idempotency operation |
| `IDEMPOTENCY_KEY_REUSED` | Same key used with a different payload |
| `INSUFFICIENT_BALANCE` | Account cannot support operation |
| `INVALID_CURRENCY` | Unsupported currency |
| `ACCOUNT_CURRENCY_MISMATCH` | Currency mismatch |
| `ACCOUNT_INACTIVE` | Account is inactive |
| `ACCOUNTING_VALIDATION_FAILED` | Journal entry failed validation |
| `TRANSACTION_ALREADY_POSTED` | Posted transaction cannot be edited |
| `TRANSACTION_ALREADY_REVERSED` | Transaction already reversed |
| `INVALID_REVERSAL` | Reversal is not permitted |
| `INVALID_FINANCIAL_STATE` | Operation violates financial rules |
| `FORECAST_UNAVAILABLE` | Forecast could not be generated |
| `INSUFFICIENT_FINANCIAL_DATA` | Insufficient data for assessment |
| `SCENARIO_VALIDATION_FAILED` | Invalid hypothetical event |
| `SCENARIO_BASELINE_MISMATCH` | Scenarios are not comparable |
| `AI_PROVIDER_UNAVAILABLE` | AI provider unavailable |
| `AI_RESPONSE_INVALID` | Model returned invalid output |
| `SYNC_CONFLICT` | Synchronization conflict |
| `SYNC_OPERATION_FAILED` | Sync operation failed |
| `RATE_LIMIT_EXCEEDED` | Too many requests |
| `INTERNAL_SERVER_ERROR` | Unexpected server error |

# 26. API Validation Rules

Validation must be implemented through NestJS DTOs and class-validator or an equivalent validation library.

Examples:

| Field | Rule |
|---|---|
| `amount` | Positive integer string |
| `currency` | Supported ISO 4217 currency code |
| `transactionDate` | Valid ISO 8601 timestamp |
| `expectedDate` | Valid date |
| `accountId` | Valid UUID |
| `description` | Maximum configured length |
| `horizonDays` | Integer within supported forecast range |
| `limit` | Integer between 1 and 100 |
| `confidence` | Valid enum |
| `frequency` | Valid enum |
| `message` | Non-empty, within configured character limit |
| `deviceId` | Valid UUID or defined device identifier format |

Use DTO validation for structural constraints and domain services for business rules.

Never rely on frontend validation alone.

# 27. API Security Requirements

## 27.1 Ownership validation

Every endpoint that accepts a resource ID must verify that the resource belongs to the authenticated user.

Examples:

- Account ownership.
- Transaction ownership.
- Commitment ownership.
- Scenario ownership.
- Conversation ownership.
- Notification ownership.

## 27.2 Rate limiting

Apply rate limits to:

- Authentication-related application endpoints.
- AI chat.
- Scenario simulations.
- Forecast generation.
- Synchronization.
- Resource creation.

AI endpoints should have user-level quotas to control external model costs.

## 27.3 AI request security

The backend must:

- Limit message length.
- Validate conversation ownership.
- Restrict available AI tools.
- Validate extracted monetary values.
- Prevent arbitrary tool execution.
- Minimize financial context sent to OpenRouter.
- Apply timeouts and retry policies.
- Avoid exposing internal prompts and secrets.

## 27.4 Financial operation security

For financial write operations:

- Require authentication.
- Validate account ownership.
- Use idempotency keys.
- Use database transactions.
- Enforce journal integrity.
- Record audit events.
- Return server-confirmed results.

# 28. API Module-to-Service Mapping

This table defines the primary backend service responsible for each API domain.

| API module | Primary application service | Domain dependency |
|---|---|---|
| `/auth` | AuthService | Supabase JWT verifier |
| `/users` | UsersService | User repository |
| `/preferences` | PreferencesService | User settings |
| `/accounts` | AccountsService | Accounting Engine |
| `/categories` | CategoriesService | Category repository |
| `/transactions` | TransactionsService | Accounting Engine |
| `/income` | IncomeService | Income domain |
| `/expected-income` | ExpectedIncomeService | Forecasting Engine |
| `/commitments` | CommitmentsService | Scheduled Events |
| `/scheduled-events` | ScheduledEventsService | Accounting Engine |
| `/savings-goals` | SavingsGoalsService | Accounting Engine |
| `/debts` | DebtsService | Accounting Engine |
| `/financial-overview` | FinancialOverviewService | Accounting Engine |
| `/cash-flow` | ForecastService | Forecasting Engine |
| `/scenarios` | ScenarioService | Scenario + Forecasting Engines |
| `/affordability` | AffordabilityService | Forecasting Engine |
| `/resilience` | ResilienceService | Financial Intelligence |
| `/ai-coach` | ChatOrchestratorService | AI + Financial Engines |
| `/notifications` | NotificationsService | BullMQ + FCM |
| `/sync` | SyncService | Repositories + Sync Engine |
| `/dashboard` | DashboardService | Financial Overview + Forecast |

Controllers should remain thin.

They should validate requests, call application services, and return standardized responses.

Business logic belongs in the appropriate application and domain services.

# 29. Background Processing and API Behavior

Not every operation should block the HTTP request.

| Operation | Execution |
|---|---|
| Create transaction | Synchronous |
| Reverse transaction | Synchronous |
| Transfer funds | Synchronous |
| Update commitment | Synchronous |
| Generate small forecast | Synchronous initially |
| Generate expensive forecast | Asynchronous if necessary |
| Evaluate notifications | Background |
| Send push notification | Background |
| Generate recurring events | Background |
| AI explanation | Synchronous for normal chat; asynchronous for longer tasks |
| Synchronize records | Synchronous acceptance with per-operation processing |
| Refresh resilience indicators | Background or on-demand |

For asynchronous operations, return:

```http
202 Accepted
```

Example:

```json
{
  "success": true,
  "data": {
    "jobId": "job-uuid",
    "status": "PENDING"
  }
}
```

Expose a corresponding job-status endpoint when the frontend needs to track completion.

# 30. Recommended NestJS API Structure

```text
src/
│
├── modules/
│   │
│   ├── auth/
│   │   ├── auth.module.ts
│   │   ├── auth.controller.ts
│   │   ├── auth.service.ts
│   │   └── supabase-jwt.strategy.ts
│   │
│   ├── accounts/
│   ├── categories/
│   ├── transactions/
│   ├── income/
│   ├── expected-income/
│   ├── commitments/
│   ├── scheduled-events/
│   ├── savings/
│   ├── debts/
│   │
│   ├── accounting/
│   ├── financial-overview/
│   ├── cash-flow/
│   ├── forecasting/
│   ├── scenarios/
│   ├── affordability/
│   ├── resilience/
│   │
│   ├── ai-coach/
│   ├── notifications/
│   ├── synchronization/
│   ├── dashboard/
│   └── health/
│
├── common/
│   ├── decorators/
│   ├── guards/
│   ├── filters/
│   ├── interceptors/
│   ├── pipes/
│   └── dto/
│
└── infrastructure/
    ├── database/
    ├── redis/
    ├── queue/
    ├── ai/
    └── notifications/
```

Each module should expose its controller, application services, domain logic, and repositories through a clear internal boundary.

# 31. Swagger / OpenAPI Documentation

Use `@nestjs/swagger`.

Swagger should be available in development at:

```text
/api/docs
```

Recommended configuration:

- API title: SpendSense AI API.
- API version: 1.0.
- Bearer authentication.
- DTO request schemas.
- Response schemas.
- Error response schemas.
- Endpoint descriptions.
- Enum documentation.
- Example request and response bodies.

Every endpoint must have:

- Summary.
- Description.
- Authentication requirement.
- Request DTO.
- Response DTO.
- Possible HTTP status codes.
- Error documentation.

Do not expose public production Swagger documentation unless intentionally enabled.

# 32. Testing Requirements

Each endpoint must have tests for:

1. Successful operation.
2. Invalid input.
3. Missing authentication.
4. Unauthorized resource access.
5. Invalid business state.
6. Duplicate idempotency requests where applicable.
7. Database failure.
8. Relevant concurrency conditions.

Financial endpoints require additional tests.

Examples:

- Duplicate transaction creation does not double-post.
- Transfer operations affect both accounts atomically.
- Reversal restores the original accounting position.
- Expected income does not affect current balances.
- Paid commitments are excluded from outstanding obligations.
- Scenario simulations do not alter actual balances.
- Affordability results are calculated independently of AI output.
- Sync retries do not generate duplicate journal entries.

# 33. Implementation Priorities

Implement endpoints in the following order.

| Phase | API endpoints |
|---|---|
| 1. Foundation | Auth, users, preferences, health |
| 2. Accounting | Accounts, categories, transactions, transfers, reversals |
| 3. Income | Income sources, expected income |
| 4. Commitments | Commitments, scheduled events |
| 5. Personal finance | Savings goals, debts |
| 6. Overview | Financial overview, dashboard |
| 7. Forecasting | Forecast generation, history, allowance |
| 8. Decision intelligence | Scenarios, affordability, resilience |
| 9. AI | Chat, conversations, AI tool orchestration |
| 10. Offline support | Sync push, pull, status |
| 11. Engagement | Notifications and preferences |

The backend should not expose an endpoint until its corresponding business service and validation rules are implemented.

# 34. Definition of Done

The API implementation is ready for MVP release when:

- All MVP endpoints are implemented.
- Swagger accurately documents implemented contracts.
- Supabase JWT authentication works.
- User ownership checks are enforced.
- Standard response and error formats are consistent.
- Monetary amounts are serialized as strings.
- Pagination is implemented.
- Idempotency works for financial writes.
- Accounting operations are atomic.
- Forecast and scenario endpoints use deterministic calculations.
- AI explanations reference validated financial results.
- Synchronization supports retries and duplicate prevention.
- Unit, integration, and E2E tests pass.
- Rate limits and security controls are enabled.

---

# 35. Final Implementation Notes

This API specification defines the intended external contract, not permission to bypass domain boundaries.

The most important implementation rules are:

1. **Transactions go through the accounting engine.** Controllers must never write journal lines directly.
2. **Forecasts come from the forecasting engine.** AI models must never calculate authoritative projected balances.
3. **Scenarios remain hypothetical.** They must never post actual accounting entries.
4. **Affordability is deterministic.** The AI explains the assessment but does not determine its outcome.
5. **Expected income remains separate from actual income.** Only a received-income workflow creates the actual transaction.
6. **Offline synchronization is idempotent.** Retrying a request must not duplicate a financial operation.
7. **All financial data is user-scoped.** Every repository query must enforce ownership.
8. **Money uses integer minor units.** No floating-point arithmetic in financial domain logic.

**End of api-specification.md**

Important decisions before implementation
Decision	Recommended approach
Currency support	GHS for MVP, schema supports multiple currencies
Account balances	Derived from journal entries
Opening balances	Posted through opening-equity journal entries
Transaction corrections	Reversal and replacement
Expected income	Separate from actual transactions
Forecast engine	Deterministic, rule-based MVP
AI processing	Structured intent extraction and controlled tools
Offline synchronization	Stable UUIDs, idempotency, explicit conflict handling
Financial snapshots	Versioned and reproducible
One important schema refinement before implementation: the Prisma model examples are a domain blueprint. In particular, the accounting reversal relationships, user-scoped foreign keys, scheduled-event deduplication, and cross-row journal balancing require additional database constraints and migrations. The coding agent should implement and test these rather than assuming the model declarations alone enforce them.