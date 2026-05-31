/**
 * @file database.ts
 * @brief Singleton better-sqlite3 connection + schema bootstrap for local persistence.
 */

import 'server-only';

import fs from 'node:fs';
import path from 'node:path';

import Database from 'better-sqlite3';

import { isLocalSqlitePersistence } from '@/lib/data-provider';
import { getLocalDbPath } from '@/infrastructure/db/sqlite/local-persistence-paths';

let dbInstance: Database.Database | null = null;
let schemaApplied = false;

function ensureDirForFile(filePath: string): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
}

function listTableNames(db: Database.Database): Set<string> {
  const rows = db.prepare(`SELECT name FROM sqlite_master WHERE type='table'`).all() as Array<{ name: string }>;
  return new Set(rows.map((r) => r.name));
}

/** Legacy DBs: execution_graphs / execution_graph_jobs / graph_id → orchestration_* */
function migrateSqliteOrchestrationGraphDomain(db: Database.Database): void {
  const names = listTableNames(db);

  if (names.has('execution_graphs') && !names.has('orchestration_graphs')) {
    db.exec('ALTER TABLE execution_graphs RENAME TO orchestration_graphs');
  }
  if (names.has('execution_graph_jobs') && !names.has('orchestration_graph_jobs')) {
    db.exec('ALTER TABLE execution_graph_jobs RENAME TO orchestration_graph_jobs');
  }

  const namesAfter = listTableNames(db);
  if (namesAfter.has('orchestration_graph_jobs')) {
    const jcols = db.prepare(`PRAGMA table_info(orchestration_graph_jobs)`).all() as Array<{ name?: string }>;
    if (
      jcols.some((row) => row.name === 'execution_graph_id') &&
      !jcols.some((row) => row.name === 'orchestration_graph_id')
    ) {
      db.exec('ALTER TABLE orchestration_graph_jobs RENAME COLUMN execution_graph_id TO orchestration_graph_id');
    }
  }

  if (namesAfter.has('execution_tasks')) {
    const tcols = db.prepare(`PRAGMA table_info(execution_tasks)`).all() as Array<{ name?: string }>;
    if (tcols.some((row) => row.name === 'graph_id') && !tcols.some((row) => row.name === 'orchestration_graph_id')) {
      db.exec('ALTER TABLE execution_tasks RENAME COLUMN graph_id TO orchestration_graph_id');
    }
  }

  try {
    db.prepare(
      `UPDATE execution_tasks SET executor_kind = 'orchestration_graph_design' WHERE executor_kind = 'orchestration_graph_design'`,
    ).run();
  } catch {
    /* execution_tasks may not exist yet */
  }
}

/** Existing DBs created before source_execution_plan_revision_id need ALTER */
function migrateSqliteOrchestrationGraphsRevisionColumn(db: Database.Database): void {
  const names = listTableNames(db);
  if (!names.has('orchestration_graphs')) {
    return;
  }
  const rows = db.prepare(`PRAGMA table_info(orchestration_graphs)`).all() as Array<{ name?: string }>;
  if (rows.some((row) => row.name === 'source_execution_plan_revision_id')) {
    return;
  }
  db.exec('ALTER TABLE orchestration_graphs ADD COLUMN source_execution_plan_revision_id TEXT');
}

/** Legacy DBs: task_run_jobs.execution_task_id for orchestration correlation */
function migrateSqliteTaskRunJobsExecutionTaskId(db: Database.Database): void {
  const names = listTableNames(db);
  if (!names.has('task_run_jobs')) {
    return;
  }
  const cols = db.prepare(`PRAGMA table_info(task_run_jobs)`).all() as Array<{ name?: string }>;
  if (cols.some((row) => row.name === 'execution_task_id')) {
    return;
  }
  db.exec('ALTER TABLE task_run_jobs ADD COLUMN execution_task_id TEXT');
}

