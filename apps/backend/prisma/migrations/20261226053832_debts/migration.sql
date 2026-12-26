-- CreateEnum
CREATE TYPE "DebtType" AS ENUM ('MONEY_OWED', 'MONEY_LENT');

-- CreateEnum
CREATE TYPE "DebtStatus" AS ENUM ('ACTIVE', 'PARTIALLY_PAID', 'SETTLED', 'CANCELLED');

-- CreateTable
CREATE TABLE "debts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "type" "DebtType" NOT NULL,
    "principal_amount" BIGINT NOT NULL,
    "outstanding_amount" BIGINT NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "due_date" DATE,
    "status" "DebtStatus" NOT NULL DEFAULT 'ACTIVE',
    "interest_rate" DECIMAL(8,4),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "debts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "debt_payments" (
    "id" UUID NOT NULL,
    "debt_id" UUID NOT NULL,
    "amount" BIGINT NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "transaction_id" UUID,
    "payment_date" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "debt_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "debts_user_id_status_idx" ON "debts"("user_id", "status");

-- CreateIndex
CREATE INDEX "debt_payments_debt_id_payment_date_idx" ON "debt_payments"("debt_id", "payment_date");

-- AddForeignKey
ALTER TABLE "debts" ADD CONSTRAINT "debts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "debt_payments" ADD CONSTRAINT "debt_payments_debt_id_fkey" FOREIGN KEY ("debt_id") REFERENCES "debts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "debt_payments" ADD CONSTRAINT "debt_payments_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "debts"
  ADD CONSTRAINT "debts_principal_positive" CHECK ("principal_amount" > 0),
  ADD CONSTRAINT "debts_outstanding_non_negative" CHECK ("outstanding_amount" >= 0);
ALTER TABLE "debt_payments"
  ADD CONSTRAINT "debt_payments_amount_positive" CHECK ("amount" > 0);

-- Supabase exposes the public schema through its Data API. Enable RLS with no
-- policies so anon/authenticated clients cannot access these tables directly.
ALTER TABLE "debts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "debt_payments" ENABLE ROW LEVEL SECURITY;
