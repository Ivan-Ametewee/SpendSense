-- Cross-table user ownership (database-schema.md §2.1, §18; Task 16.1.5).
--
-- The API already refuses another user's ids (OwnershipService and
-- user-scoped queries). These triggers make the database refuse them too:
-- a row may only reference records of the same user. Prisma does not see
-- triggers, so the schema diff is unaffected. Null references are allowed.

-- Owned child: NEW.user_id must own the referenced row.
-- TG_ARGV: [0] the reference column, [1] the referenced table.
CREATE FUNCTION "assert_same_owner"() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  ref uuid := (to_jsonb(NEW) ->> TG_ARGV[0])::uuid;
  owner uuid;
BEGIN
  IF ref IS NULL THEN
    RETURN NEW;
  END IF;
  EXECUTE format('SELECT user_id FROM public.%I WHERE id = $1', TG_ARGV[1])
    INTO owner USING ref;
  IF owner IS DISTINCT FROM NEW.user_id THEN
    RAISE EXCEPTION '%.% must reference a % row of the same user',
      TG_TABLE_NAME, TG_ARGV[0], TG_ARGV[1]
      USING ERRCODE = 'foreign_key_violation';
  END IF;
  RETURN NEW;
END;
$$;

-- Child without user_id: both referenced rows must have the same owner.
-- TG_ARGV: [0] column, [1] its table, [2] other column, [3] its table.
CREATE FUNCTION "assert_same_owner_pair"() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  a uuid := (to_jsonb(NEW) ->> TG_ARGV[0])::uuid;
  b uuid := (to_jsonb(NEW) ->> TG_ARGV[2])::uuid;
  owner_a uuid;
  owner_b uuid;
BEGIN
  IF a IS NULL OR b IS NULL THEN
    RETURN NEW;
  END IF;
  EXECUTE format('SELECT user_id FROM public.%I WHERE id = $1', TG_ARGV[1])
    INTO owner_a USING a;
  EXECUTE format('SELECT user_id FROM public.%I WHERE id = $1', TG_ARGV[3])
    INTO owner_b USING b;
  IF owner_a IS DISTINCT FROM owner_b THEN
    RAISE EXCEPTION '%.% and %.% must belong to the same user',
      TG_TABLE_NAME, TG_ARGV[0], TG_TABLE_NAME, TG_ARGV[2]
      USING ERRCODE = 'foreign_key_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "ledger_accounts_financial_account_owner" BEFORE INSERT OR UPDATE OF "financial_account_id", "user_id" ON "ledger_accounts"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_owner"('financial_account_id', 'accounts');
CREATE TRIGGER "journal_entries_transaction_owner" BEFORE INSERT OR UPDATE OF "transaction_id", "user_id" ON "journal_entries"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_owner"('transaction_id', 'transactions');
CREATE TRIGGER "journal_entries_reversal_of_owner" BEFORE INSERT OR UPDATE OF "reversal_of_id", "user_id" ON "journal_entries"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_owner"('reversal_of_id', 'journal_entries');
CREATE TRIGGER "transactions_account_owner" BEFORE INSERT OR UPDATE OF "account_id", "user_id" ON "transactions"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_owner"('account_id', 'accounts');
CREATE TRIGGER "transactions_destination_account_owner" BEFORE INSERT OR UPDATE OF "destination_account_id", "user_id" ON "transactions"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_owner"('destination_account_id', 'accounts');
CREATE TRIGGER "transactions_category_owner" BEFORE INSERT OR UPDATE OF "category_id", "user_id" ON "transactions"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_owner"('category_id', 'transaction_categories');
CREATE TRIGGER "transactions_reversed_by_owner" BEFORE INSERT OR UPDATE OF "reversed_by_id", "user_id" ON "transactions"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_owner"('reversed_by_id', 'transactions');
CREATE TRIGGER "expected_income_source_owner" BEFORE INSERT OR UPDATE OF "income_source_id", "user_id" ON "expected_income"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_owner"('income_source_id', 'income_sources');
CREATE TRIGGER "expected_income_received_transaction_owner" BEFORE INSERT OR UPDATE OF "received_transaction_id", "user_id" ON "expected_income"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_owner"('received_transaction_id', 'transactions');
CREATE TRIGGER "scheduled_events_commitment_owner" BEFORE INSERT OR UPDATE OF "commitment_id", "user_id" ON "scheduled_events"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_owner"('commitment_id', 'financial_commitments');
CREATE TRIGGER "scheduled_events_expected_income_owner" BEFORE INSERT OR UPDATE OF "expected_income_id", "user_id" ON "scheduled_events"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_owner"('expected_income_id', 'expected_income');
CREATE TRIGGER "scheduled_events_actual_transaction_owner" BEFORE INSERT OR UPDATE OF "actual_transaction_id", "user_id" ON "scheduled_events"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_owner"('actual_transaction_id', 'transactions');
CREATE TRIGGER "debts_opening_transaction_owner" BEFORE INSERT OR UPDATE OF "opening_transaction_id", "user_id" ON "debts"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_owner"('opening_transaction_id', 'transactions');
CREATE TRIGGER "scenarios_snapshot_owner" BEFORE INSERT OR UPDATE OF "snapshot_id", "user_id" ON "scenarios"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_owner"('snapshot_id', 'financial_snapshots');
CREATE TRIGGER "forecasts_snapshot_owner" BEFORE INSERT OR UPDATE OF "snapshot_id", "user_id" ON "forecasts"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_owner"('snapshot_id', 'financial_snapshots');
CREATE TRIGGER "affordability_assessments_snapshot_owner" BEFORE INSERT OR UPDATE OF "snapshot_id", "user_id" ON "affordability_assessments"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_owner"('snapshot_id', 'financial_snapshots');

CREATE TRIGGER "journal_lines_owner" BEFORE INSERT OR UPDATE OF "journal_entry_id", "ledger_account_id" ON "journal_lines"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_owner_pair"('journal_entry_id', 'journal_entries', 'ledger_account_id', 'ledger_accounts');
CREATE TRIGGER "savings_contributions_owner" BEFORE INSERT OR UPDATE OF "savings_goal_id", "transaction_id" ON "savings_contributions"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_owner_pair"('savings_goal_id', 'savings_goals', 'transaction_id', 'transactions');
CREATE TRIGGER "debt_payments_owner" BEFORE INSERT OR UPDATE OF "debt_id", "transaction_id" ON "debt_payments"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_owner_pair"('debt_id', 'debts', 'transaction_id', 'transactions');
CREATE TRIGGER "snapshot_accounts_owner" BEFORE INSERT OR UPDATE OF "snapshot_id", "account_id" ON "snapshot_accounts"
  FOR EACH ROW EXECUTE FUNCTION "assert_same_owner_pair"('snapshot_id', 'financial_snapshots', 'account_id', 'accounts');
