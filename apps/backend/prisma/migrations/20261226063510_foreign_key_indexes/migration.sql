-- CreateIndex
CREATE INDEX "debt_payments_transaction_id_idx" ON "debt_payments"("transaction_id");

-- CreateIndex
CREATE INDEX "expected_income_income_source_id_idx" ON "expected_income"("income_source_id");

-- CreateIndex
CREATE INDEX "savings_contributions_transaction_id_idx" ON "savings_contributions"("transaction_id");

-- CreateIndex
CREATE INDEX "scenarios_snapshot_id_idx" ON "scenarios"("snapshot_id");

-- CreateIndex
CREATE INDEX "snapshot_accounts_account_id_idx" ON "snapshot_accounts"("account_id");

-- CreateIndex
CREATE INDEX "transactions_category_id_idx" ON "transactions"("category_id");

-- Supabase exposes the public schema through its Data API. Enable RLS with no
-- policies so anon/authenticated clients cannot access these tables directly.
