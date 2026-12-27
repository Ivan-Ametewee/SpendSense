-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE 'AI_TOOL_CALL';


-- Audit logs stay append-only: never updated. Deleting is allowed only for
-- maintenance (test cleanup, account deletion) that sets
-- spendsense.allow_ledger_purge = 'on' in its transaction, as for the ledger.
CREATE OR REPLACE FUNCTION "audit_logs_prevent_change"() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'DELETE' AND public.ledger_purge_allowed() THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'audit_logs is append-only (% not allowed)', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;
