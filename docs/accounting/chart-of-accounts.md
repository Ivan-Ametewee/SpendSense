# Default chart of accounts

Every user gets these system ledger accounts (`isSystem = true`) in their
default currency when their accounting records are initialised.
Source of truth: `apps/backend/src/modules/accounting/domain/chart-of-accounts.ts`.

| Code | Name | Type | Normal balance | Purpose |
|---|---|---|---|---|
| 1000 | Cash | Asset | Debit | Group for cash wallets |
| 1010 | Bank | Asset | Debit | Group for bank accounts |
| 1020 | Mobile Money | Asset | Debit | Group for MoMo wallets |
| 1030 | Savings | Asset | Debit | Group for savings accounts |
| 1090 | Other assets | Asset | Debit | Group for other money holders |
| 1100 | Money lent (receivables) | Asset | Debit | Money others owe the user |
| 2000 | Money owed (payables) | Liability | Credit | Money the user owes (loans) |
| 3000 | Opening balance equity | Equity | Credit | Balancing side of opening balances |
| 4000 | Income | Income | Credit | All income (detail via transaction categories) |
| 5000 | Expenses | Expense | Debit | All expenses (detail via transaction categories) |

## Financial accounts

Each real financial account (a cash wallet, a bank account, a MoMo wallet)
gets **its own asset ledger account**, linked by `financialAccountId`, with a
code under its group: the first Mobile Money wallet is `1020-001`, the
second `1020-002`. Journal lines post to these, so every financial account's
balance can be rebuilt from the journal alone. The group accounts
(1000–1090) never receive postings.

## Posting rules (summary)

| Operation | Debit | Credit |
|---|---|---|
| Income received | Financial account | 4000 Income |
| Expense paid | 5000 Expenses | Financial account |
| Transfer | Destination account | Source account |
| Opening balance (positive) | Financial account | 3000 Opening balance equity |
| Reversal | Original credits | Original debits |

Income and expenses use one ledger account each; the category on the
transaction gives the breakdown, so categories never fragment the ledger.
