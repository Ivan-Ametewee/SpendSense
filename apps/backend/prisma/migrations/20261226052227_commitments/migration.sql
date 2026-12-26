-- CreateEnum
CREATE TYPE "CommitmentFrequency" AS ENUM ('ONE_TIME', 'DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY', 'CUSTOM');

-- CreateEnum
CREATE TYPE "CommitmentPriority" AS ENUM ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW');

-- CreateEnum
CREATE TYPE "CommitmentStatus" AS ENUM ('ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED');

-- CreateTable
CREATE TABLE "financial_commitments" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "amount" BIGINT NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "frequency" "CommitmentFrequency" NOT NULL,
    "priority" "CommitmentPriority" NOT NULL DEFAULT 'MEDIUM',
    "status" "CommitmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "is_mandatory" BOOLEAN NOT NULL DEFAULT true,
    "next_due_date" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "financial_commitments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "financial_commitments_user_id_next_due_date_idx" ON "financial_commitments"("user_id", "next_due_date");

-- CreateIndex
CREATE INDEX "financial_commitments_user_id_status_idx" ON "financial_commitments"("user_id", "status");

-- AddForeignKey
ALTER TABLE "financial_commitments" ADD CONSTRAINT "financial_commitments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "financial_commitments"
  ADD CONSTRAINT "financial_commitments_amount_positive" CHECK ("amount" > 0);

-- Supabase exposes the public schema through its Data API. Enable RLS with no
-- policies so anon/authenticated clients cannot access these tables directly.
ALTER TABLE "financial_commitments" ENABLE ROW LEVEL SECURITY;
