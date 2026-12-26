-- CreateEnum
CREATE TYPE "ForecastStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'STALE');

-- CreateTable
CREATE TABLE "forecasts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "snapshot_id" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "engine_version" TEXT NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "horizon_days" INTEGER NOT NULL,
    "status" "ForecastStatus" NOT NULL DEFAULT 'PENDING',
    "starting_balance" BIGINT NOT NULL,
    "lowest_projected_balance" BIGINT NOT NULL,
    "shortfall_risk" BOOLEAN NOT NULL DEFAULT false,
    "calculated_at" TIMESTAMPTZ(3),
    "stale_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "forecasts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "forecasts_user_id_created_at_idx" ON "forecasts"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "forecasts_snapshot_id_idx" ON "forecasts"("snapshot_id");

-- AddForeignKey
ALTER TABLE "forecasts" ADD CONSTRAINT "forecasts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "forecasts" ADD CONSTRAINT "forecasts_snapshot_id_fkey" FOREIGN KEY ("snapshot_id") REFERENCES "financial_snapshots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "forecasts"
  ADD CONSTRAINT "forecasts_horizon_positive" CHECK ("horizon_days" > 0);

-- Supabase exposes the public schema through its Data API. Enable RLS with no
-- policies so anon/authenticated clients cannot access these tables directly.
ALTER TABLE "forecasts" ENABLE ROW LEVEL SECURITY;
