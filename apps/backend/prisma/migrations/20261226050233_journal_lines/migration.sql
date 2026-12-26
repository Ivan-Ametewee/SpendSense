-- CreateTable
CREATE TABLE "journal_lines" (
    "id" UUID NOT NULL,
    "journal_entry_id" UUID NOT NULL,
    "ledger_account_id" UUID NOT NULL,
    "debit_amount" BIGINT NOT NULL DEFAULT 0,
    "credit_amount" BIGINT NOT NULL DEFAULT 0,
    "currency" VARCHAR(3) NOT NULL,

    CONSTRAINT "journal_lines_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "journal_lines_journal_entry_id_idx" ON "journal_lines"("journal_entry_id");

-- CreateIndex
CREATE INDEX "journal_lines_ledger_account_id_idx" ON "journal_lines"("ledger_account_id");

-- AddForeignKey
ALTER TABLE "journal_lines" ADD CONSTRAINT "journal_lines_journal_entry_id_fkey" FOREIGN KEY ("journal_entry_id") REFERENCES "journal_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_lines" ADD CONSTRAINT "journal_lines_ledger_account_id_fkey" FOREIGN KEY ("ledger_account_id") REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Accounting invariants for individual lines (database-schema.md §6.6).
-- Cross-row balancing is enforced by the posting service.
ALTER TABLE "journal_lines"
  ADD CONSTRAINT "journal_lines_debit_non_negative" CHECK ("debit_amount" >= 0),
  ADD CONSTRAINT "journal_lines_credit_non_negative" CHECK ("credit_amount" >= 0),
  ADD CONSTRAINT "journal_lines_one_positive_side"
    CHECK (("debit_amount" > 0 AND "credit_amount" = 0)
        OR ("credit_amount" > 0 AND "debit_amount" = 0));

-- Supabase exposes the public schema through its Data API. Enable RLS with no
-- policies so anon/authenticated clients cannot access these tables directly.
ALTER TABLE "journal_lines" ENABLE ROW LEVEL SECURITY;
