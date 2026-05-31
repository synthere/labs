-- ============================================================
-- CLEAN DATABASE INIT (FROM SCRATCH)
-- Generated from ordered migration files.
-- This script targets a brand-new Supabase project and does not preserve historical compatibility.
-- Generated at: 2026-04-21 15:56:30+08:00
-- ============================================================

-- >>> BEGIN 20260328140000_nexora_principals_market_keys_worker_rls.sql

-- Nexora integration principals, Market API key RPCs, and RLS bypass for worker / Discord actors.
-- After migrate: insert into nexora_principals (run in SQL editor as postgres):
--   INSERT INTO nexora_principals (kind, user_id) VALUES
--     ('internal_worker', '<auth user uuid>'),
--     ('discord_integration', '<auth user uuid>');
-- Env must match: INTERNAL_WORKER_SUPABASE_USER_ID, DISCORD_INTEGRATION_SUPABASE_USER_ID

-- ---------------------------------------------------------------------------
-- Principals registry (readable only via SECURITY DEFINER helpers)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS nexora_principals (
  kind text PRIMARY KEY CHECK (kind IN ('internal_worker', 'discord_integration')),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE
);

ALTER TABLE nexora_principals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS nexora_principals_deny_all ON nexora_principals;
CREATE POLICY nexora_principals_deny_all ON nexora_principals FOR ALL USING (false);

CREATE OR REPLACE FUNCTION nexora_is_internal_worker()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM nexora_principals p
    WHERE p.kind = 'internal_worker'
      AND p.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION nexora_is_discord_integration()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM nexora_principals p
    WHERE p.kind = 'discord_integration'
      AND p.user_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION nexora_is_internal_worker() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION nexora_is_internal_worker() TO authenticated, anon;

REVOKE ALL ON FUNCTION nexora_is_discord_integration() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION nexora_is_discord_integration() TO authenticated, anon;

-- ---------------------------------------------------------------------------
-- market_agent_api_keys + RPCs (resolve / touch without service role)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS market_agent_api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  registered_by_user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  market_agent_profile_id uuid NULL REFERENCES market_agent_profiles (id) ON DELETE SET NULL,
  name text NOT NULL DEFAULT 'default',
  key_prefix text NOT NULL,
  key_hash text NOT NULL UNIQUE,
  revoked_at timestamptz NULL,
  last_used_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_market_agent_api_keys_registered_by_user_id
  ON market_agent_api_keys (registered_by_user_id);

ALTER TABLE market_agent_api_keys ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS market_agent_api_keys_self_all ON market_agent_api_keys;
CREATE POLICY market_agent_api_keys_self_all ON market_agent_api_keys
  FOR ALL TO authenticated
  USING (registered_by_user_id = auth.uid())
  WITH CHECK (registered_by_user_id = auth.uid());

