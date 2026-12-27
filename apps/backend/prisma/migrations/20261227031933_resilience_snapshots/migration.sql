-- CreateTable
CREATE TABLE "resilience_snapshots" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "emergency_fund_coverage" DECIMAL(8,2),
    "obligation_coverage" DECIMAL(8,2),
    "income_reliability" DECIMAL(8,2),
    "debt_pressure" DECIMAL(8,2),
    "cash_flow_stability" DECIMAL(8,2),
    "explanation_data" JSONB NOT NULL,
    "calculated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resilience_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "resilience_snapshots_user_id_calculated_at_idx" ON "resilience_snapshots"("user_id", "calculated_at");

-- AddForeignKey
ALTER TABLE "resilience_snapshots" ADD CONSTRAINT "resilience_snapshots_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "resilience_snapshots" ENABLE ROW LEVEL SECURITY;
