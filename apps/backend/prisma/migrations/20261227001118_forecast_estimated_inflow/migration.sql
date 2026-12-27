-- AlterTable
ALTER TABLE "forecast_points" ADD COLUMN     "estimated_inflow" BIGINT NOT NULL DEFAULT 0;


ALTER TABLE "forecast_points" ADD CONSTRAINT "forecast_points_estimated_inflow_check"
  CHECK ("estimated_inflow" >= 0 AND "estimated_inflow" <= "projected_inflow");
