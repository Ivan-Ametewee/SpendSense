-- CreateTable
CREATE TABLE "scheduled_events" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "TransactionType" NOT NULL,
    "commitment_id" UUID,
    "expected_income_id" UUID,
    "amount" BIGINT NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "due_date" DATE NOT NULL,
    "status" "FinancialEventStatus" NOT NULL DEFAULT 'EXPECTED',
    "actual_transaction_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "scheduled_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "scheduled_events_expected_income_id_key" ON "scheduled_events"("expected_income_id");

-- CreateIndex
CREATE UNIQUE INDEX "scheduled_events_actual_transaction_id_key" ON "scheduled_events"("actual_transaction_id");

-- CreateIndex
CREATE INDEX "scheduled_events_user_id_due_date_idx" ON "scheduled_events"("user_id", "due_date");

-- CreateIndex
CREATE INDEX "scheduled_events_user_id_status_idx" ON "scheduled_events"("user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "scheduled_events_commitment_id_due_date_key" ON "scheduled_events"("commitment_id", "due_date");

-- AddForeignKey
ALTER TABLE "scheduled_events" ADD CONSTRAINT "scheduled_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheduled_events" ADD CONSTRAINT "scheduled_events_commitment_id_fkey" FOREIGN KEY ("commitment_id") REFERENCES "financial_commitments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheduled_events" ADD CONSTRAINT "scheduled_events_expected_income_id_fkey" FOREIGN KEY ("expected_income_id") REFERENCES "expected_income"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheduled_events" ADD CONSTRAINT "scheduled_events_actual_transaction_id_fkey" FOREIGN KEY ("actual_transaction_id") REFERENCES "transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "scheduled_events"
  ADD CONSTRAINT "scheduled_events_amount_positive" CHECK ("amount" > 0),
  ADD CONSTRAINT "scheduled_events_income_or_expense"
    CHECK ("type" IN ('INCOME', 'EXPENSE')),
  ADD CONSTRAINT "scheduled_events_single_origin"
    CHECK ("commitment_id" IS NULL OR "expected_income_id" IS NULL);

-- Supabase exposes the public schema through its Data API. Enable RLS with no
-- policies so anon/authenticated clients cannot access these tables directly.
ALTER TABLE "scheduled_events" ENABLE ROW LEVEL SECURITY;
