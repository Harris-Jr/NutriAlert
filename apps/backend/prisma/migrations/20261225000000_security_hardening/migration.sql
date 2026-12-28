-- Security hardening (audit of 25 Dec 2026).

-- Per-account login limit.
ALTER TABLE "User" ADD COLUMN "failedLoginCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN "lockedUntil" TIMESTAMP(3);

-- Row-level security on every table, with no policies. The API connects as the
-- tables' owner, which bypasses RLS, so nothing changes for the app. On Supabase
-- it closes the auto-generated public Data API (anon / authenticated roles), so
-- the database can only be reached through the API. Tables added later need the
-- same statement in their migration.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', r.tablename);
  END LOOP;
END $$;
