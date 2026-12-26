# Transaction lifecycle and deletion policy

How a business transaction moves through its states, and what may be changed
or removed at each step. Tasks 2.3.x and 2.5.6–2.5.11.

## States

| Status | Meaning | Journal entry |
|---|---|---|
| `DRAFT` | Saved but not recorded. Has no effect on balances. | None, or a `DRAFT` entry |
| `POSTED` | Recorded. Balances include it. | `POSTED`, immutable |
| `REVERSED` | Was posted, then undone by a reversal transaction. | Original stays `POSTED`; a separate reversing entry offsets it |

Transactions created through the API (`POST /transactions`,
`POST /transactions/transfers`, opening balances) are posted at once,
atomically with their journal entry.

## Changing a recorded transaction

Posted records are never edited or deleted.

- **Undo:** `POST /transactions/:id/reverse` creates a new posted transaction
  whose journal entry swaps every debit and credit. The original is marked
  `REVERSED` and linked to its reversal (`reversedById`). Each transaction can
  be reversed once, and a reversal cannot itself be reversed.
- **Correct:** `POST /transactions/:id/correct` reverses the original and
  records the replacement in one database transaction. Both stay visible, so
  the history stays auditable. Transfers are corrected by reversing them and
  recording a new transfer.

## Deletion rules

| Record | `DELETE /transactions/:id` |
|---|---|
| `DRAFT` transaction | Deleted, together with its draft journal entry |
| `POSTED` or `REVERSED` transaction | `409 TRANSACTION_ALREADY_POSTED`: reverse it instead |
| Reversal transaction | `409`: reversals are posted records too |

## Database guarantees

Postgres enforces the same rules, so they hold even for code that bypasses
the API:

- Journal entries must be inserted as `DRAFT`. When an entry becomes
  `POSTED`, a deferred check requires at least two lines and that debits
  equal credits in each currency.
- Posted journal entries and their lines cannot be updated, deleted or added to.
- Posted or reversed transactions cannot be deleted.
- A transfer always has a destination account, which must differ from its
  source.

The only bypass is `SET LOCAL spendsense.allow_ledger_purge = 'on'`, set
explicitly inside a maintenance transaction (test cleanup and, later, account
erasure). Application code must never set it.
