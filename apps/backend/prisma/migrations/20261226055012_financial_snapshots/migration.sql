-- CreateEnum
CREATE TYPE "ForecastEventType" AS ENUM ('CONFIRMED_INCOME', 'EXPECTED_INCOME', 'CONFIRMED_EXPENSE', 'EXPECTED_EXPENSE', 'COMMITMENT', 'DEBT_REPAYMENT', 'SAVINGS_CONTRIBUTION');

-- CreateTable
CREATE TABLE "financial_snapshots" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "snapshot_date" TIMESTAMPTZ(3) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "total_liquid_assets" BIGINT NOT NULL,
    "total_liabilities" BIGINT NOT NULL,
    "available_funds" BIGINT NOT NULL,
    "safety_buffer" BIGINT NOT NULL,
    "source_version" TEXT NOT NULL,
    "calculation_version" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "financial_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "snapshot_accounts" (
    "id" UUID NOT NULL,
    "snapshot_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "balance" BIGINT NOT NULL,
    "currency" VARCHAR(3) NOT NULL,

    CONSTRAINT "snapshot_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "snapshot_events" (
    "id" UUID NOT NULL,
    "snapshot_id" UUID NOT NULL,
    "event_type" "ForecastEventType" NOT NULL,
    "amount" BIGINT NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "event_date" DATE NOT NULL,
    "status" "FinancialEventStatus" NOT NULL,
    "confidence" "ConfidenceLevel",
    "source_id" UUID,

    CONSTRAINT "snapshot_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "financial_snapshots_user_id_snapshot_date_idx" ON "financial_snapshots"("user_id", "snapshot_date");

-- CreateIndex
CREATE UNIQUE INDEX "snapshot_accounts_snapshot_id_account_id_key" ON "snapshot_accounts"("snapshot_id", "account_id");

-- CreateIndex
CREATE INDEX "snapshot_events_snapshot_id_event_date_idx" ON "snapshot_events"("snapshot_id", "event_date");

-- AddForeignKey
ALTER TABLE "scenarios" ADD CONSTRAINT "scenarios_snapshot_id_fkey" FOREIGN KEY ("snapshot_id") REFERENCES "financial_snapshots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_snapshots" ADD CONSTRAINT "financial_snapshots_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "snapshot_accounts" ADD CONSTRAINT "snapshot_accounts_snapshot_id_fkey" FOREIGN KEY ("snapshot_id") REFERENCES "financial_snapshots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "snapshot_accounts" ADD CONSTRAINT "snapshot_accounts_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "snapshot_events" ADD CONSTRAINT "snapshot_events_snapshot_id_fkey" FOREIGN KEY ("snapshot_id") REFERENCES "financial_snapshots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Supabase exposes the public schema through its Data API. Enable RLS with no
-- policies so anon/authenticated clients cannot access these tables directly.
ALTER TABLE "financial_snapshots" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "snapshot_accounts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "snapshot_events" ENABLE ROW LEVEL SECURITY;
