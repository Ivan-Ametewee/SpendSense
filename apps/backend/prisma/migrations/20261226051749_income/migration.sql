-- CreateEnum
CREATE TYPE "FinancialEventStatus" AS ENUM ('EXPECTED', 'CONFIRMED', 'RECEIVED', 'PAID', 'DELAYED', 'CANCELLED', 'OVERDUE');

-- CreateEnum
CREATE TYPE "IncomeFrequency" AS ENUM ('ONE_TIME', 'DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY', 'IRREGULAR');

-- CreateEnum
CREATE TYPE "ConfidenceLevel" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateTable
CREATE TABLE "income_sources" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "frequency" "IncomeFrequency" NOT NULL,
    "expected_amount" BIGINT,
    "currency" VARCHAR(3) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "income_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expected_income" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "income_source_id" UUID,
    "amount" BIGINT NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "expected_date" DATE NOT NULL,
    "received_at" TIMESTAMPTZ(3),
    "confidence" "ConfidenceLevel" NOT NULL DEFAULT 'MEDIUM',
    "status" "FinancialEventStatus" NOT NULL DEFAULT 'EXPECTED',
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "expected_income_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "income_sources_user_id_is_active_idx" ON "income_sources"("user_id", "is_active");

-- CreateIndex
CREATE INDEX "expected_income_user_id_expected_date_idx" ON "expected_income"("user_id", "expected_date");

-- CreateIndex
CREATE INDEX "expected_income_user_id_status_idx" ON "expected_income"("user_id", "status");

-- AddForeignKey
ALTER TABLE "income_sources" ADD CONSTRAINT "income_sources_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expected_income" ADD CONSTRAINT "expected_income_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expected_income" ADD CONSTRAINT "expected_income_income_source_id_fkey" FOREIGN KEY ("income_source_id") REFERENCES "income_sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "income_sources"
  ADD CONSTRAINT "income_sources_expected_amount_positive"
  CHECK ("expected_amount" IS NULL OR "expected_amount" > 0);
ALTER TABLE "expected_income"
  ADD CONSTRAINT "expected_income_amount_positive" CHECK ("amount" > 0);

-- Supabase exposes the public schema through its Data API. Enable RLS with no
-- policies so anon/authenticated clients cannot access these tables directly.
ALTER TABLE "income_sources" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "expected_income" ENABLE ROW LEVEL SECURITY;
