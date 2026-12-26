-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "destination_account_id" UUID;

-- CreateIndex
CREATE INDEX "transactions_destination_account_id_transaction_date_idx" ON "transactions"("destination_account_id", "transaction_date");

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_destination_account_id_fkey" FOREIGN KEY ("destination_account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A transfer always names its destination; nothing else does.
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_transfer_destination_check"
  CHECK (("type" = 'TRANSFER') = ("destination_account_id" IS NOT NULL));

-- A transfer moves money between two different accounts.
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_transfer_distinct_accounts_check"
  CHECK ("destination_account_id" IS DISTINCT FROM "account_id");
