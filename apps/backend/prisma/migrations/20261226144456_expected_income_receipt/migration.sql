-- AlterTable
ALTER TABLE "expected_income" ADD COLUMN     "received_amount" BIGINT,
ADD COLUMN     "received_transaction_id" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "expected_income_received_transaction_id_key" ON "expected_income"("received_transaction_id");

-- AddForeignKey
ALTER TABLE "expected_income" ADD CONSTRAINT "expected_income_received_transaction_id_fkey" FOREIGN KEY ("received_transaction_id") REFERENCES "transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Receipt records what actually arrived, and only RECEIVED income has one
-- (Task 3.2.8: "link the two records"; spec 10.4: "preserve both values").
ALTER TABLE "expected_income" ADD CONSTRAINT "expected_income_received_amount_check"
  CHECK ("received_amount" IS NULL OR "received_amount" > 0);

ALTER TABLE "expected_income" ADD CONSTRAINT "expected_income_receipt_check"
  CHECK (("status" = 'RECEIVED') = ("received_transaction_id" IS NOT NULL AND "received_amount" IS NOT NULL AND "received_at" IS NOT NULL));