CREATE OR REPLACE FUNCTION resolve_market_agent_api_key(p_key_hash text)
RETURNS TABLE (registered_by_user_id uuid, market_agent_profile_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT k.registered_by_user_id, k.market_agent_profile_id
  FROM market_agent_api_keys k
  WHERE k.key_hash = p_key_hash
    AND k.revoked_at IS NULL
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION touch_market_agent_api_key(p_key_hash text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE market_agent_api_keys
  SET last_used_at = now()
  WHERE key_hash = p_key_hash
    AND revoked_at IS NULL;
END;
$$;

REVOKE ALL ON FUNCTION resolve_market_agent_api_key(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_market_agent_api_key(text) TO anon, authenticated;

REVOKE ALL ON FUNCTION touch_market_agent_api_key(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION touch_market_agent_api_key(text) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- Internal worker: broad table access (same surface area as former service role)
-- ---------------------------------------------------------------------------
DO $policy$
DECLARE
  t text;
  tables text[] := ARRAY[
    'organizations',
    'workflows',
    'workflow_run_jobs',
    'workflow_events',
    'execution_graphs',
    'execution_tasks',
    'task_dependencies',
    'task_assignments',
    'organization_metrics_jobs',
    'organization_metrics_snapshots',
    'strategic_plan_jobs',
    'organization_charters',
    'charter_versions',
    'strategic_plans',
    'execution_plans',
    'execution_plan_revisions',
    'execution_plan_jobs',
    'governance_events',
    'outbox_events',
    'market_agent_profiles',
    'organization_product_listings',
    'recruitment_offers',
    'staffing_contracts',
    'market_agent_runs',
    'topic_candidates',
    'ai_employees',
    'roles'
  ];
BEGIN
  FOREACH t IN ARRAY tables
  LOOP
    IF EXISTS (
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name = t
    ) THEN
      EXECUTE format('DROP POLICY IF EXISTS nexora_internal_worker_all ON %I', t);
      EXECUTE format(
        'CREATE POLICY nexora_internal_worker_all ON %I FOR ALL TO authenticated USING (nexora_is_internal_worker()) WITH CHECK (nexora_is_internal_worker())',
        t
      );
    END IF;
  END LOOP;
END
$policy$;

-- ---------------------------------------------------------------------------
-- Discord integration user
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS nexora_discord_integration_channel_link_codes ON channel_link_codes;
CREATE POLICY nexora_discord_integration_channel_link_codes ON channel_link_codes
  FOR ALL TO authenticated
  USING (nexora_is_discord_integration())
  WITH CHECK (nexora_is_discord_integration());

DROP POLICY IF EXISTS nexora_discord_integration_channel_installations ON channel_installations;
CREATE POLICY nexora_discord_integration_channel_installations ON channel_installations
  FOR ALL TO authenticated
  USING (nexora_is_discord_integration())
  WITH CHECK (nexora_is_discord_integration());

DROP POLICY IF EXISTS nexora_discord_integration_workflows_select ON workflows;
CREATE POLICY nexora_discord_integration_workflows_select ON workflows
  FOR SELECT TO authenticated
  USING (nexora_is_discord_integration());

-- <<< END 20260328140000_nexora_principals_market_keys_worker_rls.sql


-- >>> BEGIN 20260328160000_strategic_plan_jobs_output_locale.sql

-- Planner output language for async strategic plan jobs (zh | en).
ALTER TABLE strategic_plan_jobs
ADD COLUMN IF NOT EXISTS output_locale text NOT NULL DEFAULT 'en';

-- <<< END 20260328160000_strategic_plan_jobs_output_locale.sql


-- >>> BEGIN 20260328180000_execution_graphs_source_revision.sql

-- Align execution_graphs with application inserts (ExecutionGraphRepository.createGraph).
ALTER TABLE execution_graphs
ADD COLUMN IF NOT EXISTS source_execution_plan_revision_id uuid REFERENCES execution_plan_revisions(id) ON DELETE SET NULL;

-- <<< END 20260328180000_execution_graphs_source_revision.sql


-- >>> BEGIN 20260329120000_planning_self_built_role.sql

-- Preset role for org-scoped platform-built employees used only for planning:
-- UI does not pick a role; users supply free-text requirements. FK satisfied by this fixed id.

INSERT INTO roles (
  id,
  name,
  responsibility_description,
  capability_requirements,
  is_preset,
  slug,
  role_kind
) VALUES (
  '00000000-0000-4000-8000-000000000003',
  '瑙勫垝鑷缓',
  '缁勭粐鍐呯敤浜庤鍒掍笌浠诲姟鍒嗚В鐨勫钩鍙拌嚜寤哄憳宸ワ紱鍏蜂綋鑱岃矗鐢卞垱寤烘椂濉啓鐨勩€岃鑹茶嚜瀹氫箟瑕佹眰銆嶅喅瀹氥€?,
  ARRAY[]::TEXT[],
  true,
  'planning_self_built',
  'custom'
) ON CONFLICT (id) DO NOTHING;

-- <<< END 20260329120000_planning_self_built_role.sql


-- >>> BEGIN 20260330120000_execution_graph_jobs.sql

-- Canonical DDL for execution_graph_jobs (and nexora_principals helpers used by its RLS)
-- is applied via bootstrap scripts only:
--   supabase/bootstrap/init_from_scratch.sql
--   supabase/bootstrap/00000000000000_clean_init.sql
-- Search for: execution_graph_jobs + nexora_principals
-- This migration is a no-op so existing migration chains remain valid without duplicating objects.
SELECT 1;

-- <<< END 20260330120000_execution_graph_jobs.sql


-- >>> BEGIN 20260402120000_roles_english_capability_tags.sql

-- Migrate preset roles to executor-based role system with English capability tags.
-- Cannot DELETE old roles due to ON DELETE RESTRICT foreign keys on ai_employees,
-- recruitment_offers, recruitment_requests, staffing_contracts.
-- Strategy: update existing 4 preset roles in-place, then add missing roles.

-- 1) Update existing preset roles to align with buildAssignmentPolicy executor system

-- 绛栧垝AI 鈫?content_planner (maps to planning capability in content pipeline)
UPDATE roles
SET capability_requirements = ARRAY['planning', 'topic-discovery', 'trend-tracking', 'content-planning', 'audience-analysis'],
    slug = 'planner'
WHERE name = '绛栧垝AI' AND is_preset = true;

-- 涓荤瑪AI 鈫?content_executor (maps to writing capability - primary executor for content pipeline)
UPDATE roles
SET capability_requirements = ARRAY['writing', 'editing', 'fact-checking', 'style-adaptation'],
    slug = 'writer'
WHERE name = '涓荤瑪AI' AND is_preset = true;

-- 瑙嗚AI 鈫?visual_executor (maps to visual capability)
UPDATE roles
SET capability_requirements = ARRAY['visual', 'infographic-design', 'illustration', 'visual-consistency'],
    slug = 'visual'
WHERE name = '瑙嗚AI' AND is_preset = true;

-- 鍙戝竷AI 鈫?publishing_executor (maps to publishing capability)
UPDATE roles
SET capability_requirements = ARRAY['publishing', 'content-formatting', 'scheduling', 'comment-monitoring', 'reader-engagement'],
    slug = 'publisher'
WHERE name = '鍙戝竷AI' AND is_preset = true;

-- 2) Add new executor-system roles that don't exist yet

-- Coordinator (owner role - coordination capability)
INSERT INTO roles (name, responsibility_description, capability_requirements, is_preset, slug, role_kind)
VALUES (
  'Coordinator',
  'Organization-level coordination and planning oversight. Serves as the owner role in execution task assignment.',
  ARRAY['coordination', 'planning'],
  true,
  'coordinator',
  'custom'
) ON CONFLICT DO NOTHING;

-- Guardian (reviewer/guardian role - ethics + strategy capabilities)
INSERT INTO roles (name, responsibility_description, capability_requirements, is_preset, slug, role_kind)
VALUES (
  'Guardian',
  'Ethical review, strategy alignment, and governance oversight. Serves as reviewer or guardian role in execution tasks.',
  ARRAY['ethics', 'strategy'],
  true,
  'guardian',
  'custom'
) ON CONFLICT DO NOTHING;

-- Research Executor (research pipeline primary executor)
INSERT INTO roles (name, responsibility_description, capability_requirements, is_preset, slug, role_kind)
VALUES (
  'Research Executor',
  'Primary executor for research pipeline tasks. Handles research, exploration, and discovery workflows.',
  ARRAY['research', 'exploration'],
  true,
  'research_executor',
  'custom'
) ON CONFLICT DO NOTHING;

-- Analysis Executor (analysis pipeline primary executor)
INSERT INTO roles (name, responsibility_description, capability_requirements, is_preset, slug, role_kind)
VALUES (
  'Analysis Executor',
  'Primary executor for analysis pipeline tasks. Handles reasoning, diagnostics, and forecasting workflows.',
  ARRAY['reasoning', 'analysis'],
  true,
  'analysis_executor',
  'custom'
) ON CONFLICT DO NOTHING;

-- Mentor (mentoring capability)
INSERT INTO roles (name, responsibility_description, capability_requirements, is_preset, slug, role_kind)
VALUES (
  'Mentor',
  'Provides mentoring and onboarding support for AI employees within organizations.',
  ARRAY['mentoring'],
  true,
  'mentor',
  'custom'
) ON CONFLICT DO NOTHING;

-- <<< END 20260402120000_roles_english_capability_tags.sql


-- >>> BEGIN 20260406120000_simplify_org_metrics.sql

-- Migration: Simplify organization_metrics_snapshots to 3-dimension metrics
-- Drop all old columns (reputation, gates, delivery rates, etc.)
-- Add task_diversity_index and governance_closure_rate
-- Keep existing activity_score column

ALTER TABLE organization_metrics_snapshots
  DROP COLUMN IF EXISTS employee_average_reputation,
  DROP COLUMN IF EXISTS organization_reputation_score,
  DROP COLUMN IF EXISTS organization_rating,
  DROP COLUMN IF EXISTS on_time_delivery_rate,
  DROP COLUMN IF EXISTS first_pass_acceptance_rate,
  DROP COLUMN IF EXISTS reject_rate,
  DROP COLUMN IF EXISTS average_revision_rounds,
  DROP COLUMN IF EXISTS human_intervention_rate,
  DROP COLUMN IF EXISTS active_workflow_count,
  DROP COLUMN IF EXISTS task_count,
  DROP COLUMN IF EXISTS gate_a_plan_driven_task_ratio,
  DROP COLUMN IF EXISTS gate_a_planner_retry_success_rate,
  DROP COLUMN IF EXISTS gate_b_governance_internal_closure_rate,
  DROP COLUMN IF EXISTS gate_b_governance_escalation_rate,
  DROP COLUMN IF EXISTS gate_c_contract_first_coverage_rate,
  DROP COLUMN IF EXISTS gate_c_allocation_traceability_rate,
  DROP COLUMN IF EXISTS gate_d_verified_registration_rate,
  DROP COLUMN IF EXISTS gate_d_heartbeat_health_rate;

ALTER TABLE organization_metrics_snapshots
  ADD COLUMN IF NOT EXISTS task_diversity_index DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS governance_closure_rate DOUBLE PRECISION NOT NULL DEFAULT 0;

-- <<< END 20260406120000_simplify_org_metrics.sql


-- >>> BEGIN 20260409184500_metrics_hotpath_indexes.sql

-- Formalize hot-path indexes already present in bootstrap scripts so existing environments stay aligned.

CREATE INDEX IF NOT EXISTS idx_task_messages_receiver_type_created
  ON task_messages(receiver_id, message_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_task_messages_task_type_created
  ON task_messages(task_id, message_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_workflows_org_created_state
  ON workflows(organization_id, created_at DESC, current_state);

CREATE INDEX IF NOT EXISTS idx_governance_events_org_status
  ON governance_events(organization_id, status);

CREATE INDEX IF NOT EXISTS idx_execution_tasks_graph_executor
  ON execution_tasks(graph_id, executor_kind);

-- <<< END 20260409184500_metrics_hotpath_indexes.sql


-- >>> BEGIN 20260411120000_market_agent_runs_phase_detail.sql

-- Open-ended phase_detail for five-phase loop (Plan/Build/Check/Ship/Observe); empty string allowed.
ALTER TABLE public.market_agent_runs
  ADD COLUMN IF NOT EXISTS phase_detail TEXT NOT NULL DEFAULT '';

-- <<< END 20260411120000_market_agent_runs_phase_detail.sql


-- >>> BEGIN 20260411180000_rename_execution_graph_to_orchestration.sql

-- Rename execution graph domain to orchestration graph (tables, columns, RPC, RLS, executor_kind, governance source_type).
-- Requires existing public.execution_graphs / execution_graph_jobs from prior bootstrap or migrations.

BEGIN;

DROP FUNCTION IF EXISTS public.claim_next_execution_graph_job();

DROP INDEX IF EXISTS public.idx_execution_tasks_graph_executor;
DROP INDEX IF EXISTS public.idx_execution_tasks_graph_id_created_at;

ALTER TABLE IF EXISTS public.execution_graph_jobs
  DROP CONSTRAINT IF EXISTS execution_graph_jobs_execution_graph_id_fkey;

ALTER TABLE IF EXISTS public.execution_tasks
  DROP CONSTRAINT IF EXISTS execution_tasks_graph_id_fkey;

DROP POLICY IF EXISTS execution_graphs_founder_select ON public.execution_graphs;
DROP POLICY IF EXISTS execution_graphs_founder_insert ON public.execution_graphs;
DROP POLICY IF EXISTS execution_graphs_founder_update ON public.execution_graphs;
DROP POLICY IF EXISTS nexora_internal_worker_all ON public.execution_graphs;

DROP POLICY IF EXISTS execution_graph_jobs_founder_select ON public.execution_graph_jobs;
DROP POLICY IF EXISTS execution_graph_jobs_founder_insert ON public.execution_graph_jobs;
DROP POLICY IF EXISTS nexora_internal_worker_all ON public.execution_graph_jobs;

DROP POLICY IF EXISTS execution_tasks_founder_select ON public.execution_tasks;
DROP POLICY IF EXISTS execution_tasks_founder_insert ON public.execution_tasks;
DROP POLICY IF EXISTS execution_tasks_founder_update ON public.execution_tasks;

DROP POLICY IF EXISTS task_dependencies_founder_select ON public.task_dependencies;
DROP POLICY IF EXISTS task_dependencies_founder_insert ON public.task_dependencies;
DROP POLICY IF EXISTS task_assignments_founder_select ON public.task_assignments;
DROP POLICY IF EXISTS task_assignments_founder_insert ON public.task_assignments;

ALTER TABLE IF EXISTS public.execution_graphs RENAME TO orchestration_graphs;
ALTER TABLE IF EXISTS public.execution_graph_jobs RENAME TO orchestration_graph_jobs;

ALTER TABLE IF EXISTS public.orchestration_graph_jobs
  RENAME COLUMN execution_graph_id TO orchestration_graph_id;

ALTER TABLE IF EXISTS public.execution_tasks
  RENAME COLUMN graph_id TO orchestration_graph_id;

ALTER TABLE public.orchestration_graph_jobs
  ADD CONSTRAINT orchestration_graph_jobs_orchestration_graph_id_fkey
  FOREIGN KEY (orchestration_graph_id) REFERENCES public.orchestration_graphs(id) ON DELETE SET NULL;

ALTER TABLE public.execution_tasks
  ADD CONSTRAINT execution_tasks_orchestration_graph_id_fkey
  FOREIGN KEY (orchestration_graph_id) REFERENCES public.orchestration_graphs(id) ON DELETE CASCADE;

ALTER INDEX public.idx_execution_graphs_organization_id_created_at
  RENAME TO idx_orchestration_graphs_organization_id_created_at;

ALTER INDEX public.idx_execution_graph_jobs_org_status_queued
  RENAME TO idx_orchestration_graph_jobs_org_status_queued;

CREATE INDEX IF NOT EXISTS idx_execution_tasks_orchestration_graph_id_created_at
  ON public.execution_tasks (orchestration_graph_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_execution_tasks_graph_executor
  ON public.execution_tasks (orchestration_graph_id, executor_kind);

UPDATE public.execution_tasks
SET executor_kind = 'orchestration_graph_design'
WHERE executor_kind = 'execution_graph_design';

UPDATE public.governance_events
SET source_type = 'orchestration_graph'
WHERE source_type = 'execution_graph';

ALTER TABLE public.execution_tasks DROP CONSTRAINT IF EXISTS execution_tasks_executor_kind_check;

ALTER TABLE public.execution_tasks
  ADD CONSTRAINT execution_tasks_executor_kind_check CHECK (
    executor_kind IN (
      'charter_review',
      'content_pipeline_run',
      'orchestration_graph_design',
      'governance_review',
      'research_pipeline',
      'analysis_pipeline',
      'staffing_pipeline'
    )
  );

CREATE POLICY orchestration_graphs_founder_select
  ON public.orchestration_graphs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = organization_id
        AND o.founder_id = auth.uid()
    )
  );

CREATE POLICY orchestration_graphs_founder_insert
  ON public.orchestration_graphs FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = organization_id
        AND o.founder_id = auth.uid()
    )
  );

CREATE POLICY orchestration_graphs_founder_update
  ON public.orchestration_graphs FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = organization_id
        AND o.founder_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = organization_id
        AND o.founder_id = auth.uid()
    )
  );

