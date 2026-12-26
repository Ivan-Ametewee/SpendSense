-- Transaction deletion policy (Task 2.5.11; docs/accounting/transaction-lifecycle.md).
-- Only DRAFT transactions may be physically deleted. Posted (or reversed)
-- transactions are corrected with reversals, never removed. Maintenance
-- transactions may purge with SET LOCAL spendsense.allow_ledger_purge = 'on'.

CREATE FUNCTION "transactions_prevent_posted_delete"() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF OLD.status <> 'DRAFT' AND NOT public.ledger_purge_allowed() THEN
    RAISE EXCEPTION 'posted transactions cannot be deleted; reverse them instead'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN OLD;
END;
$$;

CREATE TRIGGER "transactions_prevent_posted_delete"
  BEFORE DELETE ON "transactions"
  FOR EACH ROW EXECUTE FUNCTION "transactions_prevent_posted_delete"();
