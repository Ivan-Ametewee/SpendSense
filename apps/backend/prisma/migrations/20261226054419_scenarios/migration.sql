-- CreateEnum
CREATE TYPE "ScenarioEventType" AS ENUM ('ONE_TIME_INCOME', 'ONE_TIME_EXPENSE', 'INCOME_DELAY', 'INCOME_CHANGE', 'EXPENSE_CHANGE', 'RECURRING_EXPENSE_CHANGE', 'SAVINGS_ADJUSTMENT', 'DEBT_PAYMENT');

-- CreateTable
CREATE TABLE "scenarios" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "snapshot_id" UUID NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "is_saved" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "scenarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scenario_events" (
    "id" UUID NOT NULL,
    "scenario_id" UUID NOT NULL,
    "type" "ScenarioEventType" NOT NULL,
    "amount" BIGINT,
    "currency" VARCHAR(3),
    "event_date" DATE,
    "delay_days" INTEGER,
    "parameters" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scenario_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scenario_results" (
    "id" UUID NOT NULL,
    "scenario_id" UUID NOT NULL,
    "baseline_minimum_balance" BIGINT NOT NULL,
    "scenario_minimum_balance" BIGINT NOT NULL,
    "difference" BIGINT NOT NULL,
    "safety_buffer_breached" BOOLEAN NOT NULL,
    "result_data" JSONB NOT NULL,
    "calculated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scenario_results_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "scenarios_user_id_created_at_idx" ON "scenarios"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "scenario_events_scenario_id_idx" ON "scenario_events"("scenario_id");

-- CreateIndex
CREATE INDEX "scenario_results_scenario_id_calculated_at_idx" ON "scenario_results"("scenario_id", "calculated_at");

-- AddForeignKey
ALTER TABLE "scenarios" ADD CONSTRAINT "scenarios_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scenario_events" ADD CONSTRAINT "scenario_events_scenario_id_fkey" FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scenario_results" ADD CONSTRAINT "scenario_results_scenario_id_fkey" FOREIGN KEY ("scenario_id") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Supabase exposes the public schema through its Data API. Enable RLS with no
-- policies so anon/authenticated clients cannot access these tables directly.
ALTER TABLE "scenarios" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "scenario_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "scenario_results" ENABLE ROW LEVEL SECURITY;