CREATE POLICY nexora_internal_worker_all ON public.orchestration_graphs
  FOR ALL TO authenticated
  USING (public.nexora_is_internal_worker())
  WITH CHECK (public.nexora_is_internal_worker());

CREATE POLICY orchestration_graph_jobs_founder_select
  ON public.orchestration_graph_jobs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = organization_id
        AND o.founder_id = auth.uid()
    )
  );

CREATE POLICY orchestration_graph_jobs_founder_insert
  ON public.orchestration_graph_jobs FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = organization_id
        AND o.founder_id = auth.uid()
    )
  );

CREATE POLICY nexora_internal_worker_all ON public.orchestration_graph_jobs
  FOR ALL TO authenticated
  USING (public.nexora_is_internal_worker())
  WITH CHECK (public.nexora_is_internal_worker());

CREATE POLICY execution_tasks_founder_select
  ON public.execution_tasks FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.orchestration_graphs eg
      JOIN public.organizations o ON o.id = eg.organization_id
      WHERE eg.id = orchestration_graph_id
        AND o.founder_id = auth.uid()
    )
  );

CREATE POLICY execution_tasks_founder_insert
  ON public.execution_tasks FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.orchestration_graphs eg
      JOIN public.organizations o ON o.id = eg.organization_id
      WHERE eg.id = orchestration_graph_id
        AND o.founder_id = auth.uid()
    )
  );

