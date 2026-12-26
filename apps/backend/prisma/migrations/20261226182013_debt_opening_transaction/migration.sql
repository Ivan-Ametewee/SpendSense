-- This is an empty migration.


-- Task 3.5.1: what is still owed can never exceed what was borrowed or lent.
ALTER TABLE "debts" ADD CONSTRAINT "debts_outstanding_within_principal"
  CHECK ("outstanding_amount" <= "principal_amount");
