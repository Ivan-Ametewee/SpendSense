-- Task 3.3.8: a paid occurrence is always linked to the transaction that
-- paid it, and a linked occurrence is always PAID ("must not stay expected
-- after payment"). Together with the unique actual_transaction_id this
-- means an occurrence cannot be paid twice.
ALTER TABLE "scheduled_events" ADD CONSTRAINT "scheduled_events_payment_check"
  CHECK (("status" = 'PAID') = ("actual_transaction_id" IS NOT NULL));
