-- CreateEnum
CREATE TYPE "AffordabilityStatus" AS ENUM ('COMFORTABLE', 'POSSIBLE_WITH_CAUTION', 'NOT_RECOMMENDED', 'INSUFFICIENT_INFORMATION');

-- CreateTable
CREATE TABLE "affordability_assessments" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "snapshot_id" UUID,
    "purchase_amount" BIGINT NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "projected_post_purchase_balance" BIGINT NOT NULL,
    "safety_buffer" BIGINT NOT NULL,
    "lowest_projected_balance" BIGINT NOT NULL,
    "status" "AffordabilityStatus" NOT NULL,
    "assessment_data" JSONB NOT NULL,
    "calculated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "affordability_assessments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "affordability_assessments_user_id_calculated_at_idx" ON "affordability_assessments"("user_id", "calculated_at");

-- CreateIndex
CREATE INDEX "affordability_assessments_snapshot_id_idx" ON "affordability_assessments"("snapshot_id");

-- AddForeignKey
ALTER TABLE "affordability_assessments" ADD CONSTRAINT "affordability_assessments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "affordability_assessments" ADD CONSTRAINT "affordability_assessments_snapshot_id_fkey" FOREIGN KEY ("snapshot_id") REFERENCES "financial_snapshots"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Positive purchases; a stored assessment is a record of what was calculated.
ALTER TABLE "affordability_assessments"
  ADD CONSTRAINT "affordability_assessments_purchase_amount_check" CHECK ("purchase_amount" > 0),
  ADD CONSTRAINT "affordability_assessments_safety_buffer_check" CHECK ("safety_buffer" >= 0);

ALTER TABLE "affordability_assessments" ENABLE ROW LEVEL SECURITY;
