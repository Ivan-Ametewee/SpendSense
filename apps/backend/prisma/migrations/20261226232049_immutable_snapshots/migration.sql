-- Snapshots record exactly what a forecast was calculated from (Task 5.2.6):
-- once written they never change. Deleting is still allowed, so a user's
-- data can be removed (forecasts referencing a snapshot restrict it).
CREATE FUNCTION "snapshots_prevent_update"() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION '% rows are immutable', TG_TABLE_NAME
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER "financial_snapshots_immutable"
  BEFORE UPDATE ON "financial_snapshots"
  FOR EACH ROW EXECUTE FUNCTION "snapshots_prevent_update"();

CREATE TRIGGER "snapshot_accounts_immutable"
  BEFORE UPDATE ON "snapshot_accounts"
  FOR EACH ROW EXECUTE FUNCTION "snapshots_prevent_update"();

CREATE TRIGGER "snapshot_events_immutable"
  BEFORE UPDATE ON "snapshot_events"
  FOR EACH ROW EXECUTE FUNCTION "snapshots_prevent_update"();
