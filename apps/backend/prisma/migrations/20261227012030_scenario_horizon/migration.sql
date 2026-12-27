-- AlterTable
ALTER TABLE "scenarios" ADD COLUMN     "horizon_days" INTEGER NOT NULL DEFAULT 30;


ALTER TABLE "scenarios" ADD CONSTRAINT "scenarios_horizon_days_check"
  CHECK ("horizon_days" IN (7, 14, 30, 60, 90));
