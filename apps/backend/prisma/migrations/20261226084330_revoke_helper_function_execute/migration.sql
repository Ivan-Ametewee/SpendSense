-- Supabase exposes public functions through its Data API (/rpc). The journal
-- helpers are internal: only the triggers (running as the table owner) use them.
REVOKE EXECUTE ON FUNCTION "ledger_purge_allowed"() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION "journal_entry_assert_balanced"(uuid) FROM PUBLIC, anon, authenticated;
