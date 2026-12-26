-- CreateTable
CREATE TABLE "forecast_points" (
    "id" UUID NOT NULL,
    "forecast_id" UUID NOT NULL,
    "point_date" DATE NOT NULL,
    "projected_balance" BIGINT NOT NULL,
    "projected_inflow" BIGINT NOT NULL DEFAULT 0,
    "projected_outflow" BIGINT NOT NULL DEFAULT 0,
    "confidence" "ConfidenceLevel",

    CONSTRAINT "forecast_points_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "forecast_points_forecast_id_point_date_key" ON "forecast_points"("forecast_id", "point_date");

-- AddForeignKey
ALTER TABLE "forecast_points" ADD CONSTRAINT "forecast_points_forecast_id_fkey" FOREIGN KEY ("forecast_id") REFERENCES "forecasts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "forecast_points"
  ADD CONSTRAINT "forecast_points_inflow_non_negative" CHECK ("projected_inflow" >= 0),
  ADD CONSTRAINT "forecast_points_outflow_non_negative" CHECK ("projected_outflow" >= 0);

-- Supabase exposes the public schema through its Data API. Enable RLS with no
-- policies so anon/authenticated clients cannot access these tables directly.
ALTER TABLE "forecast_points" ENABLE ROW LEVEL SECURITY;
