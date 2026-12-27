-- DropIndex
DROP INDEX "scenario_events_scenario_id_idx";

-- AlterTable
ALTER TABLE "scenario_events" ADD COLUMN     "position" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE UNIQUE INDEX "scenario_events_scenario_id_position_key" ON "scenario_events"("scenario_id", "position");

