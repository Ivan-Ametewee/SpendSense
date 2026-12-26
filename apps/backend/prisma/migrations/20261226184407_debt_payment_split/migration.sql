-- AlterTable
ALTER TABLE "debt_payments" ADD COLUMN     "fee_amount" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN     "interest_amount" BIGINT NOT NULL DEFAULT 0;

-- CreateIndex
CREATE UNIQUE INDEX "debt_payments_transaction_id_key" ON "debt_payments"("transaction_id");


-- Task 3.5.4: interest and fees are parts of the payment, never more.
ALTER TABLE "debt_payments" ADD CONSTRAINT "debt_payments_split_check"
  CHECK ("interest_amount" >= 0 AND "fee_amount" >= 0
         AND "interest_amount" + "fee_amount" <= "amount");
