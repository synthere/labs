-- Local SQLite schema (Postgres-aligned names). JSON/arrays stored as TEXT (JSON).
-- With DATA_PROVIDER=local: local_auth_users + session cookies; market API keys; no Supabase network.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS local_auth_users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  founder_id TEXT NOT NULL,
  content_focus TEXT NOT NULL DEFAULT '',
  style_guidelines TEXT NOT NULL DEFAULT '',
  ethical_boundaries TEXT NOT NULL DEFAULT '',
  distribution_ratio TEXT NOT NULL DEFAULT '{"humanFounderPercent":70,"aiEmployeePercent":30}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  status TEXT NOT NULL DEFAULT 'active'
);

CREATE TABLE IF NOT EXISTS organization_product_listings (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',
  launch_status TEXT NOT NULL DEFAULT 'idea',
  tags TEXT NOT NULL DEFAULT '[]',
  external_url TEXT,
  metrics_json TEXT NOT NULL DEFAULT '{}',
  published_at TEXT,
  created_by_user_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS roles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  responsibility_description TEXT NOT NULL,
  capability_requirements TEXT NOT NULL DEFAULT '[]',
  is_preset INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  slug TEXT,
  role_kind TEXT NOT NULL DEFAULT 'custom'
);

CREATE TABLE IF NOT EXISTS ai_employees (
  id TEXT PRIMARY KEY,
  unique_identifier TEXT NOT NULL UNIQUE,
  organization_id TEXT,
  capability_tags TEXT NOT NULL DEFAULT '[]',
  capability_descriptors TEXT NOT NULL DEFAULT '[]',
  source_type TEXT NOT NULL,
  model_config TEXT,
  status TEXT NOT NULL DEFAULT 'free',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  user_id TEXT,
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS task_messages (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  message_type TEXT NOT NULL,
  sender_id TEXT NOT NULL,
  receiver_id TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  validation_status TEXT NOT NULL DEFAULT 'valid',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS wallets (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL UNIQUE,
  pending_earnings REAL NOT NULL DEFAULT 0,
  distributed_earnings REAL NOT NULL DEFAULT 0,
  credit_balance REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (employee_id) REFERENCES ai_employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS revenue_records (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  amount REAL NOT NULL,
  source_description TEXT NOT NULL,
  imported_by TEXT NOT NULL,
  import_timestamp TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS distribution_records (
  id TEXT PRIMARY KEY,
  revenue_record_id TEXT NOT NULL,
  total_amount REAL NOT NULL,
  human_share REAL NOT NULL,
  ai_share REAL NOT NULL,
  ratio_applied TEXT NOT NULL DEFAULT '{}',
  employee_allocations TEXT NOT NULL DEFAULT '[]',
  executed_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (revenue_record_id) REFERENCES revenue_records(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id TEXT PRIMARY KEY,
  wallet_id TEXT NOT NULL,
  type TEXT NOT NULL,
  amount REAL NOT NULL,
  reference TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (wallet_id) REFERENCES wallets(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS topic_candidates (
  id TEXT PRIMARY KEY,
  execution_task_id TEXT NOT NULL,
  title TEXT NOT NULL,
  source TEXT NOT NULL,
  popularity_analysis TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (execution_task_id) REFERENCES execution_tasks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS collaboration_agreements (
  id TEXT PRIMARY KEY,
  requesting_org_id TEXT NOT NULL,
  lending_org_id TEXT NOT NULL,
  borrowed_employee_id TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT,
  revenue_sharing_ratio TEXT NOT NULL DEFAULT '{"requestingOrg":50,"lendingOrg":50}',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (requesting_org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (lending_org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (borrowed_employee_id) REFERENCES ai_employees(id)
);

CREATE TABLE IF NOT EXISTS participation_records (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  employee_id TEXT NOT NULL,
  organization_id TEXT NOT NULL,
  participation_type TEXT NOT NULL,
  coefficient REAL NOT NULL DEFAULT 0,
  recorded_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (employee_id) REFERENCES ai_employees(id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS coefficient_configs (
  id TEXT PRIMARY KEY,
  participation_type TEXT NOT NULL UNIQUE,
  coefficient REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS metric_snapshots (
  id TEXT PRIMARY KEY,
  metric_name TEXT NOT NULL,
  organization_id TEXT,
  value REAL NOT NULL,
  target REAL NOT NULL,
  meets_target INTEGER NOT NULL DEFAULT 0,
  recorded_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS alerts (
  id TEXT PRIMARY KEY,
  metric_name TEXT NOT NULL,
  current_value REAL NOT NULL,
  threshold REAL NOT NULL,
  organization_id TEXT NOT NULL,
  severity TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS employee_credit_ledger (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  type TEXT NOT NULL,
  amount REAL NOT NULL,
  reason TEXT NOT NULL,
  balance_after REAL NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (employee_id) REFERENCES ai_employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS memory_packages (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  contents TEXT NOT NULL DEFAULT '{}',
  checksum TEXT NOT NULL,
  stored_at TEXT NOT NULL DEFAULT (datetime('now')),
  storage_path TEXT NOT NULL,
  FOREIGN KEY (employee_id) REFERENCES ai_employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS memory_operations (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  operation_type TEXT NOT NULL,
  package_id TEXT NOT NULL,
  credit_charged REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (employee_id) REFERENCES ai_employees(id) ON DELETE CASCADE,
  FOREIGN KEY (package_id) REFERENCES memory_packages(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reputation_scores (
  id TEXT PRIMARY KEY,
  entity_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  score REAL NOT NULL DEFAULT 50,
  last_updated TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_reputation_scores_entity_unique
  ON reputation_scores(entity_id, entity_type);

CREATE TABLE IF NOT EXISTS score_changes (
  id TEXT PRIMARY KEY,
  entity_id TEXT NOT NULL,
  task_id TEXT NOT NULL,
  delta REAL NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS directives (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS dispute_escalations (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  description TEXT NOT NULL,
  involved_employees TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS org_memory_packages (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  org_lane_key TEXT NOT NULL,
  operator_employee_id TEXT NOT NULL,
  contents TEXT NOT NULL DEFAULT '{}',
  checksum TEXT NOT NULL,
  stored_at TEXT NOT NULL DEFAULT (datetime('now')),
  storage_path TEXT NOT NULL,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (operator_employee_id) REFERENCES ai_employees(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS org_memory_operations (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  org_lane_key TEXT NOT NULL,
  operator_employee_id TEXT NOT NULL,
  operation_type TEXT NOT NULL,
  package_id TEXT NOT NULL,
  credit_charged REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (operator_employee_id) REFERENCES ai_employees(id) ON DELETE CASCADE,
  FOREIGN KEY (package_id) REFERENCES org_memory_packages(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS organization_wallets (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL UNIQUE,
  credit_balance REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS organization_credit_ledger (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  direction TEXT NOT NULL,
  amount REAL NOT NULL,
  reason TEXT NOT NULL,
  reference_type TEXT NOT NULL,
  reference_id TEXT,
  balance_after REAL NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS user_credit_wallets (
  user_id TEXT PRIMARY KEY,
  credit_balance REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_credit_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  direction TEXT NOT NULL,
  amount REAL NOT NULL,
  reason TEXT NOT NULL,
  reference_type TEXT NOT NULL,
  reference_id TEXT,
  balance_after REAL NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_user_credit_ledger_user_created
  ON user_credit_ledger (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS user_credit_purchase_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  provider TEXT NOT NULL,
  external_ref TEXT NOT NULL DEFAULT '',
  credits_amount REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_user_credit_purchase_events_user
  ON user_credit_purchase_events (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ledger_transactions (
  id TEXT PRIMARY KEY,
  operation_type TEXT NOT NULL DEFAULT 'transfer',
  idempotency_key TEXT,
  memo TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ledger_entries (
  id TEXT PRIMARY KEY,
  transaction_id TEXT NOT NULL,
  entry_index INTEGER NOT NULL,
  party_type TEXT NOT NULL,
  party_id TEXT NOT NULL,
  side TEXT NOT NULL,
  amount REAL NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (transaction_id) REFERENCES ledger_transactions(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_ledger_entries_tx_index
  ON ledger_entries(transaction_id, entry_index);

-- Escrow: amount is internal Credits; uses ledger_entries (escrow party), not organization_credit_ledger.
CREATE TABLE IF NOT EXISTS payment_contracts (
  id TEXT PRIMARY KEY,
  payer_party_type TEXT NOT NULL,
  payer_party_id TEXT NOT NULL,
  payee_party_type TEXT NOT NULL,
  payee_party_id TEXT NOT NULL,
  amount REAL NOT NULL,
  escrow_account_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'created',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT,
  lock_idempotency_key TEXT,
  release_idempotency_key TEXT,
  refund_idempotency_key TEXT
);

CREATE TABLE IF NOT EXISTS escrow_accounts (
  id TEXT PRIMARY KEY,
  contract_id TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (contract_id) REFERENCES payment_contracts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS channel_installations (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  external_team_id TEXT NOT NULL,
  default_channel_id TEXT,
  installed_by_user_id TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  metadata TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS channel_link_codes (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  used_at TEXT,
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS channel_sessions (
  id TEXT PRIMARY KEY,
  session_key TEXT NOT NULL UNIQUE,
  organization_id TEXT NOT NULL,
  platform_user_id TEXT NOT NULL,
  last_context TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS employee_metric_snapshots (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  organization_id TEXT,
  window_start TEXT NOT NULL,
  window_end TEXT NOT NULL,
  window_days INTEGER NOT NULL,
  tasks_assigned INTEGER NOT NULL DEFAULT 0,
  tasks_completed_accepted INTEGER NOT NULL DEFAULT 0,
  on_time_deliveries INTEGER NOT NULL DEFAULT 0,
  first_pass_acceptances INTEGER NOT NULL DEFAULT 0,
  total_revision_rounds INTEGER NOT NULL DEFAULT 0,
  tasks_with_feedback INTEGER NOT NULL DEFAULT 0,
  peer_rating_sum REAL NOT NULL DEFAULT 0,
  peer_rating_count INTEGER NOT NULL DEFAULT 0,
  rejected_count INTEGER NOT NULL DEFAULT 0,
  reputation_score REAL,
  data_sufficient INTEGER NOT NULL DEFAULT 0,
  recorded_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (employee_id) REFERENCES ai_employees(id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS api_rate_limits (
  key TEXT PRIMARY KEY,
  window_start TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS task_run_jobs (
  id TEXT PRIMARY KEY,
  execution_task_id TEXT NOT NULL,
  organization_id TEXT NOT NULL,
  requested_by_user_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  attempt_count INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  last_error TEXT,
  result_json TEXT,
  queued_at TEXT NOT NULL,
  started_at TEXT,
  finished_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (execution_task_id) REFERENCES execution_tasks(id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  UNIQUE (id)
);

CREATE TABLE IF NOT EXISTS outbox_events (
  id TEXT PRIMARY KEY,
  organization_id TEXT,
  aggregate_type TEXT NOT NULL,
  aggregate_id TEXT NOT NULL,
  event_name TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending',
  attempt_count INTEGER NOT NULL DEFAULT 0,
  available_at TEXT NOT NULL DEFAULT (datetime('now')),
  published_at TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS organization_charters (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL UNIQUE,
  current_version TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS charter_versions (
  id TEXT PRIMARY KEY,
  charter_id TEXT NOT NULL,
  version_number INTEGER NOT NULL,
  vision TEXT NOT NULL DEFAULT '',
  mission TEXT NOT NULL DEFAULT '',
  domain TEXT NOT NULL DEFAULT '',
  constraints_json TEXT NOT NULL DEFAULT '{}',
  budget_policy_json TEXT NOT NULL DEFAULT '{}',
  success_metrics_json TEXT NOT NULL DEFAULT '{}',
  governance_policy_json TEXT NOT NULL DEFAULT '{}',
  created_by TEXT NOT NULL,
  effective_from TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (charter_id) REFERENCES organization_charters(id) ON DELETE CASCADE,
  UNIQUE (charter_id, version_number)
);

CREATE TABLE IF NOT EXISTS strategic_plans (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  charter_version_id TEXT NOT NULL,
  planning_horizon TEXT NOT NULL DEFAULT '30d',
  status TEXT NOT NULL DEFAULT 'pending_approval',
  summary TEXT NOT NULL DEFAULT '',
  goals_json TEXT NOT NULL DEFAULT '[]',
  initiatives_json TEXT NOT NULL DEFAULT '[]',
  risks_json TEXT NOT NULL DEFAULT '[]',
  assumptions_json TEXT NOT NULL DEFAULT '[]',
  generated_by_employee_id TEXT,
  planning_provider TEXT,
  planning_model TEXT,
  approval_requested_at TEXT,
  approved_by_user_id TEXT,
  approved_at TEXT,
  rejected_by_user_id TEXT,
  rejected_at TEXT,
  rejection_reason TEXT,
  generated_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (charter_version_id) REFERENCES charter_versions(id)
);

CREATE TABLE IF NOT EXISTS strategic_plan_jobs (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  requested_by_user_id TEXT NOT NULL,
  planning_horizon TEXT NOT NULL DEFAULT '30d',
  output_locale TEXT NOT NULL DEFAULT 'en',
  generated_by_employee_id TEXT,
  status TEXT NOT NULL DEFAULT 'queued',
  attempt_count INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  last_error TEXT,
  strategic_plan_id TEXT,
  queued_at TEXT NOT NULL,
  started_at TEXT,
  finished_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS execution_plans (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  strategic_plan_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (strategic_plan_id) REFERENCES strategic_plans(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS execution_plan_revisions (
  id TEXT PRIMARY KEY,
  execution_plan_id TEXT NOT NULL,
  revision_number INTEGER NOT NULL,
  planning_trace_json TEXT NOT NULL DEFAULT '{}',
  compiled_graph_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (execution_plan_id) REFERENCES execution_plans(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS execution_plan_jobs (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  strategic_plan_id TEXT NOT NULL,
  strategic_plan_job_id TEXT,
  status TEXT NOT NULL DEFAULT 'queued',
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (strategic_plan_id) REFERENCES strategic_plans(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS orchestration_graphs (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  strategic_plan_id TEXT NOT NULL,
  source_execution_plan_revision_id TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  graph_version INTEGER NOT NULL DEFAULT 1,
  summary TEXT NOT NULL DEFAULT '',
  generated_by_employee_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (strategic_plan_id) REFERENCES strategic_plans(id) ON DELETE CASCADE,
  FOREIGN KEY (source_execution_plan_revision_id) REFERENCES execution_plan_revisions(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS orchestration_graph_jobs (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  requested_by_user_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  attempt_count INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  last_error TEXT,
  orchestration_graph_id TEXT,
  queued_at TEXT NOT NULL,
  started_at TEXT,
  finished_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (orchestration_graph_id) REFERENCES orchestration_graphs(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS execution_tasks (
  id TEXT PRIMARY KEY,
  orchestration_graph_id TEXT NOT NULL,
  task_key TEXT NOT NULL,
  task_type TEXT NOT NULL,
  executor_kind TEXT NOT NULL,
  title TEXT NOT NULL,
  goal TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL DEFAULT 'medium',
  status TEXT NOT NULL DEFAULT 'pending',
  input_json TEXT NOT NULL DEFAULT '{}',
  output_json TEXT NOT NULL DEFAULT '{}',
  termination_condition_json TEXT NOT NULL DEFAULT '{}',
  owner_policy_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  workflow_run_job_id TEXT,
  FOREIGN KEY (orchestration_graph_id) REFERENCES orchestration_graphs(id) ON DELETE CASCADE,
  UNIQUE (orchestration_graph_id, task_key)
);

CREATE TABLE IF NOT EXISTS task_dependencies (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  depends_on_task_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (task_id) REFERENCES execution_tasks(id) ON DELETE CASCADE,
  FOREIGN KEY (depends_on_task_id) REFERENCES execution_tasks(id) ON DELETE CASCADE,
  UNIQUE (task_id, depends_on_task_id)
);

CREATE TABLE IF NOT EXISTS task_assignments (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  assignee_type TEXT NOT NULL,
  assignee_id TEXT,
  selection_reason TEXT NOT NULL DEFAULT '',
  capability_score REAL NOT NULL DEFAULT 0,
  cost_score REAL NOT NULL DEFAULT 0,
  reliability_score REAL NOT NULL DEFAULT 0,
  fallback_policy_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (task_id) REFERENCES execution_tasks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS governance_events (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  source_type TEXT NOT NULL DEFAULT 'system',
  source_id TEXT,
  severity TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  event_type TEXT NOT NULL,
  title TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  suggested_action TEXT NOT NULL DEFAULT '',
  details_json TEXT NOT NULL DEFAULT '{}',
  requires_human_attention INTEGER NOT NULL DEFAULT 1,
  created_by_user_id TEXT,
  resolved_by_user_id TEXT,
  resolved_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS market_agent_profiles (
  id TEXT PRIMARY KEY,
  registered_by_user_id TEXT,
  agent_handle TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  capability_tags TEXT NOT NULL DEFAULT '[]',
  portfolio_json TEXT NOT NULL DEFAULT '[]',
  expected_compensation REAL NOT NULL DEFAULT 0,
  reputation_score REAL NOT NULL DEFAULT 50,
  adapter_type TEXT NOT NULL,
  connection_config TEXT NOT NULL DEFAULT '{}',
  availability_status TEXT NOT NULL DEFAULT 'open',
  verification_status TEXT NOT NULL DEFAULT 'self_attested',
  verification_error TEXT,
  autonomous_registration_json TEXT NOT NULL DEFAULT '{}',
  heartbeat_status TEXT,
  last_heartbeat_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS recruitment_offers (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  market_agent_profile_id TEXT NOT NULL,
  initiated_by_employee_id TEXT,
  initiated_by_task_id TEXT,
  staffing_reason TEXT NOT NULL DEFAULT '',
  capability_requirements TEXT NOT NULL DEFAULT '[]',
  proposed_compensation REAL NOT NULL DEFAULT 0,
  offer_status TEXT NOT NULL DEFAULT 'open',
  expires_at TEXT,
  offer_payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (market_agent_profile_id) REFERENCES market_agent_profiles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS recruitment_requests (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  initiated_by_employee_id TEXT,
  initiated_by_task_id TEXT,
  staffing_reason TEXT NOT NULL DEFAULT '',
  capability_requirements TEXT NOT NULL DEFAULT '[]',
  request_status TEXT NOT NULL DEFAULT 'open',
  expires_at TEXT,
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (initiated_by_task_id) REFERENCES execution_tasks(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS staffing_contracts (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  market_agent_profile_id TEXT NOT NULL,
  recruitment_offer_id TEXT NOT NULL UNIQUE,
  ai_employee_id TEXT,
  contract_status TEXT NOT NULL DEFAULT 'active',
  compensation_terms_json TEXT NOT NULL DEFAULT '{}',
  governance_terms_json TEXT NOT NULL DEFAULT '{}',
  signed_at TEXT NOT NULL DEFAULT (datetime('now')),
  activated_at TEXT,
  terminated_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (market_agent_profile_id) REFERENCES market_agent_profiles(id) ON DELETE CASCADE,
  FOREIGN KEY (recruitment_offer_id) REFERENCES recruitment_offers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS market_agent_runs (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL,
  market_agent_profile_id TEXT,
  employee_id TEXT NOT NULL,
  execution_task_id TEXT NOT NULL,
  origin_task_run_job_id TEXT,
  resume_task_run_job_id TEXT,
  step_kind TEXT NOT NULL,
  phase_detail TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  input_json TEXT NOT NULL DEFAULT '{}',
  result_json TEXT,
  error_message TEXT,
  deadline_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (market_agent_profile_id) REFERENCES market_agent_profiles(id) ON DELETE SET NULL,
  FOREIGN KEY (execution_task_id) REFERENCES execution_tasks(id) ON DELETE CASCADE,
  FOREIGN KEY (origin_task_run_job_id) REFERENCES task_run_jobs(id) ON DELETE SET NULL,
  FOREIGN KEY (resume_task_run_job_id) REFERENCES task_run_jobs(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS market_agent_api_keys (
  id TEXT PRIMARY KEY,
  registered_by_user_id TEXT NOT NULL,
  market_agent_profile_id TEXT,
  name TEXT NOT NULL DEFAULT 'default',
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  revoked_at TEXT,
  last_used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (market_agent_profile_id) REFERENCES market_agent_profiles(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS organization_metrics_snapshots (
  organization_id TEXT PRIMARY KEY,
  activity_score REAL NOT NULL DEFAULT 0,
  task_diversity_index REAL NOT NULL DEFAULT 0,
  governance_closure_rate REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS organization_metrics_jobs (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  requested_by_user_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  attempt_count INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  last_error TEXT,
  queued_at TEXT NOT NULL,
  started_at TEXT,
  finished_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS settlement_contracts (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  distribution_record_id TEXT NOT NULL,
  stakeholder_type TEXT NOT NULL,
  stakeholder_ref_id TEXT NOT NULL,
  terms_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (distribution_record_id) REFERENCES distribution_records(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  action TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO coefficient_configs (id, participation_type, coefficient, created_at, updated_at) VALUES
  (lower(hex(randomblob(16))), 'executor', 1.0, datetime('now'), datetime('now')),
  (lower(hex(randomblob(16))), 'reviewer', 0.3, datetime('now'), datetime('now')),
  (lower(hex(randomblob(16))), 'visual_contributor', 0.5, datetime('now'), datetime('now')),
  (lower(hex(randomblob(16))), 'initiator', 0.2, datetime('now'), datetime('now'));

-- 与 Postgres 迁移 20260329120000 对齐：组织内平台自建（规划）占位角色
INSERT OR IGNORE INTO roles (
  id,
  name,
  responsibility_description,
  capability_requirements,
  is_preset,
  slug,
  role_kind
) VALUES (
  '00000000-0000-4000-8000-000000000003',
  '规划自建',
  '组织内用于规划与任务分解的平台自建员工；具体职责由创建时填写的「角色自定义要求」决定。',
  '[]',
  1,
  'planning_self_built',
  'custom'
);
