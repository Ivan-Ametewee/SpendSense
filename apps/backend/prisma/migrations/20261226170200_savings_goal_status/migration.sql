-- Task 3.4.4: a goal is either ACTIVE or ARCHIVED. "Achieved" is derived
-- from progress (Task 3.4.5), never stored.
ALTER TABLE "savings_goals" ADD CONSTRAINT "savings_goals_status_check"
  CHECK ("status" IN ('ACTIVE', 'ARCHIVED'));