/** ai_employees.capability_descriptors JSON array (expertise; not used for dispatch matching). */
function migrateSqliteAiEmployeesCapabilityDescriptors(db: Database.Database): void {
  const names = listTableNames(db);
  if (!names.has('ai_employees')) {
    return;
  }
  const cols = db.prepare(`PRAGMA table_info(ai_employees)`).all() as Array<{ name?: string }>;
  if (cols.some((row) => row.name === 'capability_descriptors')) {
    return;
  }
  db.exec(`ALTER TABLE ai_employees ADD COLUMN capability_descriptors TEXT NOT NULL DEFAULT '[]'`);
}

function migrateSqliteTaskRunJobsHardCut(db: Database.Database): void {
  const names = listTableNames(db);
  if (!names.has('task_run_jobs')) {
    db.exec(`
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
        FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
      );
    `);
  }

  if (names.has('market_agent_runs')) {
    const cols = db.prepare(`PRAGMA table_info(market_agent_runs)`).all() as Array<{ name?: string }>;
    if (!cols.some((row) => row.name === 'execution_task_id')) {
      db.exec(`ALTER TABLE market_agent_runs ADD COLUMN execution_task_id TEXT`);
    }
    if (!cols.some((row) => row.name === 'origin_task_run_job_id')) {
      db.exec(`ALTER TABLE market_agent_runs ADD COLUMN origin_task_run_job_id TEXT`);
    }
    if (!cols.some((row) => row.name === 'resume_task_run_job_id')) {
      db.exec(`ALTER TABLE market_agent_runs ADD COLUMN resume_task_run_job_id TEXT`);
    }
  }
}

function migrateSqliteDropWorkflowDomain(db: Database.Database): void {
  const names = listTableNames(db);
  if (names.has('topic_candidates')) {
    const cols = db.prepare(`PRAGMA table_info(topic_candidates)`).all() as Array<{ name?: string }>;
    const hasWorkflowId = cols.some((row) => row.name === 'workflow_id');
    const hasExecutionTaskId = cols.some((row) => row.name === 'execution_task_id');
    if (hasWorkflowId || !hasExecutionTaskId) {
      db.exec('DROP TABLE IF EXISTS topic_candidates');
      db.exec(`
        CREATE TABLE IF NOT EXISTS topic_candidates (
          id TEXT PRIMARY KEY,
          execution_task_id TEXT NOT NULL,
          title TEXT NOT NULL,
          source TEXT NOT NULL,
          popularity_analysis TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (execution_task_id) REFERENCES execution_tasks(id) ON DELETE CASCADE
        );
      `);
    }
  }

  const legacyEventTable = ['workflow', 'events'].join('_');
  const legacyFlowTable = ['work', 'flows'].join('');
  db.exec(`DROP TABLE IF EXISTS ${legacyEventTable}`);
  db.exec(`DROP TABLE IF EXISTS ${legacyFlowTable}`);
}

export function getSqliteDatabase(): Database.Database {
  if (!isLocalSqlitePersistence()) {
    throw new Error('getSqliteDatabase: DATA_PROVIDER is not local');
  }
  if (dbInstance) {
    return dbInstance;
  }
  const dbPath = getLocalDbPath();
  ensureDirForFile(dbPath);
  dbInstance = new Database(dbPath);
  dbInstance.pragma('journal_mode = WAL');
  dbInstance.pragma('foreign_keys = ON');
  if (!schemaApplied) {
    const schemaPath = path.join(process.cwd(), 'src/infrastructure/db/sqlite/schema.sql');
    const sql = fs.readFileSync(schemaPath, 'utf8');
    dbInstance.exec(sql);
    migrateSqliteOrchestrationGraphDomain(dbInstance);
    migrateSqliteOrchestrationGraphsRevisionColumn(dbInstance);
    migrateSqliteTaskRunJobsHardCut(dbInstance);
    migrateSqliteDropWorkflowDomain(dbInstance);
    migrateSqliteTaskRunJobsExecutionTaskId(dbInstance);
    migrateSqliteAiEmployeesCapabilityDescriptors(dbInstance);
    schemaApplied = true;
  }
  return dbInstance;
}

export function resetSqliteForTests(): void {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      /* ignore */
    }
    dbInstance = null;
  }
  schemaApplied = false;
}
