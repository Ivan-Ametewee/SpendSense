-- AlterTable
ALTER TABLE "debts" ADD COLUMN     "opening_transaction_id" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "debts_opening_transaction_id_key" ON "debts"("opening_transaction_id");

-- AddForeignKey
ALTER TABLE "debts" ADD CONSTRAINT "debts_opening_transaction_id_fkey" FOREIGN KEY ("opening_transaction_id") REFERENCES "transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

