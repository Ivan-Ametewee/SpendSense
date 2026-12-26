-- AlterTable
ALTER TABLE "forecasts" ADD COLUMN     "risk_date" DATE;

-- CreateIndex
CREATE UNIQUE INDEX "forecasts_user_id_version_key" ON "forecasts"("user_id", "version");