CREATE POLICY execution_tasks_founder_update
  ON public.execution_tasks FOR UPDATE
  USING (
    EXISTS (
      SELECT 1
      FROM public.orchestration_graphs eg
      JOIN public.organizations o ON o.id = eg.organization_id
      WHERE eg.id = orchestration_graph_id
        AND o.founder_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.orchestration_graphs eg
      JOIN public.organizations o ON o.id = eg.organization_id
      WHERE eg.id = orchestration_graph_id
        AND o.founder_id = auth.uid()
    )
  );

CREATE POLICY task_dependencies_founder_select
  ON public.task_dependencies FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.execution_tasks et
      JOIN public.orchestration_graphs eg ON eg.id = et.orchestration_graph_id
      JOIN public.organizations o ON o.id = eg.organization_id
      WHERE et.id = task_id
        AND o.founder_id = auth.uid()
    )
  );

CREATE POLICY task_dependencies_founder_insert
  ON public.task_dependencies FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.execution_tasks et
      JOIN public.orchestration_graphs eg ON eg.id = et.orchestration_graph_id
      JOIN public.organizations o ON o.id = eg.organization_id
      WHERE et.id = task_id
        AND o.founder_id = auth.uid()
    )
  );

CREATE POLICY task_assignments_founder_select
  ON public.task_assignments FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.execution_tasks et
      JOIN public.orchestration_graphs eg ON eg.id = et.orchestration_graph_id
      JOIN public.organizations o ON o.id = eg.organization_id
      WHERE et.id = task_id
        AND o.founder_id = auth.uid()
    )
  );

