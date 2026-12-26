-- Database-level journal integrity (database-schema.md §6.6, §14; Task 2.3.8).
--
-- * Entries are inserted as DRAFT; posting is an UPDATE DRAFT -> POSTED.
-- * A posted entry must balance per currency with at least two lines
--   (re-checked at COMMIT by a deferred constraint trigger, which also catches
--   lines added by a concurrent transaction).
-- * Posted entries and their lines cannot be updated or deleted, and no lines
--   can be added to them.
-- * Maintenance (test cleanup, account deletion) may bypass immutability with
--   SET LOCAL spendsense.allow_ledger_purge = 'on' inside its transaction.

CREATE FUNCTION "ledger_purge_allowed"() RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(current_setting('spendsense.allow_ledger_purge', true), '') = 'on'
$$;

CREATE FUNCTION "journal_entry_assert_balanced"(entry_id uuid) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  line_count integer;
  unbalanced text;
BEGIN
  SELECT count(*) INTO line_count
  FROM public.journal_lines WHERE journal_entry_id = entry_id;
  IF line_count < 2 THEN
    RAISE EXCEPTION 'journal entry % must have at least two lines to be posted', entry_id
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT string_agg(currency, ', ') INTO unbalanced FROM (
    SELECT currency
    FROM public.journal_lines WHERE journal_entry_id = entry_id
    GROUP BY currency
    HAVING sum(debit_amount) <> sum(credit_amount)
  ) t;
  IF unbalanced IS NOT NULL THEN
    RAISE EXCEPTION 'journal entry % does not balance (%)', entry_id, unbalanced
      USING ERRCODE = 'check_violation';
  END IF;
END;
$$;

-- Immediate rules on journal entries.
CREATE FUNCTION "journal_entries_guard"() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'DRAFT' THEN
      RAISE EXCEPTION 'journal entries must be created as DRAFT and then posted'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END IF;

  IF public.ledger_purge_allowed() THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF OLD.status <> 'DRAFT' THEN
    RAISE EXCEPTION 'posted journal entries are immutable (% not allowed)', TG_OP
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.status NOT IN ('DRAFT', 'POSTED') THEN
    RAISE EXCEPTION 'a draft journal entry can only be posted'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER "journal_entries_guard"
  BEFORE INSERT OR UPDATE OR DELETE ON "journal_entries"
  FOR EACH ROW EXECUTE FUNCTION "journal_entries_guard"();

-- Deferred balance check whenever an entry becomes POSTED.
CREATE FUNCTION "journal_entries_check_posted"() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.status = 'POSTED' THEN
    PERFORM public.journal_entry_assert_balanced(NEW.id);
  END IF;
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER "journal_entries_posted_balanced"
  AFTER UPDATE ON "journal_entries"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION "journal_entries_check_posted"();

-- Lines of posted entries cannot be added, changed or removed.
CREATE FUNCTION "journal_lines_guard"() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  parent_status text;
  entry_id uuid;
BEGIN
  IF public.ledger_purge_allowed() THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  FOREACH entry_id IN ARRAY ARRAY[
    CASE WHEN TG_OP <> 'INSERT' THEN OLD.journal_entry_id END,
    CASE WHEN TG_OP <> 'DELETE' THEN NEW.journal_entry_id END
  ] LOOP
    CONTINUE WHEN entry_id IS NULL;
    -- FOR SHARE: wait for, and conflict with, a concurrent posting UPDATE.
    SELECT status::text INTO parent_status
    FROM public.journal_entries WHERE id = entry_id FOR SHARE;
    IF parent_status IS DISTINCT FROM 'DRAFT' THEN
      RAISE EXCEPTION 'lines of posted journal entries are immutable (% not allowed)', TG_OP
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END LOOP;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER "journal_lines_guard"
  BEFORE INSERT OR UPDATE OR DELETE ON "journal_lines"
  FOR EACH ROW EXECUTE FUNCTION "journal_lines_guard"();
