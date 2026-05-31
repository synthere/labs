-- ============================================================
-- REMOTE DEV RESET FROM ZERO (DESTRUCTIVE)
-- ============================================================
-- Purpose:
--   Reset a remote Supabase DEV project from zero and restore
--   application schema/data baseline.
--
-- IMPORTANT:
--   1) This script is destructive. Do NOT run on production.
--   2) Preferred approach for full "drop system objects":
--      create a brand-new remote dev project, then run init script.
--   3) This script is designed to be run with owner/service role.
--
-- Runbook (recommended):
--   Step A. Run this file first (cleanup stage + safe fallbacks).
--   Step B. Run:
--     supabase/bootstrap/init_from_scratch.sql
--   Step C. Run self-check queries at the bottom of this file.
--
-- Why not 00000000000000_clean_init.sql?
--   To avoid duplicate/overlapping rebuild sources, this runbook uses
--   init_from_scratch.sql as the single rebuild source.
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- Stage 1: Try to clean Supabase system schemas (best effort).
-- These blocks are permission-sensitive. Failures are downgraded
-- to NOTICE so business rebuild can still proceed.
-- ------------------------------------------------------------
DO $$
BEGIN
  BEGIN
    EXECUTE 'DROP SCHEMA IF EXISTS storage CASCADE';
    RAISE NOTICE 'Dropped schema: storage';
  EXCEPTION
    WHEN insufficient_privilege THEN
      RAISE NOTICE 'No privilege to drop schema storage, skipping.';
    WHEN dependent_objects_still_exist THEN
      RAISE NOTICE 'Dependencies blocked dropping storage, skipping.';
    WHEN OTHERS THEN
      RAISE NOTICE 'Drop storage skipped: %', SQLERRM;
  END;

  BEGIN
    EXECUTE 'DROP SCHEMA IF EXISTS realtime CASCADE';
    RAISE NOTICE 'Dropped schema: realtime';
  EXCEPTION
    WHEN insufficient_privilege THEN
      RAISE NOTICE 'No privilege to drop schema realtime, skipping.';
    WHEN dependent_objects_still_exist THEN
      RAISE NOTICE 'Dependencies blocked dropping realtime, skipping.';
    WHEN OTHERS THEN
      RAISE NOTICE 'Drop realtime skipped: %', SQLERRM;
  END;

  BEGIN
    EXECUTE 'DROP SCHEMA IF EXISTS supabase_functions CASCADE';
    RAISE NOTICE 'Dropped schema: supabase_functions';
  EXCEPTION
    WHEN insufficient_privilege THEN
      RAISE NOTICE 'No privilege to drop schema supabase_functions, skipping.';
    WHEN dependent_objects_still_exist THEN
      RAISE NOTICE 'Dependencies blocked dropping supabase_functions, skipping.';
    WHEN OTHERS THEN
      RAISE NOTICE 'Drop supabase_functions skipped: %', SQLERRM;
  END;

  BEGIN
    EXECUTE 'DROP SCHEMA IF EXISTS auth CASCADE';
    RAISE NOTICE 'Dropped schema: auth';
  EXCEPTION
    WHEN insufficient_privilege THEN
      RAISE NOTICE 'No privilege to drop schema auth, skipping.';
    WHEN dependent_objects_still_exist THEN
      RAISE NOTICE 'Dependencies blocked dropping auth, skipping.';
    WHEN OTHERS THEN
      RAISE NOTICE 'Drop auth skipped: %', SQLERRM;
  END;
END;
$$;

-- ------------------------------------------------------------
-- Stage 2: Hard reset application schema (public).
-- ------------------------------------------------------------
DROP SCHEMA IF EXISTS public CASCADE;
CREATE SCHEMA public;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON SCHEMA public TO postgres, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL ON TABLES TO postgres, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT ON TABLES TO anon;

-- Extensions used by project bootstrap scripts.
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

COMMIT;

-- ============================================================
-- Stage 3: Rebuild (single source of truth)
-- ============================================================
-- Run this next:
--   supabase/bootstrap/init_from_scratch.sql
--
-- Notes:
-- - Do not run all_migrations.sql together with init_from_scratch.sql.
-- - Do not run 00000000000000_clean_init.sql in addition to init script.
-- - Keep one source to avoid duplicate CREATE conflicts.

-- ============================================================
-- Stage 4: Post-reset self checks (run after init script)
-- ============================================================

-- 1) Key table existence
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN (
    'organizations',
    'roles',
    'ai_employees',
    'governance_events',
    'organization_charters',
    'strategic_plans',
    'orchestration_graphs',
    'execution_tasks',
    'market_agent_profiles'
  )
ORDER BY table_name;

-- 2) Preset roles seed
DO $$
DECLARE
  v_count bigint;
BEGIN
  IF to_regclass('public.roles') IS NULL THEN
    RAISE NOTICE 'roles table does not exist yet.';
  ELSE
    EXECUTE 'SELECT COUNT(*) FROM public.roles WHERE is_preset = true' INTO v_count;
    RAISE NOTICE 'preset_roles_count: %', v_count;
  END IF;
END;
$$;

-- 3) Critical RLS status snapshot
SELECT n.nspname AS schema_name,
       c.relname AS table_name,
       c.relrowsecurity AS rls_enabled
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
  AND c.relname IN ('organizations', 'roles', 'ai_employees', 'orchestration_graphs', 'execution_tasks')
ORDER BY c.relname;

-- 4) Quick baseline from pg_stat_user_tables (approx row count)
SELECT relname AS table_name,
       n_live_tup::bigint AS approx_row_count
FROM pg_stat_user_tables
WHERE schemaname = 'public'
  AND relname IN ('organizations', 'roles', 'ai_employees', 'orchestration_graphs', 'execution_tasks')
ORDER BY relname;