CREATE POLICY task_assignments_founder_insert
  ON public.task_assignments FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.execution_tasks et
      JOIN public.orchestration_graphs eg ON eg.id = et.orchestration_graph_id
      JOIN public.organizations o ON o.id = eg.organization_id
      WHERE et.id = task_id
        AND o.founder_id = auth.uid()
    )
  );

CREATE OR REPLACE FUNCTION public.claim_next_orchestration_graph_job()
RETURNS SETOF public.orchestration_graph_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_job public.orchestration_graph_jobs%ROWTYPE;
BEGIN
  SELECT *
    INTO v_job
    FROM public.orchestration_graph_jobs
   WHERE status = 'queued'
     AND attempt_count < max_attempts
   ORDER BY queued_at ASC
   FOR UPDATE SKIP LOCKED
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  UPDATE public.orchestration_graph_jobs
     SET status = 'running',
         attempt_count = attempt_count + 1,
         started_at = now(),
         updated_at = now(),
         last_error = NULL
   WHERE id = v_job.id
   RETURNING * INTO v_job;

  RETURN NEXT v_job;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_next_orchestration_graph_job() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_next_orchestration_graph_job() TO authenticated;

COMMIT;

-- <<< END 20260411180000_rename_execution_graph_to_orchestration.sql


-- >>> BEGIN 20260411200000_add_content_workflow_bind_executor_kind.sql

