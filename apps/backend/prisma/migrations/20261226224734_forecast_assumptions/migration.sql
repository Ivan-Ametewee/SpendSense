-- AlterTable
ALTER TABLE "forecasts" ADD COLUMN     "assumptions" JSONB NOT NULL DEFAULT '{}';

