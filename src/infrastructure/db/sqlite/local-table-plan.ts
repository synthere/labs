/**
 * @file local-table-plan.ts
 * @brief JSON-serializable table query plan for local SQLite (server API + browser proxy).
 */

/** Single filter clause (matches SqliteQueryBuilder chain). */
export type LocalTablePlanFilter =
  | { k: 'eq'; col: string; val: unknown }
  | { k: 'neq'; col: string; val: unknown }
  | { k: 'in'; col: string; vals: unknown[] }
  | { k: 'gte'; col: string; val: unknown }
  | { k: 'lte'; col: string; val: unknown }
  | { k: 'is'; col: string; val: null | boolean }
  | { k: 'or'; parts: string }
  | { k: 'contains'; col: string; vals: string[] };

export type LocalTablePlanOrderSpec = { col: string; ascending: boolean };

export type LocalTablePlanOp =
  | 'pending'
  | 'select'
  | 'insert'
  | 'update'
  | 'delete'
  | 'upsert';

export type LocalTablePlanResultMode = 'array' | 'single' | 'maybe';

/**
 * Snapshot of SqliteQueryBuilder state for executeLocalTablePlan.
 */
export interface LocalTablePlan {
  table: string;
  op: LocalTablePlanOp;
  filters: LocalTablePlanFilter[];
  orders: LocalTablePlanOrderSpec[];
  limitN: number | null;
  selectCols: string;
  countHead: boolean;
  insertRows: Record<string, unknown>[];
  updatePayload: Record<string, unknown> | null;
  upsertPayload: Record<string, unknown> | null;
  upsertConflict: string | null;
  resultMode: LocalTablePlanResultMode;
  returningCols: string | null;
}