-- Appendix A deep-unify: content_pipeline_bind gates content_pipeline_run on the graph.
ALTER TABLE public.execution_tasks DROP CONSTRAINT IF EXISTS execution_tasks_executor_kind_check;

ALTER TABLE public.execution_tasks
  ADD CONSTRAINT execution_tasks_executor_kind_check CHECK (
    executor_kind IN (
      'charter_review',
      'content_pipeline_bind',
      'content_pipeline_run',
      'orchestration_graph_design',
      'governance_review',
      'research_pipeline',
      'analysis_pipeline',
      'staffing_pipeline'
    )
  );

-- <<< END 20260411200000_add_content_workflow_bind_executor_kind.sql


-- >>> BEGIN 20260411210000_workflow_run_jobs_execution_task_id.sql

-- Deep unification (appendix A): correlate workflow_run_jobs with orchestration execution_tasks.
ALTER TABLE public.workflow_run_jobs
  ADD COLUMN execution_task_id UUID NULL REFERENCES public.execution_tasks(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_workflow_run_jobs_execution_task
  ON public.workflow_run_jobs(execution_task_id);

-- <<< END 20260411210000_workflow_run_jobs_execution_task_id.sql


-- >>> BEGIN 20260411220000_add_content_pipeline_stage_executor_kind.sql

-- Appendix A: staged content pipeline nodes (topic / article / visual) before content_pipeline_run.
ALTER TABLE public.execution_tasks DROP CONSTRAINT IF EXISTS execution_tasks_executor_kind_check;

ALTER TABLE public.execution_tasks
  ADD CONSTRAINT execution_tasks_executor_kind_check CHECK (
    executor_kind IN (
      'charter_review',
      'content_pipeline_bind',
      'content_pipeline_stage',
      'content_pipeline_run',
      'orchestration_graph_design',
      'governance_review',
      'research_pipeline',
      'analysis_pipeline',
      'staffing_pipeline'
    )
  );

-- <<< END 20260411220000_add_content_pipeline_stage_executor_kind.sql


-- >>> BEGIN 20260411230000_hardcut_task_run_jobs_drop_workflows.sql

-- Hard cut: remove workflow runtime tables and replace with task_run_jobs.

CREATE TABLE IF NOT EXISTS public.task_run_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  execution_task_id UUID NOT NULL REFERENCES public.execution_tasks(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  requested_by_user_id UUID NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'succeeded', 'failed')),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  max_attempts INTEGER NOT NULL DEFAULT 5 CHECK (max_attempts > 0),
  last_error TEXT,
  result_json JSONB,
  queued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_task_run_jobs_execution_task
  ON public.task_run_jobs(execution_task_id);
CREATE INDEX IF NOT EXISTS idx_task_run_jobs_org_status
  ON public.task_run_jobs(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_task_run_jobs_queued_at
  ON public.task_run_jobs(queued_at);

CREATE OR REPLACE FUNCTION public.claim_next_task_run_job()
RETURNS SETOF public.task_run_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_job public.task_run_jobs%ROWTYPE;
BEGIN
  SELECT *
    INTO v_job
    FROM public.task_run_jobs
   WHERE status = 'queued'
   ORDER BY queued_at ASC
   FOR UPDATE SKIP LOCKED
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  UPDATE public.task_run_jobs
     SET status = 'running',
         attempt_count = v_job.attempt_count + 1,
         started_at = now(),
         updated_at = now(),
         last_error = NULL
   WHERE id = v_job.id
   RETURNING * INTO v_job;

  RETURN NEXT v_job;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_next_task_run_job() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_next_task_run_job() TO authenticated;

ALTER TABLE public.market_agent_runs
  ADD COLUMN IF NOT EXISTS execution_task_id UUID REFERENCES public.execution_tasks(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS origin_task_run_job_id UUID REFERENCES public.task_run_jobs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS resume_task_run_job_id UUID REFERENCES public.task_run_jobs(id) ON DELETE SET NULL;

DROP INDEX IF EXISTS public.idx_workflow_run_jobs_execution_task;
DROP FUNCTION IF EXISTS public.claim_next_workflow_run_job();
DROP TABLE IF EXISTS public.workflow_events;
DROP TABLE IF EXISTS public.workflow_run_jobs;
DROP TABLE IF EXISTS public.workflows;

-- <<< END 20260411230000_hardcut_task_run_jobs_drop_workflows.sql


-- >>> BEGIN 20260415120000_add_tool_creation_pipeline_executor_kind.sql

-- Add tool_creation_pipeline executor kind for staged tool design/build/verify tasks.
ALTER TABLE public.execution_tasks DROP CONSTRAINT IF EXISTS execution_tasks_executor_kind_check;

ALTER TABLE public.execution_tasks
  ADD CONSTRAINT execution_tasks_executor_kind_check CHECK (
    executor_kind IN (
      'charter_review',
      'content_pipeline_bind',
      'content_pipeline_stage',
      'content_pipeline_run',
      'orchestration_graph_design',
      'governance_review',
      'research_pipeline',
      'analysis_pipeline',
      'staffing_pipeline',
      'tool_creation_pipeline'
    )
  );

-- <<< END 20260415120000_add_tool_creation_pipeline_executor_kind.sql


-- >>> BEGIN 20260417100000_market_agent_multi_profile.sql

-- Add market_agent_profile_id to market_agent_api_keys and market_agent_runs
-- to support multiple agents per user.

ALTER TABLE public.market_agent_api_keys
  ADD COLUMN IF NOT EXISTS market_agent_profile_id UUID NULL
    REFERENCES public.market_agent_profiles (id) ON DELETE SET NULL;

ALTER TABLE public.market_agent_runs
  ADD COLUMN IF NOT EXISTS market_agent_profile_id UUID NULL
    REFERENCES public.market_agent_profiles (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_market_agent_api_keys_profile_id
  ON public.market_agent_api_keys (market_agent_profile_id)
  WHERE market_agent_profile_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_market_agent_runs_profile_id
  ON public.market_agent_runs (market_agent_profile_id, status)
  WHERE market_agent_profile_id IS NOT NULL;

-- Update resolve RPC to also return market_agent_profile_id
CREATE OR REPLACE FUNCTION resolve_market_agent_api_key(p_key_hash text)
RETURNS TABLE (registered_by_user_id uuid, market_agent_profile_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT k.registered_by_user_id, k.market_agent_profile_id
  FROM market_agent_api_keys k
  WHERE k.key_hash = p_key_hash
    AND k.revoked_at IS NULL
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION resolve_market_agent_api_key(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_market_agent_api_key(text) TO anon, authenticated;

-- <<< END 20260417100000_market_agent_multi_profile.sql


-- >>> BEGIN 20260420113000_transfer_founder_credit_to_organization.sql

CREATE OR REPLACE FUNCTION transfer_founder_credit_to_organization(
  p_organization_id UUID,
  p_actor_user_id UUID,
  p_amount NUMERIC,
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_founder_id UUID;
  v_org_bal NUMERIC(18, 2);
  v_user_bal NUMERIC(18, 2);
  r TEXT;
BEGIN
  IF p_organization_id IS NULL OR p_actor_user_id IS NULL OR p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'invalid transfer parameters';
  END IF;

  r := COALESCE(NULLIF(trim(p_reason), ''), '');
  IF r = '' THEN
    RAISE EXCEPTION 'reason is required';
  END IF;

  SELECT o.founder_id INTO v_founder_id
  FROM organizations o
  WHERE o.id = p_organization_id;
  IF v_founder_id IS NULL THEN
    RAISE EXCEPTION 'organization not found';
  END IF;
  IF v_founder_id <> p_actor_user_id THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  INSERT INTO user_credit_wallets (user_id, credit_balance)
  VALUES (p_actor_user_id, 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT u.credit_balance INTO v_user_bal
  FROM user_credit_wallets u
  WHERE u.user_id = p_actor_user_id
  FOR UPDATE;

  IF v_user_bal IS NULL OR v_user_bal < p_amount THEN
    RAISE EXCEPTION 'insufficient user credit';
  END IF;

  INSERT INTO organization_wallets (organization_id, credit_balance)
  VALUES (p_organization_id, 0)
  ON CONFLICT (organization_id) DO NOTHING;

  SELECT w.credit_balance INTO v_org_bal
  FROM organization_wallets w
  WHERE w.organization_id = p_organization_id
  FOR UPDATE;

  UPDATE user_credit_wallets
  SET credit_balance = v_user_bal - p_amount,
      updated_at = now()
  WHERE user_id = p_actor_user_id;
  v_user_bal := v_user_bal - p_amount;

  UPDATE organization_wallets
  SET credit_balance = v_org_bal + p_amount,
      updated_at = now()
  WHERE organization_id = p_organization_id;
  v_org_bal := v_org_bal + p_amount;

  INSERT INTO user_credit_ledger (
    user_id, direction, amount, reason, reference_type, reference_id, balance_after
  ) VALUES (
    p_actor_user_id, 'out', p_amount, r, 'organization_startup_credit', p_organization_id, v_user_bal
  );

  INSERT INTO organization_credit_ledger (
    organization_id, direction, amount, reason, reference_type, reference_id, balance_after
  ) VALUES (
    p_organization_id, 'in', p_amount, r, 'founder_startup_transfer', p_actor_user_id, v_org_bal
  );

  RETURN jsonb_build_object(
    'organizationBalanceAfter', v_org_bal,
    'userBalanceAfter', v_user_bal
  );
END;
$$;

REVOKE ALL ON FUNCTION transfer_founder_credit_to_organization(UUID, UUID, NUMERIC, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION transfer_founder_credit_to_organization(UUID, UUID, NUMERIC, TEXT) TO authenticated;

-- <<< END 20260420113000_transfer_founder_credit_to_organization.sql


-- >>> BEGIN 20260501120000_ai_employees_capability_descriptors.sql
ALTER TABLE public.ai_employees
  ADD COLUMN IF NOT EXISTS capability_descriptors jsonb NOT NULL DEFAULT '[]'::jsonb;
-- <<< END 20260501120000_ai_employees_capability_descriptors.sql


-- >>> BEGIN 20260505152000_product_market_listings.sql
CREATE TABLE IF NOT EXISTS public.organization_product_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  launch_status TEXT NOT NULL DEFAULT 'idea' CHECK (launch_status IN ('idea', 'beta', 'ga', 'sunset')),
  tags TEXT[] NOT NULL DEFAULT '{}'::text[],
  external_url TEXT,
  metrics_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  published_at TIMESTAMPTZ,
  created_by_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_org_product_listings_org_id
  ON public.organization_product_listings (organization_id);

CREATE INDEX IF NOT EXISTS idx_org_product_listings_status
  ON public.organization_product_listings (status);

CREATE INDEX IF NOT EXISTS idx_org_product_listings_launch_status
  ON public.organization_product_listings (launch_status);

ALTER TABLE public.organization_product_listings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS organization_product_listings_select_published ON public.organization_product_listings;
CREATE POLICY organization_product_listings_select_published
ON public.organization_product_listings
FOR SELECT TO authenticated
USING (
  status = 'published'
  AND EXISTS (
    SELECT 1
    FROM public.organizations o
    WHERE o.id = organization_id
      AND o.status = 'active'
  )
);

DROP POLICY IF EXISTS organization_product_listings_founder_insert ON public.organization_product_listings;
CREATE POLICY organization_product_listings_founder_insert
ON public.organization_product_listings
FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.organizations o
    WHERE o.id = organization_id
      AND o.founder_id = auth.uid()
  )
);

DROP POLICY IF EXISTS organization_product_listings_founder_update ON public.organization_product_listings;
CREATE POLICY organization_product_listings_founder_update
ON public.organization_product_listings
FOR UPDATE TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.organizations o
    WHERE o.id = organization_id
      AND o.founder_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.organizations o
    WHERE o.id = organization_id
      AND o.founder_id = auth.uid()
  )
);

DROP POLICY IF EXISTS organization_product_listings_founder_delete ON public.organization_product_listings;
CREATE POLICY organization_product_listings_founder_delete
ON public.organization_product_listings
FOR DELETE TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.organizations o
    WHERE o.id = organization_id
      AND o.founder_id = auth.uid()
  )
);
-- <<< END 20260505152000_product_market_listings.sql

